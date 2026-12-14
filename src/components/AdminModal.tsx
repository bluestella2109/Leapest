import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Shield,
  KeyRound,
  Database,
  Sliders,
  Sparkles,
  Trophy,
  Trash2,
  Plus,
  Save,
  RotateCcw,
  Volume2,
  Search,
  Check,
  Zap,
  Bell,
  Gauge,
  RotateCw,
  Cpu,
  LogIn,
  AlertTriangle
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { WordItem, TimerSettings } from '../types';
import {
  isAdminAuthenticated,
  verifyAdminPassword,
  logoutAdmin,
  injectSampleLearningData,
  addBonusStudyTime,
  saveSystemNotice,
  getSystemNotice,
  WordOverrideMap,
} from '../utils/admin';
import {
  CloudLeaderboardDoc,
  buildMergedLeaderboard,
} from '../utils/ranking';
import { clearAllStoredSessions, getStoredSessions, formatDurationHuman } from '../utils/history';
import { playAlertSound, speakWord } from '../utils/audio';
import { AdminDebugPanel } from './AdminDebugPanel';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  masterWords: WordItem[];
  settings: TimerSettings;
  onUpdateSettings: (newSettings: TimerSettings) => void;
  isSyncingSheet?: boolean;
  lastSyncedTime?: number | null;
  onSyncSheet?: () => void;
  rawCsvText: string;
  wordOverrides: WordOverrideMap;
  onSaveWordOverride: (
    id: number,
    patch: { word?: string; meaning?: string; example?: string; exampleJp?: string }
  ) => void;
  onRemoveWordOverride: (id: number) => void;
  onClearAllWordOverrides: () => void;
  onForceSyncWithCsv: () => Promise<void>;
  cloudEntries: CloudLeaderboardDoc[];
  firebaseUser: FirebaseUser | null;
  onGoogleSignIn: () => Promise<void>;
  onDeleteLeaderboardEntry: (entryId: string) => Promise<void>;
  onResetLeaderboardEntry: (entryId: string) => Promise<void>;
}

export const AdminModal: React.FC<AdminModalProps> = ({
  isOpen,
  onClose,
  masterWords,
  settings,
  onUpdateSettings,
  isSyncingSheet = false,
  lastSyncedTime,
  onSyncSheet,
  rawCsvText,
  wordOverrides,
  onSaveWordOverride,
  onRemoveWordOverride,
  onClearAllWordOverrides,
  onForceSyncWithCsv,
  cloudEntries,
  firebaseUser,
  onGoogleSignIn,
  onDeleteLeaderboardEntry,
  onResetLeaderboardEntry,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<'debug' | 'words' | 'analytics' | 'system'>('debug');

  // Word Editor states
  const [wordSearch, setWordSearch] = useState('');
  const [editingWordId, setEditingWordId] = useState<number | null>(null);
  const [editWordText, setEditWordText] = useState('');
  const [editMeaningText, setEditMeaningText] = useState('');
  const [editExampleText, setEditExampleText] = useState('');
  const [editExampleJpText, setEditExampleJpText] = useState('');

  // System settings states
  const [noticeText, setNoticeText] = useState(() => getSystemNotice());
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(settings.speedMultiplier || 1);
  const [unrestrictedTime, setUnrestrictedTime] = useState<boolean>(!!settings.unrestrictedTimeRange);

  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busyEntryId, setBusyEntryId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsAuthenticated(isAdminAuthenticated());
      setNoticeText(getSystemNotice());
      setSpeedMultiplier(settings.speedMultiplier || 1);
      setUnrestrictedTime(!!settings.unrestrictedTimeRange);
      setLoginError(null);
      setPasswordInput('');
    }
  }, [isOpen, settings.speedMultiplier, settings.unrestrictedTimeRange]);

  const mergedCloudBoard = useMemo(
    () => buildMergedLeaderboard(cloudEntries, 'total', 0, firebaseUser?.uid),
    [cloudEntries, firebaseUser?.uid]
  );

  if (!isOpen) return null;

  const isCloudAdmin =
    Boolean(firebaseUser?.emailVerified) && firebaseUser?.email === BOOTSTRAPPED_ADMIN_EMAIL;

  const showFeedback = (msg: string) => {
    setActionMessage(msg);
    setTimeout(() => setActionMessage(null), 3500);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifying(true);
    try {
      const ok = await verifyAdminPassword(passwordInput);
      if (ok) {
        setIsAuthenticated(true);
        setLoginError(null);
        setPasswordInput('');
      } else {
        setLoginError('パスワードが正しくありません。');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleLogout = () => {
    logoutAdmin();
    setIsAuthenticated(false);
    setPasswordInput('');
  };

  const filteredWords = masterWords.filter(w => {
    if (!wordSearch.trim()) return true;
    const q = wordSearch.toLowerCase().trim();
    return (
      String(w.id) === q ||
      w.word.toLowerCase().includes(q) ||
      w.meaning.toLowerCase().includes(q) ||
      (w.example || '').toLowerCase().includes(q)
    );
  });

  const handleSaveWordEdit = (id: number) => {
    onSaveWordOverride(id, {
      word: editWordText.trim() || undefined,
      meaning: editMeaningText.trim() || undefined,
      example: editExampleText.trim(),
      exampleJp: editExampleJpText.trim(),
    });
    setEditingWordId(null);
    showFeedback(`単語 No.${id} の個別修正を保存しました（即時反映）`);
  };

  const handleResetSingleWord = (id: number) => {
    onRemoveWordOverride(id);
    showFeedback(`単語 No.${id} をCSVの元データ表記に復元しました`);
  };

  const handleAddNewWord = () => {
    const newId = masterWords.length > 0 ? Math.max(...masterWords.map(w => w.id)) + 1 : 1;
    onSaveWordOverride(newId, {
      word: 'new_word',
      meaning: '①新しい単語の意味',
      example: '',
      exampleJp: '',
    });
    setEditingWordId(newId);
    setEditWordText('new_word');
    setEditMeaningText('①新しい単語の意味');
    setEditExampleText('');
    setEditExampleJpText('');
    showFeedback(`新しい単語 No.${newId} を追加しました`);
  };

  const handleResetMasterWords = async () => {
    if (confirm('すべての個別単語修正をリセットし、CSV元データと完全同期しますか？')) {
      onClearAllWordOverrides();
      await onForceSyncWithCsv();
      showFeedback('すべての単語データをCSVの元データに復元しました');
    }
  };

  const handleSaveSystemTweaks = () => {
    saveSystemNotice(noticeText);
    const updatedSettings: TimerSettings = {
      ...settings,
      systemNotice: noticeText.trim() || undefined,
      speedMultiplier,
      unrestrictedTimeRange: unrestrictedTime,
    };
    onUpdateSettings(updatedSettings);
    showFeedback('システム設定と制限解除を保存しました');
  };

  const handleInjectSampleData = () => {
    injectSampleLearningData();
    showFeedback('テスト用学習履歴（過去5日間）を注入しました');
  };

  const handleAddBonus = (seconds: number) => {
    addBonusStudyTime(seconds);
    showFeedback(`学習時間に +${Math.round(seconds / 60)}分 を付与しました`);
  };

  const handleClearHistory = () => {
    if (confirm('この端末内の学習履歴とプロファイルを初期化しますか？')) {
      clearAllStoredSessions();
      showFeedback('ローカルの学習履歴を初期化しました');
    }
  };

  const handleDeleteCloudEntry = async (entryId: string, nickname: string) => {
    if (!confirm(`ランキングから「${nickname}」の記録を完全に削除しますか？`)) return;
    setBusyEntryId(entryId);
    try {
      await onDeleteLeaderboardEntry(entryId);
      showFeedback(`「${nickname}」をランキングから削除しました`);
    } catch (err) {
      showFeedback(`削除に失敗しました: ${err instanceof Error ? err.message : '権限を確認してください'}`);
    } finally {
      setBusyEntryId(null);
    }
  };

  const handleResetCloudEntry = async (entryId: string, nickname: string) => {
    if (!confirm(`「${nickname}」のランキング記録を0にリセットしますか？`)) return;
    setBusyEntryId(entryId);
    try {
      await onResetLeaderboardEntry(entryId);
      showFeedback(`「${nickname}」のスコアをリセットしました`);
    } catch (err) {
      showFeedback(`リセットに失敗しました: ${err instanceof Error ? err.message : '権限を確認してください'}`);
    } finally {
      setBusyEntryId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/65 dark:bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center font-bold shadow-md">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-editorial text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  管理者コンソール
                </h2>
                {isAuthenticated && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 font-bold">
                    AUTHENTICATED
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                単語マスタ編集・ランキング管理・システム設定・データ検証
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 transition cursor-pointer"
              >
                ログアウト
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {actionMessage && (
          <div className="bg-emerald-50 dark:bg-emerald-950/80 border-b border-emerald-200 dark:border-emerald-800 px-6 py-2.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{actionMessage}</span>
          </div>
        )}

        {/* Password Gate (Strictly NO password hints or plaintext secrets anywhere!) */}
        {!isAuthenticated ? (
          <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-rose-600 dark:text-rose-500 shadow-inner">
              <KeyRound className="w-8 h-8" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">管理者認証</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                管理機能にアクセスするには管理者パスコードを入力してください。
              </p>
            </div>

            <form onSubmit={handleLogin} className="w-full space-y-4">
              <div>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={e => {
                    setPasswordInput(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="管理者パスワードを入力"
                  autoComplete="current-password"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-center text-slate-900 dark:text-white text-sm placeholder-slate-400 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 transition"
                  autoFocus
                />
                {loginError && <p className="text-xs text-rose-600 dark:text-rose-400 mt-2 font-medium">{loginError}</p>}
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-sm transition shadow-md cursor-pointer"
              >
                {isVerifying ? '確認中...' : 'ログインして管理画面を開く'}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Admin Tabs */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 px-6 gap-2 pt-2 overflow-x-auto">
              {[
                { id: 'debug', label: 'データ構造デバッグ', icon: Cpu },
                { id: 'words', label: `単語マスタ管理 (${masterWords.length}語)`, icon: Database },
                { id: 'analytics', label: 'ランキング管理・データ操作', icon: Trophy },
                { id: 'system', label: '制限解除・システム設定', icon: Sliders },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-bold transition border-b-2 shrink-0 cursor-pointer ${
                    activeTab === tab.id
                      ? 'text-slate-900 dark:text-white border-rose-500 bg-white dark:bg-slate-900'
                      : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Tab 0: Debug Inspector */}
            {activeTab === 'debug' && (
              <AdminDebugPanel
                masterWords={masterWords}
                rawCsvText={rawCsvText}
                wordOverrides={wordOverrides}
                onSaveWordOverride={onSaveWordOverride}
                onRemoveWordOverride={onRemoveWordOverride}
                onClearAllWordOverrides={onClearAllWordOverrides}
                onForceSyncWithCsv={onForceSyncWithCsv}
                isSyncingSheet={isSyncingSheet}
                lastSyncedTime={lastSyncedTime ?? null}
              />
            )}

            {/* Tab 1: Ranking Moderation & Analytics */}
            {activeTab === 'analytics' && (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                    <span className="text-xs text-slate-500">マスタ単語総数</span>
                    <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
                      {masterWords.length}語
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                    <span className="text-xs text-slate-500">クラウド参加者数</span>
                    <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                      {cloudEntries.length}名
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                    <span className="text-xs text-slate-500">ローカル履歴件数</span>
                    <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
                      {getStoredSessions().length}件
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                    <span className="text-xs text-slate-500">タイマー倍率</span>
                    <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
                      {speedMultiplier}x
                    </div>
                  </div>
                </div>

                {/* Live Firestore Leaderboard Moderation */}
                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-amber-500" />
                        <span>リアルタイムランキング削除・管理（Firestore同期）</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        クラウドに記録されているユーザーの削除やスコアのリセットを行います。
                      </p>
                    </div>

                    {!isCloudAdmin && (
                      <button
                        onClick={onGoogleSignIn}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>管理者Googleアカウントで認証</span>
                      </button>
                    )}
                  </div>

                  {!isCloudAdmin && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        他ユーザーのクラウドランキングデータを削除・リセットするには、管理者Googleアカウントでのサインインが必要です。
                      </span>
                    </div>
                  )}

                  {cloudEntries.length === 0 ? (
                    <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
                      現在クラウドランキングに保存されているエントリーはありません。
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {mergedCloudBoard
                        .filter(u => u.isLiveCloud && u.ownerUid)
                        .map(entry => (
                          <div
                            key={entry.ownerUid}
                            className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono font-bold text-slate-500 w-8">{entry.rank}位</span>
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white truncate">
                                  {entry.nickname}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  累計 {formatDurationHuman(entry.totalStudySeconds)} • クイズ最高{' '}
                                  {(entry.quizBestScore || 0).toLocaleString()}pt
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                disabled={busyEntryId === entry.ownerUid}
                                onClick={() => handleResetCloudEntry(entry.ownerUid!, entry.nickname)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>0にリセット</span>
                              </button>
                              <button
                                disabled={busyEntryId === entry.ownerUid}
                                onClick={() => handleDeleteCloudEntry(entry.ownerUid!, entry.nickname)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>削除</span>
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* Local Testing Tools */}
                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Zap className="w-4 h-4 text-amber-500" />
                    <span>ローカル検証用データ操作</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      onClick={handleInjectSampleData}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-400 text-left transition cursor-pointer"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                        <span>サンプル履歴注入</span>
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">過去5日分の履歴を端末に追加</p>
                    </button>

                    <button
                      onClick={() => handleAddBonus(3600)}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-400 text-left transition cursor-pointer"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                        <span>学習時間 +1時間</span>
                        <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">学習時間+3600秒をテスト付与</p>
                    </button>

                    <button
                      onClick={handleClearHistory}
                      className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-left transition cursor-pointer"
                    >
                      <div className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between">
                        <span>ローカル履歴初期化</span>
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      </div>
                      <p className="text-[11px] text-rose-600/80 dark:text-slate-400 mt-1">端末内セッションログを削除</p>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Word Master Editor */}
            {activeTab === 'words' && (
              <div className="flex-1 flex flex-col overflow-hidden p-6 space-y-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="font-bold text-slate-900 dark:text-white">Googleスプレッドシート リアルタイム連携</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-mono">
                      {masterWords.length}語
                    </span>
                  </div>

                  {onSyncSheet && (
                    <button
                      onClick={onSyncSheet}
                      disabled={isSyncingSheet}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 transition disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                      <span>{isSyncingSheet ? 'データ取得中...' : '最新シートを再取得'}</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={wordSearch}
                      onChange={e => setWordSearch(e.target.value)}
                      placeholder="単語名、和訳、No.で絞り込み..."
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleAddNewWord}
                      className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>新規追加</span>
                    </button>
                    <button
                      onClick={handleResetMasterWords}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>CSV初期値へ復元</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 bg-slate-50/60 dark:bg-slate-900/30">
                  {filteredWords.slice(0, 100).map(word => {
                    const isEditing = editingWordId === word.id;

                    return (
                      <div
                        key={word.id}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-2 text-xs"
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <div className="flex flex-col sm:flex-row gap-2">
                              <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400 w-14 py-1.5">
                                No.{word.id}
                              </span>
                              <input
                                type="text"
                                value={editWordText}
                                onChange={e => setEditWordText(e.target.value)}
                                className="bg-slate-50 dark:bg-slate-950 border border-cyan-500 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-white font-bold text-xs"
                                placeholder="英単語"
                              />
                              <input
                                type="text"
                                value={editMeaningText}
                                onChange={e => setEditMeaningText(e.target.value)}
                                className="flex-1 bg-slate-50 dark:bg-slate-950 border border-cyan-500 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-white text-xs"
                                placeholder="意味 (\\ で区切り)"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={editExampleText}
                                onChange={e => setEditExampleText(e.target.value)}
                                className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-white text-xs"
                                placeholder="英語例文"
                              />
                              <input
                                type="text"
                                value={editExampleJpText}
                                onChange={e => setEditExampleJpText(e.target.value)}
                                className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-white text-xs"
                                placeholder="例文の日本語訳"
                              />
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => setEditingWordId(null)}
                                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs cursor-pointer"
                              >
                                取消
                              </button>
                              <button
                                onClick={() => handleSaveWordEdit(word.id)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Save className="w-3 h-3" />
                                <span>保存</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="font-mono font-bold text-slate-500 w-14 shrink-0">No.{word.id}</span>
                              <span className="font-bold text-slate-900 dark:text-white text-sm shrink-0">
                                {word.word}
                              </span>
                              <span className="text-slate-600 dark:text-slate-400 truncate">{word.meaning}</span>
                              {wordOverrides[word.id] && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-bold shrink-0">
                                  修正済
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={() => speakWord(word.word)}
                                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                title="発音テスト"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setEditingWordId(word.id);
                                  setEditWordText(word.word);
                                  setEditMeaningText(word.meaning);
                                  setEditExampleText(word.example || '');
                                  setEditExampleJpText(word.exampleJp || '');
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer"
                              >
                                編集
                              </button>
                              {wordOverrides[word.id] && (
                                <button
                                  onClick={() => handleResetSingleWord(word.id)}
                                  className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white text-xs cursor-pointer"
                                >
                                  復元
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {filteredWords.length > 100 && (
                    <div className="text-center py-2 text-xs text-slate-500">
                      ※ 最初の100件を表示中（検索で絞り込んでください）
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tab 3: System Tweaks */}
            {activeTab === 'system' && (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-rose-500" />
                      <span>タイマー制限解除モード (Overclock)</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      通常5〜20秒のインターバル制限を解除し、0.5秒〜60秒まで設定可能にします。
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={unrestrictedTime}
                    onChange={e => setUnrestrictedTime(e.target.checked)}
                    className="w-5 h-5 rounded accent-rose-600 cursor-pointer"
                  />
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-500" />
                    <span>タイマー速度倍率 ({speedMultiplier}倍速)</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {[1, 2, 3, 5, 10].map(multiplier => (
                      <button
                        key={multiplier}
                        type="button"
                        onClick={() => setSpeedMultiplier(multiplier)}
                        className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition border cursor-pointer ${
                          speedMultiplier === multiplier
                            ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-sm'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {multiplier}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Bell className="w-4 h-4 text-blue-500" />
                    <span>全ユーザー向けシステムお知らせバナー</span>
                  </div>
                  <input
                    type="text"
                    value={noticeText}
                    onChange={e => setNoticeText(e.target.value)}
                    placeholder="ホーム画面上部に表示するお知らせ文を入力..."
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-3 text-xs sm:text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-emerald-500" />
                    <span>音声・チャイムサウンドテスト</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {[
                      { id: 'chime', label: 'チャイム' },
                      { id: 'whistle', label: '笛 (ホイッスル)' },
                      { id: 'bell', label: 'ベル' },
                      { id: 'marimba', label: 'マリンバ' },
                      { id: 'beep', label: '電子音' },
                      { id: 'ping', label: 'ピン' },
                    ].map(snd => (
                      <button
                        key={snd.id}
                        onClick={() => playAlertSound(snd.id as TimerSettings['soundType'], 0.9)}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3 text-cyan-500" />
                        <span>{snd.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <button
                    onClick={handleSaveSystemTweaks}
                    className="px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-2 transition shadow-md cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>システム設定を保存</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/40">
          <div className="text-xs text-slate-500 font-mono">
            {isAuthenticated ? '管理者認証済み' : '未認証'}
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-amber-400 hover:opacity-90 text-white dark:text-slate-950 text-xs font-bold transition shadow cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
