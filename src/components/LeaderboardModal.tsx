import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Trophy,
  Crown,
  Clock,
  CheckCircle2,
  User,
  Settings,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
  X,
  AlertCircle,
  HelpCircle,
  Search,
  Filter,
  ArrowUpDown,
  Flame,
  Zap,
  Swords,
  Award,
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
import { RpgFrameCorners } from './RpgDecorations';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  words: WordItem[];
  theme: ThemeMode;
}

type SortField =
  | 'time_desc'
  | 'words_desc'
  | 'streak_desc'
  | 'quiz_desc'
  | 'xp_desc'
  | 'time_asc'
  | 'name_asc';

type FilterOption =
  | 'all'
  | 'mastered_1000'
  | 'mastered_500'
  | 'active_this_week'
  | 'streak_active'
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
      setSyncStatus('スプレッドシートから最新データを取得中...');
      try {
        const list = await fetchLeaderboardData(targetUrl || gasUrl);
        setRankings(list);
        setSyncStatus(`ランキング更新完了 (${list.length}名)`);
      } catch {
        setSyncStatus('取得に失敗しました。URLをご確認ください。');
      } finally {
        setIsLoading(false);
        setTimeout(() => setSyncStatus(null), 3200);
      }
    },
    [gasUrl]
  );

  const handleSyncMyScore = useCallback(async () => {
    if (!username) {
      setIsEditingUsername(true);
      setSyncStatus('先にプレイヤー名を登録してください');
      return;
    }
    setIsLoading(true);
    setSyncStatus('スプレッドシートへリアルタイム送信中...');
    try {
      await postMyLeaderboardScore(username, myStats, undefined, gasUrl);
      setSyncStatus('最新スコアをスプレッドシートに送信しました！');
      await loadRankings();
    } catch {
      setSyncStatus('送信エラーが発生しました');
    } finally {
      setIsLoading(false);
      setTimeout(() => setSyncStatus(null), 3200);
    }
  }, [username, myStats, gasUrl, loadRankings]);

  useEffect(() => {
    if (isOpen) {
      loadRankings();
      if (username) {
        handleSyncMyScore();
      }
    }
  }, [isOpen]);

  // Filtered & Sorted Rankings
  const processedRankings = useMemo(() => {
    let list = [...rankings];

    // Ensure current user is in the list with local stats if not present yet
    if (username && !list.some(r => r.username.trim() === username.trim())) {
      list.push({
        username,
        weeklyStudySeconds: myStats.weeklyStudySeconds,
        masteredCount: myStats.masteredCount,
        streakDays: myStats.streakDays,
        todayStudySeconds: myStats.todayStudySeconds,
        quizBestScore: myStats.quizBestScore,
        level: myStats.level,
        rankTitle: myStats.rankTitle,
        xp: myStats.xp,
        updatedAt: '現在',
      });
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(r => r.username.toLowerCase().includes(q));
    }

    // Filter
    if (filterOpt === 'mastered_1000') {
      list = list.filter(r => r.masteredCount >= 1000);
    } else if (filterOpt === 'mastered_500') {
      list = list.filter(r => r.masteredCount >= 500);
    } else if (filterOpt === 'active_this_week') {
      list = list.filter(r => r.weeklyStudySeconds > 0);
    } else if (filterOpt === 'streak_active') {
      list = list.filter(r => (r.streakDays || 0) >= 1);
    } else if (filterOpt === 'me_only') {
      list = list.filter(r => r.username.trim() === username.trim());
    }

    // Sort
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
      if (sortField === 'streak_desc') {
        const streakA = a.streakDays || 0;
        const streakB = b.streakDays || 0;
        if (streakB !== streakA) return streakB - streakA;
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
        className="relative w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#161024] border-2 border-[#C9A45C]/70 dark:border-[#C9A45C]/40 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-card-enter"
      >
        <RpgFrameCorners />

        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF] dark:bg-[#1C142C] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 sm:p-2.5 rounded-xl bg-gradient-to-br from-[#C9A45C] to-amber-600 text-white shadow-sm">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-lg font-extrabold text-[#241738] dark:text-white">
                  週間総合学習ランキング
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 font-bold">
                  {weekRange.label}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] font-mono text-[#8C6D32] dark:text-[#E4C988]">
                Googleスプレッドシート リアルタイム自動連携中
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <a
              href={DEFAULT_SHEET_PUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#251B3D] text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:border-[#C9A45C] transition cursor-pointer"
              title="公開スプレッドシートをブラウザで開く"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>シート閲覧</span>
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

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-3.5 sm:space-y-4">
          {/* Expanded Player Registration & Multi-Stat RPG Banner */}
          <div className="rounded-2xl border-2 border-purple-200/90 dark:border-purple-800/80 bg-gradient-to-br from-white via-purple-50/60 to-violet-50/40 dark:from-[#1E1533] dark:via-[#22183A] dark:to-[#19112C] p-3.5 sm:p-5 shadow-sm space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#241738] dark:text-white min-w-0">
                <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300">
                  <User className="w-4 h-4 shrink-0" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-base font-extrabold text-purple-700 dark:text-purple-300 truncate">
                      {username || '未登録（名前を入力してください）'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-200/80 dark:bg-purple-800/70 text-purple-900 dark:text-purple-100 text-[10px] font-bold">
                      Lv.{myStats.level} {myStats.rankTitle}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#5D4B7A] dark:text-purple-300/70 font-mono mt-0.5">
                    自動同期: 有効 (タイマー完了・暗記変更時にリアルタイム反映)
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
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
            </div>

            {isEditingUsername && (
              <form onSubmit={handleSaveUsername} className="flex gap-2 animate-card-enter">
                <input
                  type="text"
                  maxLength={20}
                  value={usernameDraft}
                  onChange={e => setUsernameDraft(e.target.value)}
                  placeholder="ユーザー名を入力 (例: アテネの賢者, 太郎)"
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#130E20] border-2 border-purple-300 dark:border-purple-700 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  登録する
                </button>
              </form>
            )}

            {/* 5-Column Mini Stat Cards for the logged-in user */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-purple-200/60 dark:border-purple-900/50 text-xs">
              <div className="p-2 rounded-xl bg-white/70 dark:bg-[#160F26] border border-purple-100 dark:border-purple-900/40">
                <div className="flex items-center gap-1.5 text-[10px] text-[#5D4B7A] dark:text-purple-300/70">
                  <Clock className="w-3 h-3 text-purple-600" />
                  <span>今週の学習時間</span>
                </div>
                <div className="font-mono text-xs sm:text-sm font-bold text-[#241738] dark:text-white mt-0.5 truncate">
                  {formatDurationHm(myStats.weeklyStudySeconds)}
                </div>
              </div>

              <div className="p-2 rounded-xl bg-white/70 dark:bg-[#160F26] border border-purple-100 dark:border-purple-900/40">
                <div className="flex items-center gap-1.5 text-[10px] text-[#5D4B7A] dark:text-purple-300/70">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>習得語数</span>
                </div>
                <div className="font-mono text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                  {myStats.masteredCount} / {words.length}語
                </div>
              </div>

              <div className="p-2 rounded-xl bg-white/70 dark:bg-[#160F26] border border-purple-100 dark:border-purple-900/40">
                <div className="flex items-center gap-1.5 text-[10px] text-[#5D4B7A] dark:text-purple-300/70">
                  <Flame className="w-3 h-3 text-amber-500" />
                  <span>連続学習日数</span>
                </div>
                <div className="font-mono text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400 mt-0.5 truncate">
                  {myStats.streakDays} 日連続 🔥
                </div>
              </div>

              <div className="p-2 rounded-xl bg-white/70 dark:bg-[#160F26] border border-purple-100 dark:border-purple-900/40">
                <div className="flex items-center gap-1.5 text-[10px] text-[#5D4B7A] dark:text-purple-300/70">
                  <Swords className="w-3 h-3 text-violet-500" />
                  <span>クエスト最高点</span>
                </div>
                <div className="font-mono text-xs sm:text-sm font-bold text-violet-700 dark:text-purple-300 mt-0.5 truncate">
                  {myStats.quizBestScore} 点
                </div>
              </div>

              <div className="p-2 rounded-xl bg-white/70 dark:bg-[#160F26] border border-purple-100 dark:border-purple-900/40 col-span-2 sm:col-span-1">
                <div className="flex items-center gap-1.5 text-[10px] text-[#5D4B7A] dark:text-purple-300/70">
                  <Zap className="w-3 h-3 text-yellow-500" />
                  <span>累計XP</span>
                </div>
                <div className="font-mono text-xs sm:text-sm font-bold text-yellow-600 dark:text-yellow-400 mt-0.5 truncate">
                  {myStats.xp} XP
                </div>
              </div>
            </div>
          </div>

          {/* Search, Filter & Multi-Column Sort Controls */}
          <div className="rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-white/95 dark:bg-[#1E1533] p-3 space-y-2.5 shadow-xs">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {/* Search by username */}
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="ユーザー名・称号を検索..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-purple-50/70 dark:bg-[#140E22] border border-purple-200 dark:border-purple-800 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-400 hover:text-purple-600 text-xs font-bold"
                  >
                    ×
                  </button>
                )}
              </div>

              {/* Sort Order Selector */}
              <div className="flex items-center gap-1.5 shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <select
                  value={sortField}
                  onChange={e => setSortField(e.target.value as SortField)}
                  className="px-2.5 py-1.5 rounded-xl bg-purple-50/70 dark:bg-[#140E22] border border-purple-200 dark:border-purple-800 text-xs font-bold text-[#241738] dark:text-white outline-none cursor-pointer"
                >
                  <option value="time_desc">週間学習時間（多い順）</option>
                  <option value="words_desc">習得語数（多い順）</option>
                  <option value="streak_desc">連続学習日数（多い順）</option>
                  <option value="quiz_desc">クエスト最高点（高い順）</option>
                  <option value="xp_desc">累計XP（多い順）</option>
                  <option value="time_asc">学習時間（少ない順）</option>
                  <option value="name_asc">ユーザー名（あいうえお順）</option>
                </select>
              </div>
            </div>

            {/* Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-purple-100 dark:border-purple-900/40 text-[11px]">
              <span className="font-bold text-[#5D4B7A] dark:text-purple-300/80 mr-1 flex items-center gap-1">
                <Filter className="w-3 h-3" />
                <span>絞り込み:</span>
              </span>
              {[
                { id: 'all', label: `全員 (${rankings.length})` },
                { id: 'mastered_1000', label: '1000語以上' },
                { id: 'mastered_500', label: '500語以上' },
                { id: 'active_this_week', label: '今週学習あり' },
                { id: 'streak_active', label: 'ストリーク中 🔥' },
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
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'bg-purple-50/80 dark:bg-[#140E22] text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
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
                  <span>GAS 9カラム最新コード・設定手順</span>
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
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer shadow-xs whitespace-nowrap"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={handleResetToDefaultGasUrl}
                      className="px-3 py-2 rounded-xl border border-amber-400 bg-white dark:bg-[#1E1533] text-amber-900 dark:text-amber-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      初期値に戻す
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
                  Google Apps Script (GAS) 9カラム最新コード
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

          {/* Sync & Action Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-[#5D4B7A] dark:text-purple-300/80">
              <Sparkles className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              <span>
                表示中: <strong>{processedRankings.length}名</strong> / 全 {rankings.length}名
              </span>
            </div>

            <div className="flex items-center gap-2">
              {username && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleSyncMyScore}
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 hover:opacity-90 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>最新スコア送信</span>
                </button>
              )}
              <button
                type="button"
                disabled={isLoading}
                onClick={() => loadRankings()}
                className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1E1533] text-xs font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>再読み込み</span>
              </button>
            </div>
          </div>

          {syncStatus && (
            <div className="px-3 py-2 rounded-xl bg-purple-100 dark:bg-purple-950/60 border border-purple-300 dark:border-purple-700 text-xs font-bold text-purple-800 dark:text-purple-200 text-center animate-fade-in">
              {syncStatus}
            </div>
          )}

          {/* Expanded Rankings Table */}
          <div className="border-2 border-purple-200 dark:border-purple-800/80 rounded-2xl overflow-hidden bg-white/95 dark:bg-[#1B142B]/95 shadow-sm">
            <div className="grid grid-cols-12 px-3 sm:px-4 py-2.5 bg-purple-100/70 dark:bg-[#23193A] text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300 uppercase tracking-wider">
              <div className="col-span-1 text-center">順位</div>
              <div className="col-span-4 sm:col-span-3">プレイヤー・称号</div>
              <div className="col-span-4 sm:col-span-3 text-right">週間学習時間</div>
              <div className="col-span-3 sm:col-span-2 text-right">習得語数</div>
              <div className="hidden sm:block sm:col-span-1 text-center">連続</div>
              <div className="hidden sm:block sm:col-span-2 text-right">クエスト / XP</div>
            </div>

            <div className="divide-y divide-purple-100 dark:divide-purple-900/50 max-h-96 overflow-y-auto">
              {processedRankings.length === 0 ? (
                <div className="text-center py-10 text-xs text-[#5D4B7A] dark:text-purple-300/70 space-y-1">
                  <div>条件に一致するランキングデータがありません</div>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-purple-600 dark:text-purple-400 underline font-bold"
                    >
                      検索条件をクリア
                    </button>
                  )}
                </div>
              ) : (
                processedRankings.map((r, idx) => {
                  const isMe = username && r.username.trim() === username.trim();
                  const rankNum = idx + 1;
                  const wordPct = Math.min(100, Math.round((r.masteredCount / (words.length || 2300)) * 100));
                  const title = r.rankTitle || (r.level ? `Lv.${r.level}` : '見習い');

                  return (
                    <div
                      key={`${r.username}-${idx}`}
                      className={`grid grid-cols-12 px-3 sm:px-4 py-3 items-center text-xs transition ${
                        isMe
                          ? 'bg-purple-100/80 dark:bg-purple-900/40 font-bold border-l-4 border-purple-600'
                          : 'hover:bg-purple-50/50 dark:hover:bg-[#23193A]/50'
                      }`}
                    >
                      {/* Rank Medal / Number */}
                      <div className="col-span-1 text-center font-mono font-bold flex items-center justify-center">
                        {rankNum === 1 ? (
                          <span className="w-6 h-6 rounded-full bg-amber-400 text-white flex items-center justify-center shadow-xs text-sm">
                            🥇
                          </span>
                        ) : rankNum === 2 ? (
                          <span className="w-6 h-6 rounded-full bg-slate-300 text-slate-800 flex items-center justify-center shadow-xs text-sm">
                            🥈
                          </span>
                        ) : rankNum === 3 ? (
                          <span className="w-6 h-6 rounded-full bg-amber-700 text-white flex items-center justify-center shadow-xs text-sm">
                            🥉
                          </span>
                        ) : (
                          <span className="text-[#5D4B7A] dark:text-purple-400 font-bold">{rankNum}</span>
                        )}
                      </div>

                      {/* Username + Title */}
                      <div className="col-span-4 sm:col-span-3 min-w-0 pr-1">
                        <div className="font-bold text-[#241738] dark:text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{r.username}</span>
                          {isMe && (
                            <span className="px-1.5 py-0.2 rounded-md bg-purple-600 text-white text-[9px] shrink-0">
                              あなた
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70 truncate flex items-center gap-1">
                          <Award className="w-2.5 h-2.5 text-purple-500 shrink-0" />
                          <span className="truncate">{title}</span>
                        </div>
                      </div>

                      {/* Weekly Study Time */}
                      <div className="col-span-4 sm:col-span-3 text-right font-mono text-purple-700 dark:text-purple-300 font-semibold truncate">
                        <div>{formatDurationHm(r.weeklyStudySeconds)}</div>
                        {r.todayStudySeconds !== undefined && r.todayStudySeconds > 0 && (
                          <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">
                            本日: {Math.floor(r.todayStudySeconds / 60)}分
                          </div>
                        )}
                      </div>

                      {/* Mastered Word Count with mini progress */}
                      <div className="col-span-3 sm:col-span-2 text-right font-mono">
                        <div className="text-emerald-700 dark:text-emerald-400 font-bold">
                          {r.masteredCount} 語
                        </div>
                        <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">
                          進捗 {wordPct}%
                        </div>
                      </div>

                      {/* Streak Days */}
                      <div className="hidden sm:flex sm:col-span-1 items-center justify-center font-mono font-bold text-amber-600 dark:text-amber-400">
                        {r.streakDays ? (
                          <span className="inline-flex items-center gap-0.5 text-xs">
                            <Flame className="w-3 h-3 text-amber-500" />
                            <span>{r.streakDays}日</span>
                          </span>
                        ) : (
                          <span className="text-purple-300 dark:text-purple-700 text-[11px]">-</span>
                        )}
                      </div>

                      {/* Quiz / XP */}
                      <div className="hidden sm:block sm:col-span-2 text-right font-mono text-[11px]">
                        <div className="font-bold text-violet-700 dark:text-purple-300">
                          {r.quizBestScore ? `${r.quizBestScore}点` : '-'}
                        </div>
                        <div className="text-[10px] text-yellow-600 dark:text-yellow-400">
                          {r.xp ? `${r.xp} XP` : ''}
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
