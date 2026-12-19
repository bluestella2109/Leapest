import React, { useState, useMemo } from 'react';
import {
  X,
  UserCircle2,
  Crown,
  Clock,
  Flame,
  CheckCircle2,
  Target,
  Star,
  Calendar,
  AlertTriangle,
  PenLine,
  Check,
  BarChart3,
  Trophy,
  Play,
  Circle,
  Triangle,
  Download,
  Upload,
  QrCode,
  Lock,
} from 'lucide-react';
import { downloadBackupFile, restoreBackupFromJson } from '../utils/backup';
import { WordItem, ExamGoal } from '../types';
import {
  getUserProfile,
  getLearnerRankInfo,
  formatDurationHuman,
  formatDurationShort,
  getDaysUntilExam,
} from '../utils/history';
import {
  getMasteredWords,
  getVagueWords,
  getWordBookmarks,
  getWordMissCounts,
  getWordCorrectCounts,
  getTotalAnswerStats,
  getWeakWords,
} from '../utils/wordbook';
import {
  getStoredUsername,
  isUsernameLocked,
  isAdventurerPlaceholderName,
  calculateMyWeeklyStats,
  registerLockedUsername,
} from '../utils/rankingService';
import { stripWordMarkup } from '../utils/wordFormat';
import { RpgHeraldicCrest } from './RpgDecorations';

interface LearnerProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  words: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  examGoal: ExamGoal | null;
  onOpenExamCountdown: () => void;
  onOpenDashboard: () => void;
  onOpenTransfer?: () => void;
  onStartWeakTimer: () => void;
}

export const LearnerProfileModal: React.FC<LearnerProfileModalProps> = ({
  isOpen,
  onClose,
  words,
  idioms = [],
  syntaxItems = [],
  examGoal,
  onOpenExamCountdown,
  onOpenDashboard,
  onOpenTransfer,
  onStartWeakTimer,
}) => {
  const [username, setUsername] = useState(() => getStoredUsername());
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(username);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      const stored = getStoredUsername();
      setUsername(stored);
      setNameDraft(stored);
      setIsEditingName(false);
      setNameError(null);
    }
  }, [isOpen]);

  const profile = useMemo(() => getUserProfile(), [isOpen]);
  const rankInfo = getLearnerRankInfo(profile.xp || 0);
  const weeklyStats = useMemo(() => calculateMyWeeklyStats(words.length), [words.length, isOpen]);
  const mastered = useMemo(() => getMasteredWords(), [isOpen]);
  const vague = useMemo(() => getVagueWords(), [isOpen]);
  const bookmarks = useMemo(() => getWordBookmarks(), [isOpen]);
  const missCounts = useMemo(() => getWordMissCounts(), [isOpen]);
  const correctCounts = useMemo(() => getWordCorrectCounts(), [isOpen]);
  const answerStats = useMemo(() => getTotalAnswerStats(), [isOpen]);
  const idiomMastered = useMemo(() => getMasteredWords('idioms'), [isOpen]);
  const idiomVague = useMemo(() => getVagueWords('idioms'), [isOpen]);
  const idiomBookmarks = useMemo(() => getWordBookmarks('idioms'), [isOpen]);
  const syntaxMastered = useMemo(() => getMasteredWords('syntax'), [isOpen]);
  const syntaxVague = useMemo(() => getVagueWords('syntax'), [isOpen]);
  const syntaxBookmarks = useMemo(() => getWordBookmarks('syntax'), [isOpen]);

  const topWeakWords = useMemo(() => {
    return getWeakWords(words)
      .filter(w => Number(missCounts[w.id] || 0) > 0)
      .slice(0, 6);
  }, [words, missCounts]);

  if (!isOpen) return null;

  const totalCount = words.length || 2300;
  const masteredPct = Math.round((mastered.size / totalCount) * 100);
  const unmemorizedCount = Math.max(0, totalCount - mastered.size - vague.size);
  const xpToNext = Math.max(0, rankInfo.nextLevelXp - (profile.xp || 0));
  const examDays = examGoal ? getDaysUntilExam(examGoal.targetDate) : null;

  const handleSaveName = async () => {
    const clean = nameDraft.trim();
    if (!clean || clean.length < 2) {
      setNameError('2文字以上のユーザー名を入力してください');
      return;
    }
    if (isAdventurerPlaceholderName(clean)) {
      setNameError('「冒険者」などの仮名は使用できません');
      return;
    }
    if (isUsernameLocked()) {
      setNameError('登録済みのため変更できません');
      setIsEditingName(false);
      return;
    }
    setNameError(null);
    try {
      await registerLockedUsername(clean);
      setUsername(clean);
      setIsEditingName(false);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2000);
    } catch (err) {
      setNameError(err instanceof Error ? err.message : '登録に失敗しました');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#241738]/65 dark:bg-black/80 backdrop-blur-md animate-backdrop-fade"
      role="dialog"
      aria-modal="true"
      aria-label="マイ学習プロフィール"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] bg-[#FAF7FF] dark:bg-[#161024] border border-purple-200 dark:border-purple-800/60 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-modal-enter"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-purple-200/80 dark:border-purple-900/50 bg-purple-50/75 dark:bg-[#23193A]/75">
          <div className="flex items-center gap-2.5">
            <UserCircle2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#241738] dark:text-white">
              マイ学習プロフィール
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer"
            aria-label="閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Identity & Rank Card */}
          <section className="rounded-2xl border border-purple-200/90 dark:border-purple-800/60 bg-white/95 dark:bg-[#1E1533] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-center gap-3.5">
              <RpgHeraldicCrest level={rankInfo.level} />
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {!username && isEditingName ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={nameDraft}
                          onChange={e => {
                            setNameDraft(e.target.value);
                            if (nameError) setNameError(null);
                          }}
                          maxLength={20}
                          placeholder="固有ユーザー名"
                          className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-[#140E22] border border-purple-400 text-sm font-bold text-[#241738] dark:text-white outline-none w-36"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={handleSaveName}
                          className="p-1.5 rounded-lg bg-purple-600 text-white cursor-pointer"
                          title="登録"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {nameError && (
                        <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{nameError}</p>
                      )}
                    </div>
                  ) : (
                    <>
                      <span className="text-lg sm:text-xl font-extrabold text-[#241738] dark:text-white">
                        {username || '未登録'}
                      </span>
                      {username && isUsernameLocked() ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-100/80 dark:bg-purple-900/50 text-[10px] font-bold text-purple-700 dark:text-purple-200"
                          title="同一端末での重複ID防止のため固定されています"
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>重複防止ロック中</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setNameDraft(username);
                            setIsEditingName(true);
                          }}
                          className="p-1 rounded-lg text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer"
                          title="ユーザー名を登録"
                        >
                          <PenLine className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {savedBanner && (
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          登録しました
                        </span>
                      )}
                    </>
                  )}
                </div>
                <div className="text-xs sm:text-sm font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-[#B89042] dark:text-[#E4C988]" />
                  <span>{rankInfo.title}</span>
                </div>
                <div className="text-[11px] font-mono text-[#5D4B7A] dark:text-purple-200/75 tabular-nums">
                  ID: {profile.userId} · {(profile.xp || 0).toLocaleString()} XP
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-1.5 sm:pl-4 sm:border-l border-purple-100 dark:border-purple-900/50">
              <div className="flex items-center justify-between text-xs font-bold text-[#4B386B] dark:text-purple-200">
                <span>次のランクまで</span>
                <span className="font-mono tabular-nums">あと {xpToNext.toLocaleString()} XP</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-purple-100 dark:bg-[#120D1D] overflow-hidden">
                <div
                  className="h-full rounded-full bg-purple-600 dark:bg-purple-400 transition-all duration-500"
                  style={{ width: `${Math.max(4, rankInfo.progressPct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#5D4B7A] dark:text-purple-300/75">
                <span>クエスト最高点: <strong className="font-mono">{profile.quizBestScore || 0}点</strong></span>
                <span>ストリーク: <strong className="font-mono">{profile.streakDays}日</strong></span>
              </div>
            </div>
          </section>

          {/* Exam Goal Countdown Row */}
          <section className="rounded-2xl border border-purple-200/90 dark:border-purple-800/60 bg-purple-50 dark:bg-[#23193A] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-purple-600 text-white shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-purple-700 dark:text-purple-300">
                  目標試験カウントダウン
                </div>
                {examGoal ? (
                  <div className="text-sm sm:text-base font-extrabold text-[#241738] dark:text-white truncate">
                    {examGoal.title} ({examGoal.targetDate})
                  </div>
                ) : (
                  <div className="text-xs text-[#5D4B7A] dark:text-purple-200/75">
                    試験日を設定すると残り日数が表示されます
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {examDays !== null && (
                <div className="text-right font-mono tabular-nums">
                  <span className="text-xl sm:text-2xl font-black text-purple-700 dark:text-purple-300">
                    {examDays > 0 ? `あと ${examDays} 日` : examDays === 0 ? '本日!' : `${Math.abs(examDays)}日経過`}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={onOpenExamCountdown}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#161024] border border-purple-300 dark:border-purple-700 text-xs font-bold text-purple-700 dark:text-purple-200 hover:border-purple-500 cursor-pointer"
              >
                {examGoal ? '変更' : '試験日を設定'}
              </button>
            </div>
          </section>

          {/* Study Time & Quiz KPIs */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="rounded-2xl bg-white/95 dark:bg-[#1E1533] border border-purple-200/80 dark:border-purple-800/50 p-3.5 space-y-1">
              <div className="text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>累計学習時間</span>
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-[#241738] dark:text-white tabular-nums">
                {formatDurationHuman(profile.totalStudySeconds)}
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 dark:bg-[#1E1533] border border-purple-200/80 dark:border-purple-800/50 p-3.5 space-y-1">
              <div className="text-[11px] font-bold text-violet-700 dark:text-purple-300 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" />
                <span>今週の学習時間</span>
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-[#241738] dark:text-white tabular-nums">
                {formatDurationHuman(weeklyStats.weeklyStudySeconds)}
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 dark:bg-[#1E1533] border border-purple-200/80 dark:border-purple-800/50 p-3.5 space-y-1">
              <div className="text-[11px] font-bold text-[#8C6D32] dark:text-[#E4C988] flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" />
                <span>本日の学習</span>
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-[#241738] dark:text-white tabular-nums">
                {formatDurationHuman(weeklyStats.todayStudySeconds)}
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 dark:bg-[#1E1533] border border-purple-200/80 dark:border-purple-800/50 p-3.5 space-y-1">
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>テスト正答率</span>
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-[#241738] dark:text-white tabular-nums">
                {answerStats.accuracyPct !== null ? `${answerStats.accuracyPct}%` : '—'}
                <span className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#5D4B7A] dark:text-purple-300/75 ml-2">
                  <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                    <Circle className="w-3 h-3" />
                    <span>{answerStats.totalCorrect}</span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                    <X className="w-3 h-3" />
                    <span>{answerStats.totalMiss}</span>
                  </span>
                </span>
              </div>
            </div>
          </section>

          {/* Vocabulary Mastery Breakdown */}
          <section className="rounded-2xl border border-purple-200/90 dark:border-purple-800/60 bg-white/95 dark:bg-[#1E1533] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                語彙習得ステータス ({totalCount.toLocaleString()}語中)
              </h3>
              <span className="text-xs font-mono font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                習得率 {masteredPct}%
              </span>
            </div>

            <div className="w-full h-3 rounded-full bg-purple-100 dark:bg-[#120D1D] overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${(mastered.size / totalCount) * 100}%` }}
                title={`習得: ${mastered.size}語`}
              />
              <div
                className="h-full bg-amber-400 transition-all duration-500"
                style={{ width: `${(vague.size / totalCount) * 100}%` }}
                title={`微妙: ${vague.size}語`}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold tabular-nums">
              <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                <span className="inline-flex items-center gap-1"><Circle className="w-3 h-3" />習得</span>
                <span className="font-mono">{mastered.size}</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 flex items-center justify-between">
                <span className="inline-flex items-center gap-1"><Triangle className="w-3 h-3" />微妙</span>
                <span className="font-mono">{vague.size}</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-300 flex items-center justify-between">
                <span className="inline-flex items-center gap-1"><X className="w-3 h-3" />未暗記</span>
                <span className="font-mono">{unmemorizedCount}</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-200 flex items-center justify-between">
                <span className="inline-flex items-center gap-1"><Star className="w-3 h-3 fill-current" />スター</span>
                <span className="font-mono">{bookmarks.size}</span>
              </div>
            </div>

            {idioms.length > 0 && (
              <div className="pt-3 mt-1 border-t border-purple-100 dark:border-purple-900/50 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-[#241738] dark:text-white">
                    英熟語ステータス ({idioms.length}熟語中)
                  </span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                    習得率 {Math.round((idiomMastered.size / idioms.length) * 100)}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-purple-100 dark:bg-[#120D1D] overflow-hidden flex">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${(idiomMastered.size / idioms.length) * 100}%` }}
                  />
                  <div
                    className="h-full bg-amber-400 transition-all duration-500"
                    style={{ width: `${(idiomVague.size / idioms.length) * 100}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200/80 tabular-nums">
                  <span>習得 {idiomMastered.size}</span>
                  <span>微妙 {idiomVague.size}</span>
                  <span>スター {idiomBookmarks.size}</span>
                </div>
              </div>
            )}

            {syntaxItems.length > 0 && (
              <div className="pt-3 mt-1 border-t border-purple-100 dark:border-purple-900/50 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-[#241738] dark:text-white">
                    英語構文ステータス ({syntaxItems.length}構文中)
                  </span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                    習得率 {Math.round((syntaxMastered.size / syntaxItems.length) * 100)}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-purple-100 dark:bg-[#120D1D] overflow-hidden flex">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${(syntaxMastered.size / syntaxItems.length) * 100}%` }}
                  />
                  <div
                    className="h-full bg-amber-400 transition-all duration-500"
                    style={{ width: `${(syntaxVague.size / syntaxItems.length) * 100}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200/80 tabular-nums">
                  <span>習得 {syntaxMastered.size}</span>
                  <span>微妙 {syntaxVague.size}</span>
                  <span>スター {syntaxBookmarks.size}</span>
                </div>
              </div>
            )}
          </section>

          {/* Repeatedly Missed Words Spotlight */}
          <section className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-[#231420]/70 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                  要注意・よく間違える単語
                </h3>
                {answerStats.repeatedlyMissedCount > 0 && (
                  <span className="text-[11px] font-mono font-bold text-rose-700 dark:text-rose-300">
                    ({answerStats.repeatedlyMissedCount}語が複数回ミス)
                  </span>
                )}
              </div>

              {topWeakWords.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartWeakTimer();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>苦手をタイマー復習</span>
                </button>
              )}
            </div>

            {topWeakWords.length === 0 ? (
              <p className="text-xs text-[#5D4B7A] dark:text-purple-200/75">
                まだ複数回間違えた単語はありません。クイズ・模試・タイマーで学習すると自動で記録されます。
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {topWeakWords.map(w => {
                  const misses = Number(missCounts[w.id] || 0);
                  const corrects = Number(correctCounts[w.id] || 0);
                  return (
                    <div
                      key={w.id}
                      className="rounded-xl bg-white dark:bg-[#191124] border border-rose-200/80 dark:border-rose-800/50 px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-mono font-bold text-purple-700 dark:text-purple-400">
                            No.{w.id}
                          </span>
                          <span className="text-sm font-extrabold text-[#241738] dark:text-white truncate">
                            {stripWordMarkup(w.word)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 truncate">
                          {stripWordMarkup(w.meaning)}
                        </div>
                      </div>
                      <div className="shrink-0 flex items-center gap-2 font-mono text-[11px] font-extrabold tabular-nums">
                        <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                          <Circle className="w-3 h-3" />
                          <span>{corrects}</span>
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                          <X className="w-3 h-3" />
                          <span>{misses}</span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Backup & Restore across devices */}
          <section className="rounded-2xl border border-purple-200/90 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                  学習データのバックアップ・引き継ぎ
                </h3>
                <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 mt-0.5">
                  暗記状況・メモ・マイリスト・XPをQRコードやファイルでPC・iPad・スマホ間に引き継げます。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenTransfer && (
                  <button
                    type="button"
                    onClick={onOpenTransfer}
                    className="px-3.5 py-2 rounded-xl bg-[#2D1F4B] hover:bg-[#3A2860] dark:bg-purple-500 dark:hover:bg-purple-400 text-white dark:text-[#160F24] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>QR・コードで引き継ぐ</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    downloadBackupFile();
                    setBackupMessage({ ok: true, text: 'バックアップファイルを保存しました。' });
                    setTimeout(() => setBackupMessage(null), 3500);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>保存する</span>
                </button>
                <label className="px-3.5 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-[#251B3D] hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-800 dark:text-purple-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>復元する</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async e => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const text = await file.text();
                      const res = restoreBackupFromJson(text);
                      if (res.ok) {
                        setBackupMessage({
                          ok: true,
                          text: `${res.count}項目の学習データを復元しました。ページを再読み込みします...`,
                        });
                        setTimeout(() => window.location.reload(), 900);
                      } else {
                        setBackupMessage({ ok: false, text: res.error || '復元に失敗しました。' });
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            {backupMessage && (
              <div
                className={`text-xs font-bold px-3 py-2 rounded-xl border ${
                  backupMessage.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                }`}
              >
                {backupMessage.text}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-6 py-3 border-t border-purple-200/80 dark:border-purple-900/50 bg-purple-50/70 dark:bg-[#23193A]/70">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenDashboard();
            }}
            className="px-4 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1E1533] text-xs font-bold text-purple-700 dark:text-purple-200 flex items-center gap-1.5 cursor-pointer"
          >
            <BarChart3 className="w-4 h-4" />
            <span>詳細統計グラフを見る</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer transition"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
