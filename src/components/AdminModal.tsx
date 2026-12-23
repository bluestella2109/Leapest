import React, { useState, useEffect } from 'react';
import {
  X,
  KeyRound,
  Database,
  Sliders,
  Sparkles,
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
  Clock,
  BarChart3,
  Trophy,
  ExternalLink,
  Download,
  Edit2,
  Copy,
  PenTool,
  BookMarked,
} from 'lucide-react';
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
import { clearAllStoredSessions, getStoredSessions, formatDurationHuman } from '../utils/history';
import { clearWordbookData, getMasteredWords } from '../utils/wordbook';
import { playAlertSound, speakWord } from '../utils/audio';
import { AdminDebugPanel } from './AdminDebugPanel';
import { AdminHandwritingTrainer } from './AdminHandwritingTrainer';
import { AdminWordTipsPanel } from './AdminWordTipsPanel';
import { FirestoreMigrationPanel } from './FirestoreMigrationPanel';
import {
  DEFAULT_SHEET_PUB_URL,
  LeaderboardEntry,
  getStoredGasUrl,
  fetchLeaderboardData,
  deleteLeaderboardUser,
  purgeAdventurerEntries,
  isAdventurerPlaceholderName,
  resetAllLeaderboardData,
  postMyLeaderboardScore,
  getGasScriptTemplate,
} from '../utils/rankingService';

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
  onMasteryChanged?: () => void;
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
  onMasteryChanged,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<'debug' | 'tips' | 'ranking' | 'words' | 'handwriting' | 'analytics' | 'system'>('debug');

  // Ranking Dashboard states
  const [adminGasUrl, setAdminGasUrl] = useState<string>(() => getStoredGasUrl());
  const [rankingEntries, setRankingEntries] = useState<LeaderboardEntry[]>([]);
  const [isRankingLoading, setIsRankingLoading] = useState(false);
  const [rankingSearch, setRankingSearch] = useState('');
  const [showGasScriptInAdmin, setShowGasScriptInAdmin] = useState(false);
  const [copiedGasScriptAdmin, setCopiedGasScriptAdmin] = useState(false);
  const [editingLeaderboardUser, setEditingLeaderboardUser] = useState<LeaderboardEntry | null>(null);
  const [editScoreWeeklyMinutes, setEditScoreWeeklyMinutes] = useState(0);
  const [editScoreWords, setEditScoreWords] = useState(0);
  const [isAddingNewPlayer, setIsAddingNewPlayer] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<string | null>(null);
  const [confirmResetAllRankings, setConfirmResetAllRankings] = useState(false);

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

  const loadAdminRankings = async (overrideUrl?: string) => {
    setIsRankingLoading(true);
    try {
      const list = await fetchLeaderboardData(overrideUrl || adminGasUrl);
      setRankingEntries(list);
    } catch {
      showFeedback('ランキングデータの取得に失敗しました');
    } finally {
      setIsRankingLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setIsAuthenticated(isAdminAuthenticated());
      setNoticeText(getSystemNotice());
      setSpeedMultiplier(settings.speedMultiplier || 1);
      setUnrestrictedTime(!!settings.unrestrictedTimeRange);
      setLoginError(null);
      setPasswordInput('');
      setAdminGasUrl(getStoredGasUrl());
      if (activeTab === 'ranking') {
        loadAdminRankings();
      }
    }
  }, [isOpen, activeTab, settings.speedMultiplier, settings.unrestrictedTimeRange]);

  if (!isOpen) return null;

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
    onClearAllWordOverrides();
    await onForceSyncWithCsv();
    showFeedback('すべての単語データをCSVの元データに復元しました');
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
    clearAllStoredSessions();
    showFeedback('ローカルの学習履歴を初期化しました');
  };

  const handleResetWordbookFlags = () => {
    clearWordbookData();
    onMasteryChanged?.();
    showFeedback('暗記済み・ブックマーク状態をすべて初期化しました');
  };

  const handleDeleteRankingUser = async (username: string) => {
    setConfirmDeleteUser(null);
    setIsRankingLoading(true);
    try {
      await deleteLeaderboardUser(username, adminGasUrl);
      setRankingEntries(prev => prev.filter(r => r.username.trim() !== username.trim()));
      showFeedback(`「${username}」のランキングデータを削除しました`);
    } catch {
      showFeedback('削除処理に失敗しました');
    } finally {
      setIsRankingLoading(false);
    }
  };

  const handlePurgeAdventurers = async () => {
    setIsRankingLoading(true);
    try {
      const removed = await purgeAdventurerEntries(adminGasUrl);
      await loadAdminRankings(adminGasUrl);
      showFeedback(
        removed > 0
          ? `「冒険者○○」などの仮名データ ${removed}件 を削除しました`
          : 'スプレッドシート上の仮名データ一括削除を実行しました'
      );
    } catch {
      showFeedback('一括削除処理に失敗しました');
    } finally {
      setIsRankingLoading(false);
    }
  };

  const handleResetAllRankings = async () => {
    setConfirmResetAllRankings(false);
    setIsRankingLoading(true);
    try {
      await resetAllLeaderboardData(adminGasUrl);
      setRankingEntries([]);
      showFeedback('全ランキングデータを一括リセットしました');
    } catch {
      showFeedback('一括リセットに失敗しました');
    } finally {
      setIsRankingLoading(false);
    }
  };

  const handleOpenEditUserModal = (user: LeaderboardEntry) => {
    setEditingLeaderboardUser(user);
    setEditScoreWeeklyMinutes(Math.round(user.weeklyStudySeconds / 60));
    setEditScoreWords(user.masteredCount);
  };

  const handleSaveUserScoreEdit = async () => {
    if (!editingLeaderboardUser) return;
    const name = editingLeaderboardUser.username.trim();
    if (!name) return;
    setIsRankingLoading(true);
    try {
      const weeklySec = Math.max(0, editScoreWeeklyMinutes * 60);
      const wordsCount = Math.max(0, editScoreWords);
      await postMyLeaderboardScore(name, weeklySec, wordsCount, adminGasUrl);
      setRankingEntries(prev => {
        const idx = prev.findIndex(r => r.username === name);
        const item: LeaderboardEntry = {
          username: name,
          weeklyStudySeconds: weeklySec,
          masteredCount: wordsCount,
          updatedAt: '管理者更新済',
        };
        if (idx >= 0) {
          const c = [...prev];
          c[idx] = item;
          return c;
        }
        return [...prev, item];
      });
      setEditingLeaderboardUser(null);
      showFeedback(`「${name}」のスコアを更新しました`);
    } catch {
      showFeedback('スコアの保存に失敗しました');
    } finally {
      setIsRankingLoading(false);
    }
  };

  const handleAddNewPlayerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPlayerName.trim();
    if (!name) return;
    if (isAdventurerPlaceholderName(name)) {
      showFeedback('「冒険者○○」などの仮名は登録できません');
      return;
    }
    setIsRankingLoading(true);
    try {
      await postMyLeaderboardScore(name, 0, 0, adminGasUrl);
      setRankingEntries(prev => [
        ...prev,
        {
          username: name,
          weeklyStudySeconds: 0,
          masteredCount: 0,
          updatedAt: '手動追加',
        },
      ]);
      setNewPlayerName('');
      setIsAddingNewPlayer(false);
      showFeedback(`プレイヤー「${name}」を新規登録しました`);
    } catch {
      showFeedback('新規登録に失敗しました');
    } finally {
      setIsRankingLoading(false);
    }
  };

  const handleExportRankingCsv = () => {
    if (rankingEntries.length === 0) {
      showFeedback('エクスポート対象のデータがありません');
      return;
    }
    const headers = [
      '順位',
      'ユーザー名',
      'レベル・称号',
      '週間学習秒数',
      '習得語数',
      '本日学習秒数',
      'クエスト最高点',
      '累計XP',
      '更新日時',
    ];
    const rows = rankingEntries.map((r, i) => [
      i + 1,
      `"${r.username.replace(/"/g, '""')}"`,
      `"${(r.rankTitle || (r.level ? `Lv.${r.level}` : '')).replace(/"/g, '""')}"`,
      r.weeklyStudySeconds,
      r.masteredCount,
      r.todayStudySeconds || 0,
      r.quizBestScore || 0,
      r.xp || 0,
      `"${(r.updatedAt || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `leapest_weekly_leaderboard_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showFeedback('ランキングCSVをダウンロードしました');
  };

  const copyGasScriptToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(getGasScriptTemplate());
      setCopiedGasScriptAdmin(true);
      setTimeout(() => setCopiedGasScriptAdmin(false), 2500);
      showFeedback('GAS最新コードをクリップボードにコピーしました');
    } catch {}
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-[#241738]/65 dark:bg-black/85 backdrop-blur-md animate-backdrop-fade">
      <div className="w-full max-w-5xl bg-[#FAF7FF] dark:bg-[#161024] border border-purple-200 dark:border-purple-800/60 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-modal-enter">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-purple-200/80 dark:border-purple-900/50 bg-purple-50/80 dark:bg-[#23193A]/80 gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shadow-md border border-purple-300/70 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-extrabold text-[#241738] dark:text-white tracking-tight truncate">
                Leapest 管理者コンソール
              </h2>
              <p className="hidden sm:block text-xs text-[#5D4B7A] dark:text-purple-200/70">
                単語マスタ編集 · CSV整合性デバッグ · 学習データ操作 · システム設定
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 hover:bg-purple-100 dark:hover:bg-purple-900/40 text-xs text-[#3D2B5A] dark:text-purple-200 transition cursor-pointer"
              >
                ログアウト
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#5D4B7A] dark:text-purple-300 transition cursor-pointer"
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

        {/* Password Gate (Strictly ZERO hints or plaintext password!) */}
        {!isAuthenticated ? (
          <div className="p-5 sm:p-12 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-5 sm:space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-purple-50 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800 flex items-center justify-center text-purple-600 dark:text-purple-400 shadow-inner">
              <KeyRound className="w-8 h-8" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-[#241738] dark:text-white">管理者認証</h3>
              <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-1">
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
                  className="w-full bg-white dark:bg-[#23193A] border border-purple-300 dark:border-purple-700 rounded-2xl px-4 py-3.5 text-center text-[#241738] dark:text-white text-sm placeholder-[#7D6B99] focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition"
                  autoFocus
                />
                {loginError && <p className="text-xs text-rose-600 dark:text-rose-400 mt-2 font-medium">{loginError}</p>}
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-3.5 rounded-2xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold text-sm transition shadow-md cursor-pointer"
              >
                {isVerifying ? '確認中...' : 'ログインして管理画面を開く'}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-row overflow-hidden">
            {/* Left Vertical Admin Tabs */}
            <nav
              aria-label="管理者カテゴリー"
              className="shrink-0 w-[104px] sm:w-48 md:w-56 border-r border-purple-200/80 dark:border-purple-900/50 bg-purple-50/55 dark:bg-[#1E1533] p-1.5 sm:p-3 flex flex-col gap-1.5 overflow-y-auto"
            >
              {[
                { id: 'debug', label: 'データデバッグ', icon: Cpu },
                { id: 'tips', label: '覚え方配信', icon: BookMarked },
                { id: 'ranking', label: `ランキング管理 (${rankingEntries.length})`, icon: Trophy },
                { id: 'words', label: `単語 (${masterWords.length})`, icon: Database },
                { id: 'handwriting', label: '手書き学習', icon: PenTool },
                { id: 'analytics', label: 'データ操作', icon: BarChart3 },
                { id: 'system', label: 'システム設定', icon: Sliders },
              ].map(tab => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`flex items-center gap-1.5 sm:gap-2.5 px-2 sm:px-3.5 py-2.5 text-[11px] sm:text-xs font-bold rounded-xl border transition text-left w-full cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-[#2D1F4B] border-purple-300 dark:border-purple-600/70 text-purple-700 dark:text-purple-200 shadow-xs'
                        : 'border-transparent text-[#5D4B7A] dark:text-purple-200/65 hover:text-[#241738] dark:hover:text-purple-100 hover:bg-white/60 dark:hover:bg-[#271B42]/60'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span className="leading-tight break-words min-w-0">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right Active Tab Content */}
            <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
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

            {/* Tab 0.5: Leaderboard Management Dashboard */}
            {activeTab === 'ranking' && (
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 sm:space-y-5">
                {/* Stats Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4">
                    <span className="text-xs text-[#5D4B7A] dark:text-purple-200/75">登録プレイヤー数</span>
                    <div className="text-2xl font-bold font-mono text-[#241738] dark:text-white mt-1">
                      {rankingEntries.length}名
                    </div>
                  </div>
                  <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4">
                    <span className="text-xs text-[#5D4B7A] dark:text-purple-200/75">全員の合計学習時間</span>
                    <div className="text-lg sm:text-xl font-bold font-mono text-purple-600 dark:text-purple-400 mt-1 tabular-nums">
                      {formatDurationHuman(rankingEntries.reduce((a, b) => a + (b.weeklyStudySeconds || 0), 0))}
                    </div>
                  </div>
                  <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4">
                    <span className="text-xs text-[#5D4B7A] dark:text-purple-200/75">完全習得達成者</span>
                    <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                      {rankingEntries.filter(r => r.masteredCount >= (masterWords.length || 2300)).length}名
                    </div>
                  </div>
                  <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4">
                    <span className="text-xs text-[#5D4B7A] dark:text-purple-200/75">平均習得語数</span>
                    <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
                      {rankingEntries.length > 0
                        ? Math.round(rankingEntries.reduce((a, b) => a + (b.masteredCount || 0), 0) / rankingEntries.length)
                        : 0}語
                    </div>
                  </div>
                </div>

                {/* Connection & Actions Toolbar */}
                <div className="p-4 rounded-2xl bg-white dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-500" />
                      <span className="font-bold text-xs sm:text-sm text-[#241738] dark:text-white">
                        スプレッドシート・GAS連携ステータス
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <a
                        href={DEFAULT_SHEET_PUB_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-700 bg-purple-50/70 dark:bg-[#1C142C] text-xs font-bold text-purple-700 dark:text-purple-300 hover:border-purple-400 flex items-center gap-1.5 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>公開シートを開く</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => setShowGasScriptInAdmin(prev => !prev)}
                        className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-700 bg-purple-50/70 dark:bg-[#1C142C] text-xs font-bold text-purple-700 dark:text-purple-300 hover:border-purple-400 flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <span>GASスクリプト確認</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportRankingCsv}
                        className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-700 bg-purple-50/70 dark:bg-[#1C142C] text-xs font-bold text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400 flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>CSV出力</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => loadAdminRankings()}
                        disabled={isRankingLoading}
                        className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer shadow-xs"
                      >
                        <RotateCw className={`w-3.5 h-3.5 ${isRankingLoading ? 'animate-spin' : ''}`} />
                        <span>再読み込み</span>
                      </button>
                    </div>
                  </div>

                  {/* Gas Script & Setup Guide Collapsible */}
                  {showGasScriptInAdmin && (
                    <div className="p-3.5 rounded-xl bg-purple-50/80 dark:bg-[#161024] border border-purple-300 dark:border-purple-700 space-y-2 text-xs animate-card-enter">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#241738] dark:text-white">
                          Google Apps Script (GAS) 最新ソースコード
                        </span>
                        <button
                          type="button"
                          onClick={copyGasScriptToClipboard}
                          className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedGasScriptAdmin ? 'コピー完了' : 'コードをコピー'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/80 leading-relaxed">
                        注意: 個別削除や全データリセットをスプレッドシート側に反映するため、上記スクリプトをスプレッドシートの「拡張機能 &gt; Apps Script」に貼り付け、<strong>「デプロイ &gt; 新しいデプロイ」で「アクセスできるユーザー：全員 (Anyone)」</strong>にして更新してください。
                      </p>
                      <pre className="p-2.5 rounded-lg bg-[#0F0A18] text-[10px] font-mono text-purple-200 overflow-x-auto max-h-44 border border-purple-900">
                        {getGasScriptTemplate()}
                      </pre>
                    </div>
                  )}
                </div>

                {/* Search, Add Player & Batch Reset Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-3.5 h-3.5 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={rankingSearch}
                      onChange={e => setRankingSearch(e.target.value)}
                      placeholder="プレイヤー名で絞り込み..."
                      className="w-full bg-white dark:bg-[#23193A] border border-purple-300 dark:border-purple-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePurgeAdventurers}
                      disabled={isRankingLoading}
                      className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/35 hover:bg-amber-100 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>冒険者○○を一括削除</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsAddingNewPlayer(true)}
                      className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>プレイヤー追加</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmResetAllRankings(true)}
                      disabled={isRankingLoading || rankingEntries.length === 0}
                      className="px-3 py-1.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>全ランキング一括リセット</span>
                    </button>
                  </div>
                </div>

                {confirmResetAllRankings && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-rose-800 dark:text-rose-300">
                      スプレッドシート上の全ランキングデータを一括消去しますか？（取り消せません）
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmResetAllRankings(false)}
                        className="px-3 py-1 rounded-lg border border-purple-300 bg-white dark:bg-[#1C142C] font-bold cursor-pointer"
                      >
                        キャンセル
                      </button>
                      <button
                        type="button"
                        onClick={handleResetAllRankings}
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        完全に消去
                      </button>
                    </div>
                  </div>
                )}

                {confirmDeleteUser && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-rose-800 dark:text-rose-300">
                      「{confirmDeleteUser}」をランキングとスプレッドシートから削除しますか？
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUser(null)}
                        className="px-3 py-1 rounded-lg border border-purple-300 bg-white dark:bg-[#1C142C] font-bold cursor-pointer"
                      >
                        キャンセル
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRankingUser(confirmDeleteUser)}
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        削除する
                      </button>
                    </div>
                  </div>
                )}

                {/* Add Player Form Modal/Box */}
                {isAddingNewPlayer && (
                  <form onSubmit={handleAddNewPlayerSubmit} className="p-3.5 rounded-2xl bg-purple-50 dark:bg-[#1E1533] border border-purple-300 dark:border-purple-700 flex flex-col sm:flex-row items-center gap-2 animate-card-enter">
                    <span className="text-xs font-bold text-[#241738] dark:text-white shrink-0">新規プレイヤー登録:</span>
                    <input
                      type="text"
                      value={newPlayerName}
                      onChange={e => setNewPlayerName(e.target.value)}
                      placeholder="ユーザー名を入力..."
                      className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-[#130E20] border border-purple-300 dark:border-purple-700 text-xs text-[#241738] dark:text-white outline-none"
                      autoFocus
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsAddingNewPlayer(false)}
                        className="px-3 py-1.5 rounded-xl border border-purple-300 text-xs text-[#5D4B7A] dark:text-purple-200 cursor-pointer"
                      >
                        キャンセル
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-bold cursor-pointer"
                      >
                        追加
                      </button>
                    </div>
                  </form>
                )}

                {/* Edit Player Score Modal */}
                {editingLeaderboardUser && (
                  <div className="p-4 rounded-2xl bg-purple-50 dark:bg-[#1E1533] border border-purple-400 dark:border-purple-600 space-y-3 animate-card-enter shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#241738] dark:text-white">
                        プレイヤー「{editingLeaderboardUser.username}」のスコア手動修正
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingLeaderboardUser(null)}
                        className="text-xs text-[#5D4B7A] hover:text-purple-700 cursor-pointer"
                      >
                        閉じる
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200 block mb-1">
                          合計学習時間 (分単位):
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editScoreWeeklyMinutes}
                          onChange={e => setEditScoreWeeklyMinutes(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-[#140E22] border border-purple-300 dark:border-purple-700 text-xs text-[#241738] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200 block mb-1">
                          習得済み単語数 (0〜{masterWords.length}):
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={masterWords.length}
                          value={editScoreWords}
                          onChange={e => setEditScoreWords(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-[#140E22] border border-purple-300 dark:border-purple-700 text-xs text-[#241738] dark:text-white"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingLeaderboardUser(null)}
                        className="px-3 py-1.5 rounded-xl border border-purple-300 text-xs font-semibold text-[#5D4B7A] dark:text-purple-200 cursor-pointer"
                      >
                        取り消し
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveUserScoreEdit}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        保存してスプレッドシートに反映
                      </button>
                    </div>
                  </div>
                )}

                {/* Rankings Table with Delete & Edit (Aligned strictly to A–H 8-column sheet) */}
                <div className="border border-purple-200 dark:border-purple-800/60 rounded-2xl overflow-hidden bg-white dark:bg-[#1E1533] shadow-xs">
                  <div className="grid grid-cols-12 px-3 sm:px-4 py-2.5 bg-purple-100/70 dark:bg-[#23193A] text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300 uppercase tracking-wider">
                    <div className="col-span-1 text-center">順位</div>
                    <div className="col-span-3">ユーザー名 / 称号</div>
                    <div className="col-span-2 text-right">合計学習</div>
                    <div className="col-span-2 text-right">習得語数</div>
                    <div className="col-span-1 text-right">連続</div>
                    <div className="col-span-1 text-right">最高点</div>
                    <div className="col-span-1 text-right">XP</div>
                    <div className="col-span-1 text-right">操作</div>
                  </div>

                  <div className="divide-y divide-purple-100 dark:divide-purple-900/50 max-h-80 overflow-y-auto">
                    {rankingEntries
                      .filter(r => !rankingSearch.trim() || r.username.toLowerCase().includes(rankingSearch.toLowerCase().trim()))
                      .map((r, idx) => {
                        const rankNum = idx + 1;
                        return (
                          <div
                            key={`${r.username}-${idx}`}
                            className="grid grid-cols-12 px-3 sm:px-4 py-2.5 items-center text-xs hover:bg-purple-50/60 dark:hover:bg-[#271C42]/50 transition"
                          >
                            <div className="col-span-1 text-center font-mono font-bold text-[#5D4B7A] dark:text-purple-400 tabular-nums">
                              {rankNum}
                            </div>
                            <div className="col-span-3 min-w-0 pr-1">
                              <div className="font-bold text-[#241738] dark:text-white truncate">
                                {r.username}
                              </div>
                              <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70 truncate">
                                {r.rankTitle || (r.level ? `Lv.${r.level}` : '-')}
                                {r.updatedAt ? ` · ${r.updatedAt}` : ''}
                              </div>
                            </div>
                            <div className="col-span-2 text-right font-mono text-purple-700 dark:text-purple-300 font-semibold tabular-nums truncate">
                              {formatDurationHuman(r.weeklyStudySeconds)}
                            </div>
                            <div className="col-span-2 text-right font-mono text-emerald-700 dark:text-emerald-400 font-bold tabular-nums truncate">
                              {r.masteredCount} 語
                            </div>
                            <div className="col-span-1 text-right font-mono text-orange-600 dark:text-orange-400 font-semibold tabular-nums text-[11px] truncate">
                              {r.streakDays ? `${r.streakDays}日` : '-'}
                            </div>
                            <div className="col-span-1 text-right font-mono text-violet-700 dark:text-purple-300 font-bold tabular-nums text-[11px]">
                              {r.quizBestScore ? `${r.quizBestScore}点` : '-'}
                            </div>
                            <div className="col-span-1 text-right font-mono text-amber-600 dark:text-amber-400 font-bold tabular-nums text-[11px]">
                              {r.xp ? `${r.xp}` : '-'}
                            </div>
                            <div className="col-span-1 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditUserModal(r)}
                                className="p-1 rounded-lg border border-purple-200 dark:border-purple-700 hover:bg-purple-100 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-300 transition cursor-pointer"
                                title="スコア修正"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUser(r.username)}
                                className="p-1 rounded-lg border border-rose-200 dark:border-rose-900 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                                title="このプレイヤーを削除"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    {rankingEntries.length === 0 && (
                      <div className="text-center py-8 text-xs text-[#5D4B7A] dark:text-purple-300/70">
                        ランキングデータがありません。「再読み込み」または「プレイヤー追加」をお試しください。
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 1: Local Study & Mastery Data Tools */}
            {activeTab === 'analytics' && (
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-5 sm:space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4">
                    <span className="text-xs text-[#5D4B7A] dark:text-purple-200/75">マスタ単語総数</span>
                    <div className="text-2xl font-bold font-mono text-[#241738] dark:text-white mt-1">
                      {masterWords.length}語
                    </div>
                  </div>
                  <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4">
                    <span className="text-xs text-[#5D4B7A] dark:text-purple-200/75">暗記済みチェック数</span>
                    <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                      {getMasteredWords().size}語
                    </div>
                  </div>
                  <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4">
                    <span className="text-xs text-[#5D4B7A] dark:text-purple-200/75">ローカル履歴件数</span>
                    <div className="text-2xl font-bold font-mono text-[#241738] dark:text-white mt-1">
                      {getStoredSessions().length}件
                    </div>
                  </div>
                  <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4">
                    <span className="text-xs text-[#5D4B7A] dark:text-purple-200/75">タイマー倍率</span>
                    <div className="text-2xl font-bold font-mono text-purple-600 dark:text-purple-400 mt-1">
                      {speedMultiplier}x
                    </div>
                  </div>
                </div>

                <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#241738] dark:text-white">
                    <Zap className="w-4 h-4 text-purple-500" />
                    <span>ローカル検証用データ操作</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <button
                      onClick={handleInjectSampleData}
                      className="p-3.5 rounded-xl border border-purple-200 dark:border-purple-800/50 bg-white dark:bg-[#1B142B] hover:border-purple-400 text-left transition cursor-pointer"
                    >
                      <div className="text-xs font-bold text-[#241738] dark:text-white flex items-center justify-between">
                        <span>サンプル履歴注入</span>
                        <Sparkles className="w-3.5 h-3.5 text-purple-500" />
                      </div>
                      <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/70 mt-1">過去5日分の履歴を端末に追加</p>
                    </button>

                    <button
                      onClick={() => handleAddBonus(3600)}
                      className="p-3.5 rounded-xl border border-purple-200 dark:border-purple-800/50 bg-white dark:bg-[#1B142B] hover:border-purple-400 text-left transition cursor-pointer"
                    >
                      <div className="text-xs font-bold text-[#241738] dark:text-white flex items-center justify-between">
                        <span>学習時間 +1時間</span>
                        <Clock className="w-3.5 h-3.5 text-purple-500" />
                      </div>
                      <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/70 mt-1">学習時間+3600秒をテスト付与</p>
                    </button>

                    <button
                      onClick={handleResetWordbookFlags}
                      className="p-3.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-purple-950/30 hover:bg-purple-100 text-left transition cursor-pointer"
                    >
                      <div className="text-xs font-bold text-purple-800 dark:text-purple-200 flex items-center justify-between">
                        <span>暗記ステータス初期化</span>
                        <RotateCcw className="w-3.5 h-3.5 text-purple-500" />
                      </div>
                      <p className="text-[11px] text-purple-700/80 dark:text-purple-300/70 mt-1">全単語を「未暗記」に戻す</p>
                    </button>

                    <button
                      onClick={handleClearHistory}
                      className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-left transition cursor-pointer"
                    >
                      <div className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between">
                        <span>ローカル履歴初期化</span>
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      </div>
                      <p className="text-[11px] text-rose-600/80 dark:text-rose-300/70 mt-1">端末内セッションログを削除</p>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Word Master Editor */}
            {activeTab === 'words' && (
              <div className="flex-1 flex flex-col overflow-hidden p-3.5 sm:p-6 space-y-3.5 sm:space-y-4">
                <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="font-bold text-[#241738] dark:text-white">Googleスプレッドシート リアルタイム連携</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      ({masterWords.length}語)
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
                    <Search className="w-4 h-4 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={wordSearch}
                      onChange={e => setWordSearch(e.target.value)}
                      placeholder="単語名、和訳、No.で絞り込み..."
                      className="w-full bg-white dark:bg-[#23193A] border border-purple-300 dark:border-purple-800 rounded-xl pl-9 pr-4 py-2 text-xs text-[#241738] dark:text-white"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleAddNewWord}
                      className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>新規追加</span>
                    </button>
                    <button
                      onClick={handleResetMasterWords}
                      className="px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-800 hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#4B386B] dark:text-purple-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>CSV初期値へ復元</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1 border border-purple-200 dark:border-purple-800/50 rounded-2xl p-3 bg-purple-50/40 dark:bg-[#1E1533]">
                  {filteredWords.slice(0, 100).map(word => {
                    const isEditing = editingWordId === word.id;

                    return (
                      <div
                        key={word.id}
                        className="p-3 rounded-xl bg-white dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 flex flex-col gap-2 text-xs"
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <div className="flex flex-col sm:flex-row gap-2">
                              <span className="font-mono font-bold text-purple-600 dark:text-purple-400 w-14 py-1.5">
                                No.{word.id}
                              </span>
                              <input
                                type="text"
                                value={editWordText}
                                onChange={e => setEditWordText(e.target.value)}
                                className="bg-purple-50/60 dark:bg-[#161024] border border-purple-500 rounded-lg px-2.5 py-1.5 text-[#241738] dark:text-white font-bold text-xs"
                                placeholder="英単語"
                              />
                              <input
                                type="text"
                                value={editMeaningText}
                                onChange={e => setEditMeaningText(e.target.value)}
                                className="flex-1 bg-purple-50/60 dark:bg-[#161024] border border-purple-500 rounded-lg px-2.5 py-1.5 text-[#241738] dark:text-white text-xs"
                                placeholder="意味 (\\ で区切り)"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={editExampleText}
                                onChange={e => setEditExampleText(e.target.value)}
                                className="bg-purple-50/60 dark:bg-[#161024] border border-purple-300 dark:border-purple-700 rounded-lg px-2.5 py-1.5 text-[#241738] dark:text-white text-xs"
                                placeholder="英語例文"
                              />
                              <input
                                type="text"
                                value={editExampleJpText}
                                onChange={e => setEditExampleJpText(e.target.value)}
                                className="bg-purple-50/60 dark:bg-[#161024] border border-purple-300 dark:border-purple-700 rounded-lg px-2.5 py-1.5 text-[#241738] dark:text-white text-xs"
                                placeholder="例文の日本語訳"
                              />
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => setEditingWordId(null)}
                                className="px-3 py-1.5 rounded-lg bg-purple-100 dark:bg-[#271C3F] text-[#4B386B] dark:text-purple-200 text-xs cursor-pointer"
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
                              <span className="font-mono font-bold text-purple-600 dark:text-purple-400 w-14 shrink-0">No.{word.id}</span>
                              <span className="font-bold text-[#241738] dark:text-white text-sm shrink-0">
                                {word.word}
                              </span>
                              <span className="text-[#5D4B7A] dark:text-purple-200/75 truncate">{word.meaning}</span>
                              {wordOverrides[word.id] && (
                                <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 shrink-0">
                                  · 修正済
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={() => speakWord(word.word)}
                                className="p-1 text-purple-600 dark:text-purple-400 cursor-pointer"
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
                                className="px-2.5 py-1 rounded-lg border border-purple-300 dark:border-purple-700 hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-200 text-xs font-medium cursor-pointer"
                              >
                                編集
                              </button>
                              {wordOverrides[word.id] && (
                                <button
                                  onClick={() => handleResetSingleWord(word.id)}
                                  className="px-2 py-1 rounded-lg border border-purple-300 dark:border-purple-700 text-[#5D4B7A] dark:text-purple-300 text-xs cursor-pointer"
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
                    <div className="text-center py-2 text-xs text-[#5D4B7A] dark:text-purple-300/70">
                      最初の100件を表示中（検索で絞り込んでください）
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tab 3: System Tweaks */}
            {activeTab === 'system' && (
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-5 sm:space-y-6">
                <FirestoreMigrationPanel
                  onMigrationComplete={info => {
                    setNoticeText(getSystemNotice());
                    showFeedback(info.message);
                  }}
                />
                <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#241738] dark:text-white flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-purple-500" />
                      <span>タイマー制限解除モード (Overclock)</span>
                    </div>
                    <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">
                      通常5〜20秒のインターバル制限を解除し、0.5秒〜60秒まで設定可能にします。
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={unrestrictedTime}
                    onChange={e => setUnrestrictedTime(e.target.checked)}
                    className="w-5 h-5 rounded accent-purple-500 cursor-pointer"
                  />
                </div>

                <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-3">
                  <div className="text-sm font-bold text-[#241738] dark:text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-purple-500" />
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
                            ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                            : 'bg-white dark:bg-[#1B142B] border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200'
                        }`}
                      >
                        {multiplier}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-3">
                  <div className="text-sm font-bold text-[#241738] dark:text-white flex items-center gap-2">
                    <Bell className="w-4 h-4 text-purple-500" />
                    <span>全ユーザー向けシステムお知らせバナー</span>
                  </div>
                  <input
                    type="text"
                    value={noticeText}
                    onChange={e => setNoticeText(e.target.value)}
                    placeholder="ホーム画面上部に表示するお知らせ文を入力..."
                    className="w-full bg-white dark:bg-[#1B142B] border border-purple-300 dark:border-purple-800 rounded-xl px-4 py-3 text-xs sm:text-sm text-[#241738] dark:text-white"
                  />
                </div>

                <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-3">
                  <div className="text-sm font-bold text-[#241738] dark:text-white flex items-center gap-2">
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
                        className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] hover:bg-purple-50 text-xs text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3 text-purple-500" />
                        <span>{snd.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <button
                    onClick={handleSaveSystemTweaks}
                    className="px-6 py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-2 transition shadow-md cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>システム設定を保存</span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab: Word & Memorization Tips Publisher */}
            {activeTab === 'tips' && <AdminWordTipsPanel masterWords={masterWords} />}

            {/* Tab: Handwriting Alphabet Trainer */}
            {activeTab === 'handwriting' && <AdminHandwritingTrainer />}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-t border-purple-200/80 dark:border-purple-900/50 bg-purple-50/70 dark:bg-[#23193A]/70">
          <div className="text-xs text-[#5D4B7A] dark:text-purple-300/75 font-mono">
            {isAuthenticated ? '管理者認証済み' : '未認証'}
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition shadow cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
