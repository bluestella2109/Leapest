import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  History,
  Clock,
  BookOpen,
  Flame,
  Calendar,
  Trash2,
  Download,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Brain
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
  getTodayKey
} from '../utils/history';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenRanking?: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  onClose,
  onOpenRanking,
}) => {
  const [sessions, setSessions] = useState<LearningSessionRecord[]>([]);
  const [profile, setProfile] = useState<UserLearningProfile>(getUserProfile());
  const [filter, setFilter] = useState<'all' | 'today'>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [copiedSuccess, setCopiedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSessions(getStoredSessions());
      setProfile(getUserProfile());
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 flex items-center justify-center font-bold shadow-sm">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-editorial text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  学習履歴・統計レポート
                </h2>
                {profile.nickname && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-medium">
                    {profile.nickname}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                取り組み時間・練習単語数・クイズ最高記録・連続学習記録
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Top KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>累計時間</span>
                <Clock className="w-3.5 h-3.5" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-slate-900 dark:text-white">
                  {formatDurationShort(profile.totalStudySeconds)}
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                  {formatDurationHuman(profile.totalStudySeconds)}
                </div>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>今日</span>
                <Calendar className="w-3.5 h-3.5" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-slate-900 dark:text-white">
                  {formatDurationShort(profile.todayStudySeconds)}
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                  {formatDurationHuman(profile.todayStudySeconds)}
                </div>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>練習単語</span>
                <BookOpen className="w-3.5 h-3.5" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-slate-900 dark:text-white">
                  {profile.totalWordsLearned.toLocaleString()}
                  <span className="text-xs font-normal text-slate-500 ml-1">語</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">全2300語収録</div>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>連続日数</span>
                <Flame className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-amber-600 dark:text-amber-400">
                  {profile.streakDays}
                  <span className="text-xs font-normal text-slate-500 ml-1">日</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {profile.streakDays > 0 ? '継続中' : 'スタート'}
                </div>
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-300 font-semibold">
                <span>クイズ最高</span>
                <Brain className="w-3.5 h-3.5" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-bold font-mono text-amber-800 dark:text-amber-200">
                  {(profile.quizBestScore || 0).toLocaleString()}
                  <span className="text-xs font-normal ml-1">pt</span>
                </div>
                <div className="text-[10px] text-amber-700/80 dark:text-amber-400/80 mt-0.5">
                  ハイスコア記録
                </div>
              </div>
            </div>
          </div>

          {/* 7-day bar chart */}
          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                <span>直近7日間の学習時間（分）</span>
              </span>
              <span className="text-[11px] text-slate-500 font-mono">最大 {maxDailyMinutes}分基準</span>
            </div>

            <div className="grid grid-cols-7 gap-2 pt-3 items-end h-32 border-b border-slate-200 dark:border-slate-800 pb-2">
              {dailySummary.map(d => {
                const heightPct = Math.min(100, Math.max(6, (d.durationMinutes / maxDailyMinutes) * 100));
                return (
                  <div key={d.dateKey} className="flex flex-col items-center gap-1.5 h-full justify-end group">
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {d.durationMinutes > 0 ? `${Math.round(d.durationMinutes)}m` : '-'}
                    </span>
                    <div className="w-full max-w-[28px] bg-slate-200 dark:bg-slate-800 rounded-t-lg overflow-hidden flex items-end h-20">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full transition-all duration-500 rounded-t-lg ${
                          d.isToday
                            ? 'bg-amber-500 dark:bg-amber-400'
                            : d.durationMinutes > 0
                            ? 'bg-slate-600 dark:bg-slate-400'
                            : 'bg-slate-300/40 dark:bg-slate-800/40'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] truncate max-w-full font-mono ${
                        d.isToday ? 'text-amber-700 dark:text-amber-300 font-bold' : 'text-slate-500'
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
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  学習履歴ログ ({sessions.length}件)
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  <button
                    onClick={() => setFilter('all')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      filter === 'all'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    すべて
                  </button>
                  <button
                    onClick={() => setFilter('today')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      filter === 'today'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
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
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{copiedSuccess ? '出力完了 ✓' : 'CSV出力'}</span>
                    </button>
                    <button
                      onClick={() => setConfirmClearOpen(true)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[11px] text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center gap-1.5 transition cursor-pointer"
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
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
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
              <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/20">
                <Clock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-400">学習履歴がまだありません</p>
                <p className="text-xs text-slate-500 mt-1">
                  タイマーを開始して学習を始めると、学習時間と単語数が自動記録されます。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredSessions.map(sess => (
                  <div
                    key={sess.id}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between transition gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                        {sess.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <RotateCcw className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                            {formatDurationHuman(sess.durationSeconds)}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            • No. {sess.rangeStart} 〜 {sess.rangeEnd} ({sess.wordsCount}語)
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5 font-mono">
                          <span>{sess.dateFormatted}</span>
                          <span>•</span>
                          <span>{sess.displayMode === 'timer_only' ? 'タイマーのみ' : '単語+タイマー'}</span>
                          <span>•</span>
                          <span className={sess.completed ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                            {sess.completed ? '完走達成' : '途中終了'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteSession(sess.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-slate-800 transition cursor-pointer"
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
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {profile.nickname ? (
              <span>
                ニックネーム: <strong className="text-slate-900 dark:text-white font-medium">{profile.nickname}</strong>
              </span>
            ) : (
              <span>※ ニックネームを登録するとランキングに参加できます</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {onOpenRanking && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRanking();
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-white transition cursor-pointer"
              >
                🏆 ランキングを見る
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-amber-400 hover:opacity-90 text-white dark:text-slate-950 text-xs font-bold transition shadow cursor-pointer"
            >
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
