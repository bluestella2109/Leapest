import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Clock,
  BookOpen,
  Flame,
  Calendar,
  Trash2,
  Download,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Gamepad2,
  Award,
  Check,
  BarChart3,
} from 'lucide-react';
import { LearningSessionRecord, UserLearningProfile } from '../types';
import {
  getStoredSessions,
  getUserProfile,
  getLast7DaysSummary,
  deleteStoredSession,
  clearAllStoredSessions,
  formatDurationHuman,
  formatDurationShort,
  getTodayKey,
  getLearnerRankInfo,
} from '../utils/history';
import { getMasteredWords } from '../utils/wordbook';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenDashboard?: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  onClose,
  onOpenDashboard,
}) => {
  const [sessions, setSessions] = useState<LearningSessionRecord[]>([]);
  const [profile, setProfile] = useState<UserLearningProfile>(getUserProfile());
  const [masteredCount, setMasteredCount] = useState<number>(() => getMasteredWords().size);
  const [filter, setFilter] = useState<'all' | 'today'>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [copiedSuccess, setCopiedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSessions(getStoredSessions());
      setProfile(getUserProfile());
      setMasteredCount(getMasteredWords().size);
      setConfirmClearOpen(false);
      setCopiedSuccess(false);
    }
  }, [isOpen]);

  const dailySummary = useMemo(() => getLast7DaysSummary(sessions), [sessions]);

  const maxDailyMinutes = useMemo(() => {
    const maxVal = Math.max(...dailySummary.map(d => d.durationMinutes), 10);
    return Math.ceil(maxVal / 10) * 10;
  }, [dailySummary]);

  const todayKey = getTodayKey();
  const filteredSessions = useMemo(() => {
    if (filter === 'today') {
      return sessions.filter(s => s.dateKey === todayKey);
    }
    return sessions;
  }, [sessions, filter, todayKey]);

  const rankInfo = getLearnerRankInfo(profile.xp || 0);

  if (!isOpen) return null;

  const handleDeleteSession = (id: string) => {
    const updated = deleteStoredSession(id);
    setSessions(updated);
    setProfile(getUserProfile());
  };

  const handleClearAll = () => {
    clearAllStoredSessions();
    setSessions([]);
    setProfile(getUserProfile());
    setConfirmClearOpen(false);
  };

  const handleExportCsv = () => {
    if (sessions.length === 0) return;
    const header = 'ID,日時,学習時間(秒),単語数,開始No,終了No,表示モード,完走状況\n';
    const rows = sessions
      .map(
        s =>
          `"${s.id}","${s.dateFormatted}",${s.durationSeconds},${s.wordsCount},${s.rangeStart},${s.rangeEnd},"${s.displayMode}","${s.completed ? '完走' : '途中終了'}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `LEAP_学習履歴_${todayKey}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setCopiedSuccess(true);
    setTimeout(() => setCopiedSuccess(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-[#241738]/60 dark:bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-3xl bg-[#FAF7FF] dark:bg-[#161024] border border-purple-200 dark:border-purple-800/60 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-purple-200/80 dark:border-purple-900/50 bg-purple-50/70 dark:bg-[#23193A]/70 gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shadow-sm border border-purple-300/70 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-extrabold text-[#241738] dark:text-white tracking-tight truncate">
                Leapest 学習履歴
              </h2>
              <p className="hidden sm:block text-xs text-[#5D4B7A] dark:text-purple-200/70">
                取り組み時間・暗記済み語数・ゲーム最高記録・経験値レベル
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenDashboard && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDashboard();
                }}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">詳細グラフ統計を開く</span>
                <span className="sm:hidden">統計</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 sm:p-2 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#5D4B7A] dark:text-purple-300 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-5 sm:space-y-6">
          {/* Learner Rank Progression Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-50 to-violet-50 dark:from-[#251B3D] dark:to-[#2D1F4B] border border-purple-300/80 dark:border-purple-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-purple-500 to-violet-600 text-white shadow-sm">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300">
                  ADVENTURER CLASS · Lv.{rankInfo.level}
                </div>
                <div className="font-editorial text-lg font-bold text-[#241738] dark:text-white">
                  {rankInfo.title}
                </div>
              </div>
            </div>
            <div className="sm:w-64 space-y-1">
              <div className="flex justify-between text-[11px] font-mono text-[#5D4B7A] dark:text-purple-200/80">
                <span>{(profile.xp || 0).toLocaleString()} XP</span>
                <span>Next: {rankInfo.nextLevelXp.toLocaleString()} XP</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-purple-200/70 dark:bg-purple-950 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-400 via-violet-500 to-indigo-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(8, rankInfo.progressPct)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Top KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
            <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[#5D4B7A] dark:text-purple-200/75">
                <span>累計時間</span>
                <Clock className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-[#241738] dark:text-white">
                  {formatDurationShort(profile.totalStudySeconds)}
                </div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/65 font-mono mt-0.5">
                  {formatDurationHuman(profile.totalStudySeconds)}
                </div>
              </div>
            </div>

            <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[#5D4B7A] dark:text-purple-200/75">
                <span>今日</span>
                <Calendar className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-[#241738] dark:text-white">
                  {formatDurationShort(profile.todayStudySeconds)}
                </div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/65 font-mono mt-0.5">
                  {formatDurationHuman(profile.todayStudySeconds)}
                </div>
              </div>
            </div>

            <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[#5D4B7A] dark:text-purple-200/75">
                <span>暗記済み</span>
                <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400">
                  {masteredCount.toLocaleString()}
                  <span className="text-xs font-normal ml-1">語</span>
                </div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/65 mt-0.5">累計練習 {profile.totalWordsLearned}語</div>
              </div>
            </div>

            <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[#5D4B7A] dark:text-purple-200/75">
                <span>連続日数</span>
                <Flame className="w-3.5 h-3.5 text-purple-500" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-purple-600 dark:text-purple-400">
                  {profile.streakDays}
                  <span className="text-xs font-normal ml-1">日</span>
                </div>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/65 mt-0.5">
                  {profile.streakDays > 0 ? '継続中' : 'スタート'}
                </div>
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-purple-100/70 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-700/70 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-purple-800 dark:text-purple-300 font-semibold">
                <span>ゲーム最高</span>
                <Gamepad2 className="w-3.5 h-3.5" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-purple-800 dark:text-purple-200">
                  {(profile.quizBestScore || 0).toLocaleString()}
                  <span className="text-xs font-normal ml-1">pt</span>
                </div>
                <div className="text-[10px] text-purple-700/80 dark:text-purple-300/75 mt-0.5">
                  自己ベスト記録
                </div>
              </div>
            </div>
          </div>

          {/* 7-day bar chart */}
          <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>直近7日間の学習時間（分）</span>
              </span>
              <span className="text-[11px] text-[#5D4B7A] dark:text-purple-300/70 font-mono">最大 {maxDailyMinutes}分基準</span>
            </div>

            <div className="grid grid-cols-7 gap-2 pt-3 items-end h-32 border-b border-purple-200/80 dark:border-purple-900/50 pb-2">
              {dailySummary.map(d => {
                const heightPct = Math.min(100, Math.max(6, (d.durationMinutes / maxDailyMinutes) * 100));
                return (
                  <div key={d.dateKey} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[10px] font-mono text-[#5D4B7A] dark:text-purple-300/75">
                      {d.durationMinutes > 0 ? `${Math.round(d.durationMinutes)}m` : '-'}
                    </span>
                    <div className="w-full max-w-[28px] bg-purple-200/60 dark:bg-purple-950 rounded-t-lg overflow-hidden flex items-end h-20">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full transition-all duration-500 rounded-t-lg ${
                          d.isToday
                            ? 'bg-gradient-to-t from-violet-600 to-purple-400'
                            : d.durationMinutes > 0
                            ? 'bg-purple-500/75 dark:bg-purple-500/60'
                            : 'bg-purple-200/40 dark:bg-purple-900/30'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] truncate max-w-full font-mono ${
                        d.isToday ? 'text-purple-700 dark:text-purple-300 font-bold' : 'text-[#5D4B7A] dark:text-purple-300/65'
                      }`}
                    >
                      {d.dayLabel.split(' ')[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sessions List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#3D2B5A] dark:text-purple-200">
                  学習履歴ログ ({sessions.length}件)
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-purple-100/70 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/50 text-xs">
                  <button
                    onClick={() => setFilter('all')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      filter === 'all'
                        ? 'bg-white dark:bg-[#352659] text-[#241738] dark:text-white font-bold shadow-xs'
                        : 'text-[#5D4B7A] dark:text-purple-200/70'
                    }`}
                  >
                    すべて
                  </button>
                  <button
                    onClick={() => setFilter('today')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      filter === 'today'
                        ? 'bg-white dark:bg-[#352659] text-[#241738] dark:text-white font-bold shadow-xs'
                        : 'text-[#5D4B7A] dark:text-purple-200/70'
                    }`}
                  >
                    今日のみ
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {sessions.length > 0 && (
                  <>
                    <button
                      onClick={handleExportCsv}
                      className="px-2.5 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#23193A] hover:bg-purple-50 text-[11px] text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      {copiedSuccess ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Download className="w-3.5 h-3.5" />}
                      <span>{copiedSuccess ? '出力完了' : 'CSV出力'}</span>
                    </button>
                    <button
                      onClick={() => setConfirmClearOpen(true)}
                      className="px-2.5 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800/60 hover:border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[11px] text-[#5D4B7A] dark:text-purple-200/75 hover:text-rose-600 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>全履歴消去</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {confirmClearOpen && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>すべての学習履歴と累計学習時間をリセットしますか？この操作は取り消せません。</span>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    onClick={() => setConfirmClearOpen(false)}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#23193A] border border-purple-300 dark:border-purple-700 text-[#3D2B5A] dark:text-purple-200 font-medium cursor-pointer"
                  >
                    キャンセル
                  </button>
                  <button
                    onClick={handleClearAll}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                  >
                    完全に消去する
                  </button>
                </div>
              </div>
            )}

            {filteredSessions.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-purple-300 dark:border-purple-800 bg-purple-50/40 dark:bg-[#23193A]/40">
                <Clock className="w-8 h-8 text-purple-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-[#3D2B5A] dark:text-purple-200">学習履歴がまだありません</p>
                <p className="text-xs text-[#5D4B7A] dark:text-purple-300/70 mt-1">
                  タイマーやゲームを開始して学習を始めると、学習時間と単語数が自動記録されます。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredSessions.map(sess => (
                  <div
                    key={sess.id}
                    className="p-3.5 rounded-2xl bg-purple-50/60 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/50 flex items-center justify-between transition gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/60 flex items-center justify-center shrink-0">
                        {sess.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <RotateCcw className="w-4 h-4 text-purple-500" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-[#241738] dark:text-white font-mono">
                            {formatDurationHuman(sess.durationSeconds)}
                          </span>
                          <span className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75">
                            · No. {sess.rangeStart} 〜 {sess.rangeEnd} ({sess.wordsCount}語)
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#6D5B8A] dark:text-purple-300/65 mt-0.5 font-mono">
                          <span>{sess.dateFormatted}</span>
                          <span>·</span>
                          <span>{sess.displayMode === 'timer_only' ? 'タイマーのみ' : '単語+タイマー'}</span>
                          <span>·</span>
                          <span className={sess.completed ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                            {sess.completed ? '完走達成' : '途中終了'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteSession(sess.id)}
                      className="p-1.5 rounded-lg text-[#6D5B8A] hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                      title="この履歴を削除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 sm:py-4 border-t border-purple-200/80 dark:border-purple-900/50 bg-purple-50/70 dark:bg-[#23193A]/70">
          <div className="text-[11px] sm:text-xs text-[#5D4B7A] dark:text-purple-200/75 truncate">
            すべての記録は端末内に保存されます
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:opacity-95 text-white text-xs font-bold transition shadow cursor-pointer shrink-0"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
