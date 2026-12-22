import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Trophy,
  RefreshCw,
  ExternalLink,
  X,
  Search,
  ArrowUpDown,
  ChevronRight,
  Clock,
  BookOpen,
  Flame,
  Gamepad2,
  Sparkles,
  Calendar,
  Award,
  Lock,
} from 'lucide-react';
import { WordItem, ThemeMode } from '../types';
import {
  DEFAULT_GAS_URL,
  DEFAULT_SHEET_PUB_URL,
  LeaderboardEntry,
  getStoredUsername,
  isUsernameLocked,
  isAdventurerPlaceholderName,
  fetchLeaderboardData,
  postMyLeaderboardScore,
  registerLockedUsername,
  getCurrentWeekRange,
  calculateMyWeeklyStats,
} from '../utils/rankingService';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  words: WordItem[];
  theme: ThemeMode;
}

type SortField =
  | 'time_desc'
  | 'streak_desc'
  | 'words_desc'
  | 'quiz_desc'
  | 'xp_desc'
  | 'time_asc'
  | 'name_asc';

type FilterOption =
  | 'all'
  | 'streak_3'
  | 'mastered_1000'
  | 'mastered_500'
  | 'active_this_week'
  | 'me_only';

function formatDurationHms(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}時間${m}分${s}秒`;
  if (m > 0) return `${m}分${s}秒`;
  return `${s}秒`;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  onClose,
  words,
}) => {
  const [username, setUsername] = useState<string>(() => getStoredUsername());
  const [usernameDraft, setUsernameDraft] = useState<string>(username);
  const [isEditingUsername, setIsEditingUsername] = useState<boolean>(!username);
  const [usernameError, setUsernameError] = useState<string | null>(null);

  const [rankings, setRankings] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<{
    entry: LeaderboardEntry;
    rankNum: number;
  } | null>(null);

  // Search & Filter & Sort state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('time_desc');
  const [filterOpt, setFilterOpt] = useState<FilterOption>('all');

  const weekRange = useMemo(() => getCurrentWeekRange(), []);
  const myStats = useMemo(() => calculateMyWeeklyStats(words.length), [words.length, isOpen]);

  const loadRankings = useCallback(async () => {
    setIsLoading(true);
    setSyncStatus('取得中...');
    try {
      const list = await fetchLeaderboardData(DEFAULT_GAS_URL);
      setRankings(list);
      setSyncStatus(`更新完了 (${list.length}名)`);
    } catch {
      setSyncStatus('取得に失敗しました');
    } finally {
      setIsLoading(false);
      setTimeout(() => setSyncStatus(null), 2600);
    }
  }, []);

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = usernameDraft.trim();
    setUsernameError(null);
    if (!trimmed || trimmed.length < 2) {
      setUsernameError('ユーザー名は2文字以上で入力してください。');
      return;
    }
    if (isAdventurerPlaceholderName(trimmed)) {
      setUsernameError('「冒険者」などの仮名は登録できません。');
      return;
    }
    if (isUsernameLocked()) {
      setUsernameError('この端末ではすでにユーザー名がロック登録されています。');
      return;
    }

    setIsLoading(true);
    setSyncStatus('登録中...');
    try {
      const myEntry = await registerLockedUsername(trimmed);
      setUsername(trimmed);
      setIsEditingUsername(false);
      setRankings(prev => {
        const filtered = prev.filter(r => r.username.trim() !== trimmed);
        return [myEntry, ...filtered];
      });
      await loadRankings();
    } catch (err) {
      setUsernameError(err instanceof Error ? err.message : '登録エラーが発生しました');
      setSyncStatus('登録エラー');
    } finally {
      setIsLoading(false);
      setTimeout(() => setSyncStatus(null), 2600);
    }
  };

  const handleSyncMyScore = useCallback(async () => {
    if (!username) {
      setIsEditingUsername(true);
      setSyncStatus('プレイヤー名を入力してください');
      return;
    }
    setIsLoading(true);
    setSyncStatus('送信中...');
    try {
      await postMyLeaderboardScore(username, myStats);
      await loadRankings();
    } catch {
      setSyncStatus('送信エラー');
    } finally {
      setIsLoading(false);
      setTimeout(() => setSyncStatus(null), 2600);
    }
  }, [username, myStats, loadRankings]);

  useEffect(() => {
    if (isOpen) {
      const latestName = getStoredUsername();
      setUsername(latestName);
      setUsernameDraft(latestName);
      setIsEditingUsername(!latestName);
      setSelectedPlayer(null);
      loadRankings();
      if (latestName) {
        postMyLeaderboardScore(latestName, calculateMyWeeklyStats(words.length)).catch(() => {});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Filtered & Sorted Rankings (aligned strictly with 8-column A-H schema)
  const processedRankings = useMemo(() => {
    let list = [...rankings];

    if (username && !list.some(r => r.username.trim() === username.trim())) {
      list.push({
        username,
        weeklyStudySeconds: myStats.weeklyStudySeconds,
        masteredCount: myStats.masteredCount,
        streakDays: myStats.streakDays,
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

    if (filterOpt === 'streak_3') {
      list = list.filter(r => (r.streakDays || 0) >= 3);
    } else if (filterOpt === 'mastered_1000') {
      list = list.filter(r => r.masteredCount >= 1000);
    } else if (filterOpt === 'mastered_500') {
      list = list.filter(r => r.masteredCount >= 500);
    } else if (filterOpt === 'active_this_week') {
      list = list.filter(r => r.weeklyStudySeconds > 0);
    } else if (filterOpt === 'me_only') {
      list = list.filter(r => r.username.trim() === username.trim());
    }

    list.sort((a, b) => {
      if (sortField === 'streak_desc') {
        const sA = a.streakDays || 0;
        const sB = b.streakDays || 0;
        if (sB !== sA) return sB - sA;
        if (b.weeklyStudySeconds !== a.weeklyStudySeconds) {
          return b.weeklyStudySeconds - a.weeklyStudySeconds;
        }
        return b.masteredCount - a.masteredCount;
      }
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

  const totalVocab = words.length || 2300;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-black/70 dark:bg-black/85 backdrop-blur-md animate-backdrop-fade"
      role="dialog"
      aria-modal="true"
      aria-label="週間学習ランキング"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="relative w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#161024] border border-[#C9A45C]/60 dark:border-[#C9A45C]/35 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-modal-enter"
      >
        {/* Clean Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF] dark:bg-[#1C142C] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-[#C9A45C] text-white shadow-sm shrink-0">
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-extrabold text-[#241738] dark:text-white truncate">
                週間学習ランキング
              </h2>
              <p className="text-[11px] font-mono text-[#6D5B8A] dark:text-purple-300/75 truncate">
                {weekRange.label} / 自動同期中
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
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/50 text-[#5D4B7A] dark:text-purple-200 transition cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4">
          {/* Compact Player Summary Strip */}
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

              {username && isUsernameLocked() ? (
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-100/80 dark:bg-purple-900/40 text-[11px] font-bold text-purple-700 dark:text-purple-200"
                  title="同一端末・ブラウザでの複数ID重複登録を防ぐため固定されています"
                >
                  <Lock className="w-3 h-3" />
                  <span>1端末1ID（重複防止ロック中）</span>
                </span>
              ) : (
                <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  固有ユーザー名を登録してください
                </span>
              )}
            </div>

            {!username && isEditingUsername && (
              <form onSubmit={handleSaveUsername} className="space-y-1.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={20}
                    value={usernameDraft}
                    onChange={e => {
                      setUsernameDraft(e.target.value);
                      if (usernameError) setUsernameError(null);
                    }}
                    placeholder="ユーザー名を入力 (2〜20文字)"
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#130E20] border border-purple-300 dark:border-purple-700 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    登録する
                  </button>
                </div>
                {usernameError && (
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                    {usernameError}
                  </p>
                )}
              </form>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-y-2 gap-x-3 pt-2.5 border-t border-purple-200/70 dark:border-purple-800/60 text-xs">
              <div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">連続学習</div>
                <div className="font-mono font-bold text-orange-600 dark:text-orange-400 tabular-nums flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span>{myStats.streakDays}日</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">今週の学習</div>
                <div className="font-mono font-bold text-[#241738] dark:text-white tabular-nums">
                  {formatDurationHms(myStats.weeklyStudySeconds)}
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
                  {formatDurationHms(myStats.todayStudySeconds)}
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
                  className="w-full pl-8 pr-8 py-2 rounded-xl bg-purple-50/60 dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="検索をクリア"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-400 hover:text-purple-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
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
                  <option value="streak_desc">連続学習日数（長い順）</option>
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
                  { id: 'streak_3', label: '連続3日以上' },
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

          {/* Clean Rankings Table */}
          <div className="border border-purple-200/90 dark:border-purple-800/70 rounded-2xl overflow-hidden bg-white dark:bg-[#1B142B]">
            <div className="grid grid-cols-12 px-3 sm:px-4 py-2.5 bg-purple-50/90 dark:bg-[#23193A] text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300 border-b border-purple-200/60 dark:border-purple-900/50">
              <div className="col-span-1 text-center">順位</div>
              <div className="col-span-5 sm:col-span-4">プレイヤー (タップで詳細)</div>
              <div className="col-span-3 sm:col-span-2 text-right">連続日数</div>
              <div className="hidden sm:block sm:col-span-2 text-right">週間学習</div>
              <div className="col-span-3 sm:col-span-3 text-right">習得 / XP</div>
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
                  const wordPct = Math.min(100, Math.round((r.masteredCount / totalVocab) * 100));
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
                    <button
                      key={`${r.username}-${idx}`}
                      type="button"
                      onClick={() => setSelectedPlayer({ entry: r, rankNum })}
                      className={`w-full text-left grid grid-cols-12 px-3 sm:px-4 py-3 items-center text-xs transition cursor-pointer group ${
                        isMe
                          ? 'bg-purple-50/90 dark:bg-purple-900/30 hover:bg-purple-100/80 dark:hover:bg-purple-900/45'
                          : 'hover:bg-purple-50/50 dark:hover:bg-[#23193A]/50'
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
                          <ChevronRight className="w-3.5 h-3.5 text-purple-400 opacity-0 group-hover:opacity-100 transition shrink-0" />
                        </div>
                        <div className="text-[11px] text-[#6D5B8A] dark:text-purple-300/70 truncate">
                          {title}
                        </div>
                      </div>

                      <div className="col-span-3 sm:col-span-2 text-right font-mono tabular-nums">
                        <div className={`font-extrabold inline-flex items-center justify-end gap-0.5 ${(r.streakDays || 0) > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-[#8B78A8] dark:text-purple-400/60'}`}>
                          <Flame className="w-3 h-3 shrink-0" />
                          <span>{r.streakDays || 0}日</span>
                        </div>
                        <div className="sm:hidden text-[10px] text-[#6D5B8A] dark:text-purple-300/70">
                          {formatDurationHms(r.weeklyStudySeconds)}
                        </div>
                      </div>

                      <div className="hidden sm:block sm:col-span-2 text-right font-mono tabular-nums truncate">
                        <div className="font-semibold text-[#241738] dark:text-purple-100">
                          {formatDurationHms(r.weeklyStudySeconds)}
                        </div>
                        {r.todayStudySeconds !== undefined && r.todayStudySeconds > 0 && (
                          <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">
                            本日 {formatDurationHms(r.todayStudySeconds)}
                          </div>
                        )}
                      </div>

                      <div className="col-span-3 sm:col-span-3 text-right font-mono tabular-nums">
                        <div className="text-emerald-700 dark:text-emerald-400 font-bold">
                          {r.masteredCount.toLocaleString()}語 ({wordPct}%)
                        </div>
                        <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/70">
                          {r.xp ? `${r.xp.toLocaleString()} XP` : r.quizBestScore ? `${r.quizBestScore.toLocaleString()}点` : '-'}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Player Detail Sheet Modal inside Leaderboard */}
        {selectedPlayer && (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#160F24]/55 backdrop-blur-xs animate-backdrop-fade"
            onClick={() => setSelectedPlayer(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[#FAF7FF] dark:bg-[#1B142B] border border-purple-300 dark:border-purple-700 shadow-2xl overflow-hidden animate-modal-enter"
            >
              <div className="px-5 py-4 border-b border-purple-200/80 dark:border-purple-900/50 bg-purple-50 dark:bg-[#23193A] flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#C9A45C] text-white font-mono font-black text-base flex items-center justify-center shadow-sm shrink-0">
                    {selectedPlayer.rankNum}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-base font-extrabold text-[#241738] dark:text-white truncate">
                        {selectedPlayer.entry.username}
                      </h3>
                      {username &&
                        selectedPlayer.entry.username.trim() === username.trim() && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-600 text-white font-bold shrink-0">
                            あなた
                          </span>
                        )}
                    </div>
                    <div className="text-xs font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1 truncate">
                      <Award className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {selectedPlayer.entry.rankTitle ||
                          `Lv.${selectedPlayer.entry.level || 1}`}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPlayer(null)}
                  className="p-1.5 rounded-xl text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer"
                  aria-label="詳細を閉じる"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {/* Mastery Progress Bar */}
                <div className="p-3.5 rounded-2xl bg-white dark:bg-[#140E22] border border-purple-200/80 dark:border-purple-800/50 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 text-[#4B386B] dark:text-purple-200">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                      <span>習得済み単語</span>
                    </span>
                    <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {selectedPlayer.entry.masteredCount.toLocaleString()} /{' '}
                      {totalVocab.toLocaleString()}語 (
                      {Math.min(
                        100,
                        Math.round((selectedPlayer.entry.masteredCount / totalVocab) * 100)
                      )}
                      %)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-purple-100 dark:bg-[#23193A] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((selectedPlayer.entry.masteredCount / totalVocab) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-white dark:bg-[#140E22] border border-purple-200/80 dark:border-purple-800/50 space-y-1">
                    <div className="text-[11px] font-bold text-[#6D5B8A] dark:text-purple-300/75 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-purple-500" />
                      <span>今週の学習時間</span>
                    </div>
                    <div className="text-base font-black font-mono text-[#241738] dark:text-white tabular-nums">
                      {formatDurationHms(selectedPlayer.entry.weeklyStudySeconds)}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-white dark:bg-[#140E22] border border-purple-200/80 dark:border-purple-800/50 space-y-1">
                    <div className="text-[11px] font-bold text-[#6D5B8A] dark:text-purple-300/75 flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-orange-500" />
                      <span>連続学習日数</span>
                    </div>
                    <div className="text-base font-black font-mono text-orange-600 dark:text-orange-400 tabular-nums">
                      {selectedPlayer.entry.streakDays || 0}日
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-white dark:bg-[#140E22] border border-purple-200/80 dark:border-purple-800/50 space-y-1">
                    <div className="text-[11px] font-bold text-[#6D5B8A] dark:text-purple-300/75 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                      <span>本日の学習</span>
                    </div>
                    <div className="text-base font-black font-mono text-[#241738] dark:text-white tabular-nums">
                      {formatDurationHms(selectedPlayer.entry.todayStudySeconds || 0)}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-white dark:bg-[#140E22] border border-purple-200/80 dark:border-purple-800/50 space-y-1">
                    <div className="text-[11px] font-bold text-[#6D5B8A] dark:text-purple-300/75 flex items-center gap-1">
                      <Gamepad2 className="w-3.5 h-3.5 text-violet-500" />
                      <span>クエスト最高点</span>
                    </div>
                    <div className="text-base font-black font-mono text-purple-700 dark:text-purple-300 tabular-nums">
                      {selectedPlayer.entry.quizBestScore
                        ? `${selectedPlayer.entry.quizBestScore.toLocaleString()}点`
                        : '未記録'}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-white dark:bg-[#140E22] border border-purple-200/80 dark:border-purple-800/50 space-y-1">
                    <div className="text-[11px] font-bold text-[#6D5B8A] dark:text-purple-300/75 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#C9A45C]" />
                      <span>累計XP</span>
                    </div>
                    <div className="text-base font-black font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                      {(selectedPlayer.entry.xp || 0).toLocaleString()} XP
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-[#6D5B8A] dark:text-purple-300/75 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>最終更新</span>
                  </span>
                  <span>{selectedPlayer.entry.updatedAt || '記録なし'}</span>
                </div>
              </div>

              <div className="px-5 py-3 border-t border-purple-200/70 dark:border-purple-900/50 bg-purple-50/60 dark:bg-[#23193A]/60 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedPlayer(null)}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
                >
                  ランキングに戻る
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
