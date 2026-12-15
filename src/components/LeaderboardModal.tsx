import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Trophy,
  Settings,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  X,
  AlertCircle,
  HelpCircle,
  Search,
  ArrowUpDown,
} from 'lucide-react';
import { WordItem, ThemeMode } from '../types';
import {
  DEFAULT_GAS_URL,
  DEFAULT_SHEET_PUB_URL,
  LeaderboardEntry,
  getStoredGasUrl,
  setStoredGasUrl,
  getStoredUsername,
  setStoredUsername,
  fetchLeaderboardData,
  postMyLeaderboardScore,
  getCurrentWeekRange,
  calculateMyWeeklyStats,
  getGasScriptTemplate,
} from '../utils/rankingService';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  words: WordItem[];
  theme: ThemeMode;
}

type SortField =
  | 'time_desc'
  | 'words_desc'
  | 'quiz_desc'
  | 'xp_desc'
  | 'time_asc'
  | 'name_asc';

type FilterOption =
  | 'all'
  | 'mastered_1000'
  | 'mastered_500'
  | 'active_this_week'
  | 'me_only';

function formatDurationHm(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}時間 ${m}分`;
  return `${m}分`;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  onClose,
  words,
}) => {
  const [username, setUsername] = useState<string>(() => getStoredUsername());
  const [usernameDraft, setUsernameDraft] = useState<string>(username);
  const [isEditingUsername, setIsEditingUsername] = useState<boolean>(!username);

  const [gasUrl, setGasUrl] = useState<string>(() => getStoredGasUrl());
  const [gasUrlDraft, setGasUrlDraft] = useState<string>(gasUrl);
  const [isConfigOpen, setIsConfigOpen] = useState<boolean>(false);
  const [showGasCodeModal, setShowGasCodeModal] = useState<boolean>(false);

  const [rankings, setRankings] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Search & Filter & Sort state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('time_desc');
  const [filterOpt, setFilterOpt] = useState<FilterOption>('all');

  const weekRange = useMemo(() => getCurrentWeekRange(), []);
  const myStats = useMemo(() => calculateMyWeeklyStats(words.length), [words.length]);

  const handleSaveUsername = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = usernameDraft.trim();
    if (!trimmed) return;
    setStoredUsername(trimmed);
    setUsername(trimmed);
    setIsEditingUsername(false);
  };

  const handleSaveGasUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = gasUrlDraft.trim() || DEFAULT_GAS_URL;
    setStoredGasUrl(trimmed);
    setGasUrl(trimmed);
    setIsConfigOpen(false);
    loadRankings(trimmed);
  };

  const handleResetToDefaultGasUrl = () => {
    setGasUrlDraft(DEFAULT_GAS_URL);
    setStoredGasUrl(DEFAULT_GAS_URL);
    setGasUrl(DEFAULT_GAS_URL);
    setIsConfigOpen(false);
    loadRankings(DEFAULT_GAS_URL);
  };

  const loadRankings = useCallback(
    async (targetUrl?: string) => {
      setIsLoading(true);
      setSyncStatus('取得中...');
      try {
        const list = await fetchLeaderboardData(targetUrl || gasUrl);
        setRankings(list);
        setSyncStatus(`更新完了 (${list.length}名)`);
      } catch {
        setSyncStatus('取得に失敗しました');
      } finally {
        setIsLoading(false);
        setTimeout(() => setSyncStatus(null), 2600);
      }
    },
    [gasUrl]
  );

  const handleSyncMyScore = useCallback(async () => {
    if (!username) {
      setIsEditingUsername(true);
      setSyncStatus('プレイヤー名を入力してください');
      return;
    }
    setIsLoading(true);
    setSyncStatus('送信中...');
    try {
      await postMyLeaderboardScore(username, myStats, undefined, gasUrl);
      await loadRankings();
    } catch {
      setSyncStatus('送信エラー');
    } finally {
      setIsLoading(false);
      setTimeout(() => setSyncStatus(null), 2600);
    }
  }, [username, myStats, gasUrl, loadRankings]);

  useEffect(() => {
    if (isOpen) {
      loadRankings();
      if (username) {
        handleSyncMyScore();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Filtered & Sorted Rankings (aligned strictly with 8-column A–H schema)
  const processedRankings = useMemo(() => {
    let list = [...rankings];

    if (username && !list.some(r => r.username.trim() === username.trim())) {
      list.push({
        username,
        weeklyStudySeconds: myStats.weeklyStudySeconds,
        masteredCount: myStats.masteredCount,
        todayStudySeconds: myStats.todayStudySeconds,
        quizBestScore: myStats.quizBestScore,
        level: myStats.level,
        rankTitle: `Lv.${myStats.level} ${myStats.rankTitle}`,
        xp: myStats.xp,
        updatedAt: '現在',
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        r =>
          r.username.toLowerCase().includes(q) ||
          (r.rankTitle || '').toLowerCase().includes(q)
      );
    }

    if (filterOpt === 'mastered_1000') {
      list = list.filter(r => r.masteredCount >= 1000);
    } else if (filterOpt === 'mastered_500') {
      list = list.filter(r => r.masteredCount >= 500);
    } else if (filterOpt === 'active_this_week') {
      list = list.filter(r => r.weeklyStudySeconds > 0);
    } else if (filterOpt === 'me_only') {
      list = list.filter(r => r.username.trim() === username.trim());
    }

    list.sort((a, b) => {
      if (sortField === 'time_desc') {
        if (b.weeklyStudySeconds !== a.weeklyStudySeconds) {
          return b.weeklyStudySeconds - a.weeklyStudySeconds;
        }
        return b.masteredCount - a.masteredCount;
      }
      if (sortField === 'time_asc') {
        return a.weeklyStudySeconds - b.weeklyStudySeconds;
      }
      if (sortField === 'words_desc') {
        if (b.masteredCount !== a.masteredCount) {
          return b.masteredCount - a.masteredCount;
        }
        return b.weeklyStudySeconds - a.weeklyStudySeconds;
      }
      if (sortField === 'quiz_desc') {
        const qA = a.quizBestScore || 0;
        const qB = b.quizBestScore || 0;
        if (qB !== qA) return qB - qA;
        return b.masteredCount - a.masteredCount;
      }
      if (sortField === 'xp_desc') {
        const xpA = a.xp || 0;
        const xpB = b.xp || 0;
        if (xpB !== xpA) return xpB - xpA;
        return b.masteredCount - a.masteredCount;
      }
      if (sortField === 'name_asc') {
        return a.username.localeCompare(b.username, 'ja');
      }
      return 0;
    });

    return list;
  }, [rankings, username, myStats, searchQuery, filterOpt, sortField]);

  if (!isOpen) return null;

  const copyGasCodeToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(getGasScriptTemplate());
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {}
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-black/70 dark:bg-black/85 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="週間学習ランキング"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="relative w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#161024] border border-[#C9A45C]/60 dark:border-[#C9A45C]/35 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-card-enter"
      >

        {/* Clean Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF] dark:bg-[#1C142C] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-gradient-to-br from-[#C9A45C] to-amber-600 text-white shadow-sm shrink-0">
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-extrabold text-[#241738] dark:text-white truncate">
                週間学習ランキング
              </h2>
              <p className="text-[11px] font-mono text-[#6D5B8A] dark:text-purple-300/75 truncate">
                {weekRange.label} · Googleスプレッドシート自動同期
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <a
              href={DEFAULT_SHEET_PUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#251B3D] text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:border-[#C9A45C] transition cursor-pointer"
              title="公開スプレッドシートを開く"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>シート</span>
            </a>

            <button
              type="button"
              onClick={() => setIsConfigOpen(prev => !prev)}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:border-[#C9A45C] transition cursor-pointer"
              title="GAS連携設定"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/50 text-[#5D4B7A] dark:text-purple-200 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4">
          {/* Compact Player Summary Strip (Zero nested box clutter) */}
          <div className="rounded-2xl border border-purple-200/90 dark:border-purple-800/70 bg-purple-50/50 dark:bg-[#1E1533] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                <span className="font-mono text-base font-extrabold text-[#241738] dark:text-white truncate">
                  {username || '未登録'}
                </span>
                <span className="text-xs font-semibold text-purple-700 dark:text-purple-300">
                  Lv.{myStats.level} {myStats.rankTitle}
                </span>
              </div>

              {!isEditingUsername ? (
                <button
                  type="button"
                  onClick={() => {
                    setUsernameDraft(username);
                    setIsEditingUsername(true);
                  }}
                  className="text-xs font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                >
                  名前を変更
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsEditingUsername(false)}
                  className="text-xs text-[#5D4B7A] dark:text-purple-300/70 hover:underline cursor-pointer"
                >
                  キャンセル
                </button>
              )}
            </div>

            {isEditingUsername && (
              <form onSubmit={handleSaveUsername} className="flex gap-2">
                <input
                  type="text"
                  maxLength={20}
                  value={usernameDraft}
                  onChange={e => setUsernameDraft(e.target.value)}
                  placeholder="ユーザー名を入力 (例: アテネの賢者)"
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#130E20] border border-purple-300 dark:border-purple-700 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
                >
                  登録
                </button>
              </form>
            )}

            {/* Flat divider-separated stat line matching A–H sheet columns */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-y-2 gap-x-3 pt-2.5 border-t border-purple-200/70 dark:border-purple-800/60 text-xs">
              <div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">今週の学習</div>
                <div className="font-mono font-bold text-[#241738] dark:text-white tabular-nums">
                  {formatDurationHm(myStats.weeklyStudySeconds)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">習得語数</div>
                <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {myStats.masteredCount} / {words.length}語
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">本日の学習</div>
                <div className="font-mono font-bold text-purple-700 dark:text-purple-300 tabular-nums">
                  {Math.floor(myStats.todayStudySeconds / 60)}分
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">クエスト最高点</div>
                <div className="font-mono font-bold text-violet-700 dark:text-purple-300 tabular-nums">
                  {myStats.quizBestScore.toLocaleString()}点
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">累計XP</div>
                <div className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {myStats.xp.toLocaleString()} XP
                </div>
              </div>
            </div>
          </div>

          {/* Search, Sort & Filter Toolbar */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="プレイヤー名・称号で検索..."
                  className="w-full pl-8 pr-7 py-2 rounded-xl bg-purple-50/60 dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-400 hover:text-purple-600 text-xs font-bold cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                <select
                  value={sortField}
                  onChange={e => setSortField(e.target.value as SortField)}
                  className="px-3 py-2 rounded-xl bg-purple-50/60 dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800 text-xs font-bold text-[#241738] dark:text-white outline-none cursor-pointer"
                >
                  <option value="time_desc">週間学習時間（多い順）</option>
                  <option value="words_desc">習得語数（多い順）</option>
                  <option value="quiz_desc">クエスト最高点（高い順）</option>
                  <option value="xp_desc">累計XP（多い順）</option>
                  <option value="time_asc">週間学習時間（少ない順）</option>
                  <option value="name_asc">ユーザー名（あいうえお順）</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {[
                  { id: 'all', label: `全員 (${rankings.length})` },
                  { id: 'mastered_1000', label: '1000語以上' },
                  { id: 'mastered_500', label: '500語以上' },
                  { id: 'active_this_week', label: '今週学習あり' },
                  { id: 'me_only', label: '自分のみ' },
                ].map(f => {
                  const active = filterOpt === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterOpt(f.id as FilterOption)}
                      className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                        active
                          ? 'bg-purple-600 text-white'
                          : 'text-[#5D4B7A] dark:text-purple-200/80 hover:bg-purple-100/70 dark:hover:bg-[#23193A]'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {syncStatus && (
                  <span className="text-[11px] font-medium text-purple-600 dark:text-purple-300">
                    {syncStatus}
                  </span>
                )}
                {username && (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={handleSyncMyScore}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                    <span>スコア送信</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => loadRankings()}
                  className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#1E1533] text-xs font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>更新</span>
                </button>
              </div>
            </div>
          </div>

          {/* Collapsible GAS URL Config Panel */}
          {isConfigOpen && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/40 p-4 space-y-3 animate-card-enter">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Google Apps Script (GAS) Web App 設定</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGasCodeModal(true)}
                  className="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>GAS 8カラム (A〜H) コード表示</span>
                </button>
              </div>

              <form onSubmit={handleSaveGasUrl} className="space-y-2">
                <label className="text-[11px] font-medium text-amber-900/80 dark:text-amber-200/80 block">
                  Web App URL:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={gasUrlDraft}
                    onChange={e => setGasUrlDraft(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#130E20] border border-amber-300 dark:border-amber-700 text-xs text-[#241738] dark:text-white outline-none focus:border-amber-500 font-mono"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={handleResetToDefaultGasUrl}
                      className="px-3 py-2 rounded-xl border border-amber-400 bg-white dark:bg-[#1E1533] text-amber-900 dark:text-amber-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      初期値
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* GAS Code View Modal */}
          {showGasCodeModal && (
            <div className="rounded-2xl border border-[#C9A45C] bg-[#161024] p-4 space-y-3 text-purple-100 animate-card-enter">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-[#E4C988]">
                  Google Apps Script (GAS) 8カラム (A〜H) 対応コード
                </div>
                <button
                  type="button"
                  onClick={copyGasCodeToClipboard}
                  className="px-3 py-1.5 rounded-lg bg-[#C9A45C] hover:bg-amber-500 text-[#161024] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'コピー完了！' : 'コードをコピー'}</span>
                </button>
              </div>
              <pre className="p-3 rounded-xl bg-[#0F0A18] text-[10px] font-mono text-purple-200 overflow-x-auto max-h-56 border border-purple-900">
                {getGasScriptTemplate()}
              </pre>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGasCodeModal(false)}
                  className="px-3 py-1.5 rounded-xl border border-purple-700 text-xs font-semibold text-purple-200 cursor-pointer"
                >
                  閉じる
                </button>
              </div>
            </div>
          )}

          {/* Clean Rankings Table */}
          <div className="border border-purple-200/90 dark:border-purple-800/70 rounded-2xl overflow-hidden bg-white dark:bg-[#1B142B]">
            <div className="grid grid-cols-12 px-3 sm:px-4 py-2.5 bg-purple-50/90 dark:bg-[#23193A] text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300 border-b border-purple-200/60 dark:border-purple-900/50">
              <div className="col-span-1 text-center">#</div>
              <div className="col-span-5 sm:col-span-4">プレイヤー</div>
              <div className="col-span-3 text-right">週間学習</div>
              <div className="col-span-3 sm:col-span-2 text-right">習得語数</div>
              <div className="hidden sm:block sm:col-span-2 text-right">最高点 / XP</div>
            </div>

            <div className="divide-y divide-purple-100/80 dark:divide-purple-900/40 max-h-96 overflow-y-auto">
              {processedRankings.length === 0 ? (
                <div className="text-center py-10 text-xs text-[#5D4B7A] dark:text-purple-300/70 space-y-1.5">
                  <div>該当するランキングデータがありません</div>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-purple-600 dark:text-purple-400 underline font-bold cursor-pointer"
                    >
                      検索をクリア
                    </button>
                  )}
                </div>
              ) : (
                processedRankings.map((r, idx) => {
                  const isMe = username && r.username.trim() === username.trim();
                  const rankNum = idx + 1;
                  const wordPct = Math.min(
                    100,
                    Math.round((r.masteredCount / (words.length || 2300)) * 100)
                  );
                  const title = r.rankTitle || (r.level ? `Lv.${r.level}` : 'Lv.1');

                  const rankColorClass =
                    rankNum === 1
                      ? 'text-[#C9A45C] dark:text-[#E4C988] text-sm font-black'
                      : rankNum === 2
                      ? 'text-slate-500 dark:text-slate-300 text-sm font-extrabold'
                      : rankNum === 3
                      ? 'text-amber-700 dark:text-amber-500 text-sm font-extrabold'
                      : 'text-[#6D5B8A] dark:text-purple-400 font-bold';

                  return (
                    <div
                      key={`${r.username}-${idx}`}
                      className={`grid grid-cols-12 px-3 sm:px-4 py-3 items-center text-xs transition ${
                        isMe
                          ? 'bg-purple-50/90 dark:bg-purple-900/30'
                          : 'hover:bg-purple-50/40 dark:hover:bg-[#23193A]/40'
                      }`}
                    >
                      <div className={`col-span-1 text-center font-mono tabular-nums ${rankColorClass}`}>
                        {rankNum}
                      </div>

                      <div className="col-span-5 sm:col-span-4 min-w-0 pr-2">
                        <div className="font-bold text-[#241738] dark:text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{r.username}</span>
                          {isMe && (
                            <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 shrink-0">
                              (あなた)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6D5B8A] dark:text-purple-300/70 truncate">
                          {title}
                        </div>
                      </div>

                      <div className="col-span-3 text-right font-mono tabular-nums truncate">
                        <div className="font-semibold text-[#241738] dark:text-purple-100">
                          {formatDurationHm(r.weeklyStudySeconds)}
                        </div>
                        {r.todayStudySeconds !== undefined && r.todayStudySeconds > 0 && (
                          <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">
                            本日 {Math.floor(r.todayStudySeconds / 60)}分
                          </div>
                        )}
                      </div>

                      <div className="col-span-3 sm:col-span-2 text-right font-mono tabular-nums">
                        <div className="text-emerald-700 dark:text-emerald-400 font-bold">
                          {r.masteredCount.toLocaleString()}語
                        </div>
                        <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">
                          {wordPct}%
                        </div>
                      </div>

                      <div className="hidden sm:block sm:col-span-2 text-right font-mono tabular-nums text-[11px]">
                        <div className="font-bold text-purple-700 dark:text-purple-300">
                          {r.quizBestScore ? `${r.quizBestScore.toLocaleString()}点` : '-'}
                        </div>
                        <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">
                          {r.xp ? `${r.xp.toLocaleString()} XP` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
