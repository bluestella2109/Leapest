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
import { clearAllStoredSessions, getStoredSessions } from '../utils/history';
import { clearWordbookData, getMasteredWords } from '../utils/wordbook';
import { playAlertSound, speakWord } from '../utils/audio';
import { AdminDebugPanel } from './AdminDebugPanel';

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-[#241738]/65 dark:bg-black/85 backdrop-blur-md">
      <div className="w-full max-w-5xl bg-[#FAF7FF] dark:bg-[#161024] border border-purple-200 dark:border-purple-800/60 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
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
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-purple-500 to-violet-600 hover:opacity-95 disabled:opacity-50 text-white font-bold text-sm transition shadow-md cursor-pointer"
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
                { id: 'words', label: `単語 (${masterWords.length})`, icon: Database },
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
                      className="px-3 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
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
                            ? 'bg-gradient-to-r from-purple-500 to-violet-600 text-white border-purple-500 shadow-sm'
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
                    className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-500 to-violet-600 text-white font-bold text-xs flex items-center gap-2 transition shadow-md cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>システム設定を保存</span>
                  </button>
                </div>
              </div>
            )}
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
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:opacity-95 text-white text-xs font-bold transition shadow cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
