import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowRight,
  Check,
  Database,
  AlertCircle,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  LegacyDatabaseScanResult,
  LegacyFirebaseSourceConfig,
  MigrationResult,
  PREVIOUS_FIREBASE_CONFIG,
  getCurrentDatabaseSummary,
  getLegacySourceUser,
  migrateLegacyToCurrentDatabase,
  reflectLocalDataToCurrentDatabase,
  scanLegacyDatabase,
  signInLegacySourceWithGoogle,
  signOutLegacySource,
} from '../utils/firestoreMigration';
import { TrainingProgress } from '../utils/handwritingTrainer';
import { auth } from '../firebase';

interface FirestoreMigrationPanelProps {
  compact?: boolean;
  onMigrationComplete?: (info: {
    pulled?: boolean;
    pulledSamples?: boolean;
    message: string;
  }) => Promise<void> | void;
}

export const FirestoreMigrationPanel: React.FC<FirestoreMigrationPanelProps> = ({
  compact = false,
  onMigrationComplete,
}) => {
  const currentDb = getCurrentDatabaseSummary();
  const [sourceConfig, setSourceConfig] = useState<LegacyFirebaseSourceConfig>(PREVIOUS_FIREBASE_CONFIG);
  const [showCustomConfig, setShowCustomConfig] = useState(false);
  const [customJsonText, setCustomJsonText] = useState('');
  const [customDbIdInput, setCustomDbIdInput] = useState(PREVIOUS_FIREBASE_CONFIG.firestoreDatabaseId);

  const [legacyEmail, setLegacyEmail] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<LegacyDatabaseScanResult | null>(null);
  const [migrationResult, setMigrationResult] = useState<MigrationResult | null>(null);

  const [includeWordTips, setIncludeWordTips] = useState(true);
  const [includeModel, setIncludeModel] = useState(true);
  const [includeSamples, setIncludeSamples] = useState(true);
  const [includeAdmins, setIncludeAdmins] = useState(true);
  const [includeConfigs, setIncludeConfigs] = useState(true);

  const [isBusy, setIsBusy] = useState(false);
  const [progress, setProgress] = useState<TrainingProgress | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const checkLegacyAuth = useCallback(async () => {
    try {
      const u = await getLegacySourceUser(sourceConfig);
      setLegacyEmail(u?.email ?? null);
    } catch {
      setLegacyEmail(null);
    }
  }, [sourceConfig]);

  useEffect(() => {
    void checkLegacyAuth();
  }, [checkLegacyAuth]);

  const handleApplyCustomConfig = () => {
    try {
      const cleaned = customJsonText
        .trim()
        .replace(/^const\s+\w+\s*=\s*/, '')
        .replace(/;\s*$/, '')
        .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":');
      const parsed = JSON.parse(cleaned) as Partial<LegacyFirebaseSourceConfig>;
      if (!parsed.projectId || !parsed.apiKey || !parsed.appId || !parsed.authDomain) {
        setNotice({
          type: 'err',
          text: 'firebaseConfig に projectId / apiKey / appId / authDomain が必要です',
        });
        return;
      }
      setSourceConfig({
        projectId: String(parsed.projectId).trim(),
        appId: String(parsed.appId).trim(),
        apiKey: String(parsed.apiKey).trim(),
        authDomain: String(parsed.authDomain).trim(),
        firestoreDatabaseId:
          String(parsed.firestoreDatabaseId || customDbIdInput || '(default)').trim() || '(default)',
        storageBucket: parsed.storageBucket ? String(parsed.storageBucket).trim() : undefined,
        messagingSenderId: parsed.messagingSenderId ? String(parsed.messagingSenderId).trim() : undefined,
      });
      setScanResult(null);
      setMigrationResult(null);
      setShowCustomConfig(false);
      setNotice({ type: 'ok', text: `移行元設定を ${parsed.projectId} に変更しました` });
    } catch {
      setNotice({ type: 'err', text: 'JSONの解析に失敗しました。形式を確認してください。' });
    }
  };

  const handleConnectAndScan = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setNotice(null);
    setMigrationResult(null);
    try {
      let u = await getLegacySourceUser(sourceConfig);
      if (!u) {
        u = await signInLegacySourceWithGoogle(sourceConfig);
      }
      setLegacyEmail(u.email);
      const scan = await scanLegacyDatabase(sourceConfig);
      setScanResult(scan);
      setNotice({
        type: 'ok',
        text: `旧DBを読み取りました（覚え方 ${scan.wordTipsCount}件 / モデル ${scan.modelShardCount}文字 / サンプル ${scan.samplesCount.toLocaleString()}件）`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '旧データベースの読み取りに失敗しました',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRescan = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setNotice(null);
    try {
      const scan = await scanLegacyDatabase(sourceConfig);
      setScanResult(scan);
      setNotice({
        type: 'ok',
        text: `再スキャン完了（覚え方 ${scan.wordTipsCount}件 / モデル ${scan.modelShardCount}文字 / サンプル ${scan.samplesCount.toLocaleString()}件）`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '再スキャンに失敗しました',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleLegacySignOut = async () => {
    try {
      await signOutLegacySource(sourceConfig);
      setLegacyEmail(null);
      setScanResult(null);
    } catch {
      // Ignore
    }
  };

  const handleMigrateAll = async () => {
    if (isBusy) return;
    if (!auth.currentUser?.emailVerified) {
      setNotice({
        type: 'err',
        text: '先にアプリ本体へ認証済み管理者アカウントでログインしてください',
      });
      return;
    }
    setIsBusy(true);
    setNotice(null);
    setMigrationResult(null);
    try {
      const res = await migrateLegacyToCurrentDatabase({
        sourceConfig,
        includeWordTips,
        includeModel,
        includeSamples,
        includeAdmins,
        includeConfigs,
        onProgress: setProgress,
      });
      setMigrationResult(res);
      const msg = `旧DBから新DBへ移行完了（覚え方 ${res.wordTipsMigrated}件 / モデル ${res.modelShardsMigrated}文字 / サンプル ${res.samplesMigrated.toLocaleString()}件 / 設定 ${res.configsMigrated}件）`;
      setNotice({ type: 'ok', text: msg });
      await onMigrationComplete?.({
        pulled: res.modelMetaMigrated || res.modelShardsMigrated > 0 || res.samplesMigrated > 0,
        pulledSamples: res.samplesMigrated > 0,
        message: msg,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '旧データベースからの移行に失敗しました',
      });
    } finally {
      setIsBusy(false);
      setProgress(null);
    }
  };

  const handleReflectLocalToCurrent = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setNotice(null);
    try {
      const res = await reflectLocalDataToCurrentDatabase(setProgress);
      const msg = `端末内キャッシュを新DBへ反映しました（サンプル ${res.samplesUploaded.toLocaleString()}件送信${res.modelPublished ? '・モデル公開済' : ''}）`;
      setNotice({ type: 'ok', text: msg });
      await onMigrationComplete?.({ message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'ローカルデータの反映に失敗しました',
      });
    } finally {
      setIsBusy(false);
      setProgress(null);
    }
  };

  return (
    <section
      className={`rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-gradient-to-br from-amber-50/75 via-white to-indigo-50/60 dark:from-[#261B38] dark:via-[#1D1530] dark:to-[#181B33] ${
        compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-purple-50 flex items-center gap-2">
            <Database className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
            <span>旧データベースからの全データ移行・反映</span>
          </h4>
          <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/80 mt-0.5 leading-relaxed">
            前のデータベースの内容（覚え方配信・手書き認識モデル・学習サンプル・設定）を現在の新データベースへコピーし、そのままアプリへ反映します。
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomConfig(v => !v)}
          className="px-2.5 py-1 rounded-lg border border-amber-300/80 dark:border-amber-700/60 bg-white/80 dark:bg-[#161024] text-[10px] font-bold text-[#5D4B7A] dark:text-purple-200 flex items-center gap-1 cursor-pointer"
        >
          <span>移行元設定</span>
          {showCustomConfig ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {/* Source -> Target visual */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2 text-[11px]">
        <div className="rounded-xl bg-white/90 dark:bg-[#151022] border border-purple-200/80 dark:border-purple-800/60 px-3 py-2 min-w-0">
          <div className="text-[10px] font-extrabold text-[#6E5B8C] dark:text-purple-300">
            移行元（前のデータベース）
          </div>
          <div className="font-mono font-bold text-[#241738] dark:text-purple-100 truncate">
            {sourceConfig.projectId}
          </div>
          <div className="font-mono text-[10px] text-[#6E5B8C] dark:text-purple-300/75 truncate">
            {sourceConfig.firestoreDatabaseId}
          </div>
        </div>

        <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-300 mx-auto rotate-90 sm:rotate-0 shrink-0" />

        <div className="rounded-xl bg-white/90 dark:bg-[#151022] border border-emerald-300/80 dark:border-emerald-700/60 px-3 py-2 min-w-0">
          <div className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
            移行先（現在の新データベース）
          </div>
          <div className="font-mono font-bold text-[#241738] dark:text-purple-100 truncate">
            {currentDb.projectId}
          </div>
          <div className="font-mono text-[10px] text-[#6E5B8C] dark:text-purple-300/75 truncate">
            {currentDb.firestoreDatabaseId}
          </div>
        </div>
      </div>

      {/* Optional custom source config */}
      {showCustomConfig && (
        <div className="rounded-xl bg-white dark:bg-[#151022] border border-purple-200 dark:border-purple-800/60 p-3 space-y-2 text-xs">
          <div className="font-bold text-[#241738] dark:text-purple-100">
            別のFirebase設定から移行する場合のみ貼り付け
          </div>
          <textarea
            value={customJsonText}
            onChange={e => setCustomJsonText(e.target.value)}
            rows={4}
            placeholder='{ "apiKey": "...", "authDomain": "...", "projectId": "...", "appId": "..." }'
            className="w-full rounded-lg border border-purple-200 dark:border-purple-700 bg-purple-50/40 dark:bg-[#1B142B] p-2 font-mono text-[11px] text-[#241738] dark:text-purple-100"
          />
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={customDbIdInput}
              onChange={e => setCustomDbIdInput(e.target.value)}
              placeholder="FirestoreデータベースID（標準は (default)）"
              className="flex-1 min-w-[200px] rounded-lg border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#1B142B] px-2.5 py-1.5 font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={handleApplyCustomConfig}
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold cursor-pointer"
            >
              設定を適用
            </button>
          </div>
        </div>
      )}

      {/* Step 1: Connect & Scan Legacy DB */}
      <div className="flex flex-wrap items-center gap-2">
        {!legacyEmail ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={handleConnectAndScan}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-45 cursor-pointer"
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
            <span>① 旧DBにGoogleログインして件数確認</span>
          </button>
        ) : (
          <>
            <span className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-bold text-emerald-700 dark:text-emerald-200">
              旧DB接続中: {legacyEmail}
            </span>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleRescan}
              className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#1B142B] hover:bg-amber-50 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              <span>件数を確認</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleLegacySignOut}
              className="px-2.5 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300 flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>切替</span>
            </button>
          </>
        )}

        <button
          type="button"
          disabled={isBusy}
          onClick={handleReflectLocalToCurrent}
          className="px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-[#1B142B] hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-[11px] font-bold text-indigo-700 dark:text-indigo-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-45 ml-auto"
          title="このブラウザに残っている手書きデータ・モデルをそのまま新DBへ送信します"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>端末内データを新DBへ反映</span>
        </button>
      </div>

      {/* Scan Breakdown + Step 2 Execute */}
      {scanResult && (
        <div className="rounded-xl bg-white/95 dark:bg-[#151022] border border-amber-200 dark:border-amber-800/50 p-3 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="flex items-center justify-between gap-2 rounded-lg border border-purple-100 dark:border-purple-800/40 px-2.5 py-2 cursor-pointer">
              <span className="flex items-center gap-2 font-bold text-[#241738] dark:text-purple-100">
                <input
                  type="checkbox"
                  checked={includeWordTips}
                  onChange={e => setIncludeWordTips(e.target.checked)}
                  className="accent-amber-600"
                />
                <span>覚え方配信</span>
              </span>
              <span className="font-mono font-bold text-purple-700 dark:text-purple-300">
                {scanResult.wordTipsCount.toLocaleString()}件
              </span>
            </label>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-purple-100 dark:border-purple-800/40 px-2.5 py-2 cursor-pointer">
              <span className="flex items-center gap-2 font-bold text-[#241738] dark:text-purple-100">
                <input
                  type="checkbox"
                  checked={includeModel}
                  onChange={e => setIncludeModel(e.target.checked)}
                  className="accent-amber-600"
                />
                <span>手書き認識モデル</span>
              </span>
              <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                {scanResult.hasHandwritingModel
                  ? `${scanResult.modelShardCount}文字 (${scanResult.modelPrototypeCount}個)`
                  : '0件'}
              </span>
            </label>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-purple-100 dark:border-purple-800/40 px-2.5 py-2 cursor-pointer">
              <span className="flex items-center gap-2 font-bold text-[#241738] dark:text-purple-100">
                <input
                  type="checkbox"
                  checked={includeSamples}
                  onChange={e => setIncludeSamples(e.target.checked)}
                  className="accent-amber-600"
                />
                <span>手書き学習サンプル</span>
              </span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                {scanResult.samplesAccessible
                  ? `${scanResult.samplesCount.toLocaleString()}件`
                  : '取得不可'}
              </span>
            </label>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-purple-100 dark:border-purple-800/40 px-2.5 py-2 cursor-pointer">
              <span className="flex items-center gap-2 font-bold text-[#241738] dark:text-purple-100">
                <input
                  type="checkbox"
                  checked={includeAdmins && includeConfigs}
                  onChange={e => {
                    setIncludeAdmins(e.target.checked);
                    setIncludeConfigs(e.target.checked);
                  }}
                  className="accent-amber-600"
                />
                <span>管理者・アプリ設定</span>
              </span>
              <span className="font-mono font-bold text-[#5D4B7A] dark:text-purple-300">
                {scanResult.adminsCount +
                  (scanResult.hasSystemConfig ? 1 : 0) +
                  (scanResult.hasHandwritingConfig ? 1 : 0)}
                件
              </span>
            </label>
          </div>

          {scanResult.warnings.length > 0 && (
            <div className="text-[11px] text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/30 rounded-lg px-2.5 py-1.5 space-y-0.5">
              {scanResult.warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#6E5B8C] dark:text-purple-300/80">
              移行後はモデルと覚え方が全端末に即座に反映されます。
            </span>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleMigrateAll}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-indigo-600 hover:from-amber-500 hover:to-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md disabled:opacity-45 cursor-pointer"
            >
              {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>② 旧DBから新DBへすべて置き換えて反映</span>
            </button>
          </div>
        </div>
      )}

      {/* Progress */}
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

      {/* Notice */}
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

      {migrationResult && migrationResult.warnings.length > 0 && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5">
          {migrationResult.warnings.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      )}
    </section>
  );
};
