import React, { useState, useMemo, useEffect } from 'react';
import {
  Play,
  BookOpen,
  Gamepad2,
  Trophy,
  BarChart3,
  Clock,
  Bell,
  Sun,
  Moon,
  Menu,
  ChevronRight,
  ChevronDown,
  ClipboardCheck,
  Puzzle,
  ArrowLeftRight,
  Table2,
  Users,
  Search,
  Zap,
  BookOpenCheck,
  Layers,
  NotebookPen,
  BookMarked,
  Volume2,
  Pin,
  Flame,
  CalendarDays,
  RefreshCw,
  FileText,
  UserCircle2,
  Crown,
  Diamond,
  Check,
  Headphones,
  Megaphone,
  Library,
  Sparkles,
  Target,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode, ExamGoal } from '../types';
import {
  getUserProfile,
  getLearnerRankInfo,
  getDaysUntilExam,
  getLiveStreakInfo,
  getTodayStudySeconds,
  getCurrentWeekStudySeconds,
  getStoredSessions,
  getDashboardProgressionSeries,
} from '../utils/history';
import { getSystemNotice } from '../utils/admin';
import { getStoredUsername } from '../utils/rankingService';
import { getMasteredWords, getWeakWords } from '../utils/wordbook';
import {
  DAILY_MISSION_UPDATED_EVENT,
  getDailyMissionList,
  loadDailyMissions,
} from '../utils/dailyMissions';
import { speakWord } from '../utils/audio';
import { PublishedWordTip, WORD_TIP_CATEGORY_LABELS } from '../utils/wordTipsService';
import { HamburgerMenuDrawer } from './HamburgerMenuDrawer';
import { HomeCalendarWidget } from './HomeCalendarWidget';
import studyDeskThumb from '../assets/images/leapest_study_desk_thumb_1798199899578.jpg';

interface HomeScreenProps {
  settings: TimerSettings;
  words: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onStart: () => void;
  onOpenQuiz: () => void;
  onOpenExam: () => void;
  onOpenProfile: () => void;
  onOpenLeaderboard: () => void;
  onOpenDashboard: () => void;
  onOpenSettings: (tab?: 'appearance' | 'display' | 'time' | 'range' | 'audio') => void;
  onOpenHistory: () => void;
  onOpenWordbook: () => void;
  onOpenIdioms?: () => void;
  idiomsCount?: number;
  onOpenSyntax?: () => void;
  syntaxCount?: number;
  onOpenEtymology?: () => void;
  onOpenConfusable?: () => void;
  onOpenIrregularVerbs?: () => void;
  onOpenPronouns?: () => void;
  onOpenGrammar?: () => void;
  grammarCount?: number;
  onOpenTextbook?: () => void;
  onOpenNotebook?: () => void;
  onOpenAdmin: () => void;
  onOpenGuide?: () => void;
  onOpenMenu?: () => void;
  onOpenQuickSearch?: () => void;
  onOpenSpeedReview?: () => void;
  onOpenTransfer?: () => void;
  publishedTips?: PublishedWordTip[];
  onOpenWordTips?: () => void;
  examGoal: ExamGoal | null;
  onOpenExamCountdown: () => void;
  onOpenCalendar?: () => void;
  onQuickIntervalChange: (sec: number) => void;
  onQuickRangeChange: (start: number, end: number) => void;
  onDisplayModeChange: (mode: ScreenDisplayMode) => void;
  onToggleOnlyUnmemorized: () => void;
  onMasteryChanged: () => void;
  masteryVersion?: number;
  isSyncingSheet?: boolean;
  lastSyncedTime?: number | null;
  onSyncSheet?: () => void;
}

const WEEKLY_GOAL_SECONDS = 5 * 3600; // 5 hours gentle weekly study guide
const TODAY_RING_GUIDE_SECONDS = 30 * 60; // 30 minutes daily bar guide

function formatStudyTimeJp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours}時間${mins}分`;
  return `${mins}`;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  words,
  theme,
  onToggleTheme,
  onStart,
  onOpenQuiz,
  onOpenExam,
  onOpenProfile,
  onOpenLeaderboard,
  onOpenDashboard,
  onOpenSettings,
  onOpenHistory,
  onOpenWordbook,
  onOpenIdioms,
  idiomsCount = 404,
  onOpenSyntax,
  syntaxCount = 209,
  onOpenEtymology,
  onOpenConfusable,
  onOpenIrregularVerbs,
  onOpenPronouns,
  onOpenGrammar,
  grammarCount = 572,
  onOpenTextbook,
  onOpenNotebook,
  onOpenAdmin,
  onOpenGuide,
  onOpenMenu,
  onOpenQuickSearch,
  onOpenSpeedReview,
  onOpenTransfer,
  publishedTips = [],
  onOpenWordTips,
  examGoal,
  onOpenExamCountdown,
  onOpenCalendar,
  masteryVersion = 0,
  isSyncingSheet = false,
  onSyncSheet,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMoreLibraryOpen, setIsMoreLibraryOpen] = useState(false);
  const [missionTick, setMissionTick] = useState(0);
  const [masteredIds, setMasteredIds] = useState<Set<number>>(() => getMasteredWords());
  const [idiomMasteredCount, setIdiomMasteredCount] = useState<number>(
    () => getMasteredWords('idioms').size
  );
  const [syntaxMasteredCount, setSyntaxMasteredCount] = useState<number>(
    () => getMasteredWords('syntax').size
  );

  useEffect(() => {
    setMasteredIds(getMasteredWords());
    setIdiomMasteredCount(getMasteredWords('idioms').size);
    setSyntaxMasteredCount(getMasteredWords('syntax').size);
  }, [words, masteryVersion]);

  useEffect(() => {
    const onMissionUpdate = () => setMissionTick(t => t + 1);
    window.addEventListener(DAILY_MISSION_UPDATED_EVENT, onMissionUpdate);
    return () => window.removeEventListener(DAILY_MISSION_UPDATED_EVENT, onMissionUpdate);
  }, []);

  const weakWordsCount = useMemo(() => getWeakWords(words).length, [words, masteryVersion]);
  const profile = useMemo(
    () => getUserProfile(),
    [words, masteredIds.size, masteryVersion, missionTick]
  );
  const streakInfo = useMemo(
    () => getLiveStreakInfo(),
    [words, masteredIds.size, masteryVersion]
  );
  const todayStudySeconds = useMemo(
    () => getTodayStudySeconds(),
    [masteryVersion, words.length]
  );
  const weekStudySeconds = useMemo(
    () => getCurrentWeekStudySeconds(),
    [masteryVersion, words.length]
  );
  const weeklySeries = useMemo(() => {
    const sessions = getStoredSessions();
    return getDashboardProgressionSeries(sessions, 7, masteredIds.size);
  }, [masteredIds.size, masteryVersion]);

  const dailyMissions = useMemo(
    () => getDailyMissionList(loadDailyMissions()),
    [missionTick, masteryVersion]
  );

  const rankInfo = getLearnerRankInfo(profile.xp || 0);
  const noticeText = getSystemNotice();
  const examDaysLeft = examGoal ? getDaysUntilExam(examGoal.targetDate) : null;

  const masteryPct = words.length > 0 ? Math.round((masteredIds.size / words.length) * 100) : 0;
  const idiomPct = idiomsCount > 0 ? Math.round((idiomMasteredCount / idiomsCount) * 100) : 0;
  const syntaxPct = syntaxCount > 0 ? Math.round((syntaxMasteredCount / syntaxCount) * 100) : 0;
  const unmemorizedCount = Math.max(0, words.length - masteredIds.size);
  const dailyExamWords =
    examGoal && examDaysLeft !== null && examDaysLeft >= 0 && unmemorizedCount > 0
      ? Math.ceil(unmemorizedCount / Math.max(1, examDaysLeft))
      : null;

  const todayMinsPct = Math.min(
    100,
    Math.round((todayStudySeconds / TODAY_RING_GUIDE_SECONDS) * 100)
  );
  const weekGoalPct = Math.min(
    100,
    Math.round((weekStudySeconds / WEEKLY_GOAL_SECONDS) * 100)
  );
  const isStreakBest =
    streakInfo.currentStreak > 0 && streakInfo.currentStreak >= streakInfo.longestStreak;

  const displayName = getStoredUsername().trim() || '学習者';
  const latestTip = publishedTips[0] || null;
  const isDark = theme === 'dark';

  // Ring math
  const weekRingR = 46;
  const weekRingC = 2 * Math.PI * weekRingR;
  const weekRingOffset = weekRingC * (1 - weekGoalPct / 100);

  const masteryRingR = 40;
  const masteryRingC = 2 * Math.PI * masteryRingR;
  const masteryRingOffset = masteryRingC * (1 - masteryPct / 100);

  // 7-day line chart points
  const chartW = 200;
  const chartH = 92;
  const chartPadX = 12;
  const chartPadY = 12;
  const maxMins = Math.max(15, ...weeklySeries.map(d => d.durationMinutes));
  const chartPoints = weeklySeries.map((d, i) => {
    const x =
      weeklySeries.length > 1
        ? chartPadX + (i / (weeklySeries.length - 1)) * (chartW - chartPadX * 2)
        : chartW / 2;
    const y =
      chartH -
      chartPadY -
      (d.durationMinutes / maxMins) * (chartH - chartPadY * 2);
    return { x, y, ...d };
  });
  const linePath = chartPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(
          chartH - chartPadY
        ).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(chartH - chartPadY).toFixed(1)} Z`
      : '';

  const openMenu = () => {
    if (onOpenMenu) onOpenMenu();
    else setIsMenuOpen(true);
  };

  // Today's real recommendation (zero AI copy!)
  const recommendation = useMemo(() => {
    if (examGoal && examDaysLeft !== null && examDaysLeft >= 0) {
      return {
        tag: examDaysLeft === 0 ? 'テスト当日' : `目標まであと${examDaysLeft}日`,
        title: examGoal.title,
        desc:
          dailyExamWords !== null
            ? `目標達成に向けて、1日あたり約 ${dailyExamWords.toLocaleString()} 語ペースで進めましょう。`
            : '目標の試験に向けて、今日の復習セットをこなしましょう。',
        ctaLabel: '今すぐ始める',
        onClick: onStart,
      };
    }
    if (weakWordsCount > 0) {
      return {
        tag: `要復習 ${weakWordsCount.toLocaleString()}語`,
        title: '苦手な単語を克服しよう！',
        desc: '間違えた単語やあやふやな単語を中心に、テンポよく確認しましょう。',
        ctaLabel: '今すぐ始める',
        onClick: onOpenSpeedReview || onOpenQuiz,
      };
    }
    return {
      tag: 'タイマー学習',
      title: '今日も集中して暗記を進めよう！',
      desc: '一定テンポで英単語を反復して、確かな記憶に定着させましょう。',
      ctaLabel: 'トレーニング開始',
      onClick: onStart,
    };
  }, [examGoal, examDaysLeft, dailyExamWords, weakWordsCount, onStart, onOpenSpeedReview, onOpenQuiz]);

  const weekHoursDisplay = Math.floor(weekStudySeconds / 3600);
  const weekMinsDisplay = Math.floor((weekStudySeconds % 3600) / 60);
  const todayHours = Math.floor(todayStudySeconds / 3600);
  const todayMins = Math.floor((todayStudySeconds % 3600) / 60);

  return (
    <div className="w-full text-[#1E1638] dark:text-[#F5F3FF]">
      {/* Top Utility Header */}
        <header className="relative z-20 px-4 sm:px-6 lg:px-8 pt-3.5 sm:pt-5 pb-2">
          <div className="max-w-[1220px] mx-auto flex items-center justify-between gap-3">
            {/* Mobile Brand Lockup */}
            <div className="flex items-center gap-2 lg:hidden min-w-0">
              <button
                type="button"
                onClick={openMenu}
                aria-label="メニューを開く"
                className="w-10 h-10 rounded-xl bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/70 dark:border-purple-400/20 flex items-center justify-center text-[#3A2D5C] dark:text-purple-100 shrink-0 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src="/assets/aistudio/IMG_0088_76d3f81d.png"
                  alt="LEAPEST"
                  className="w-7 h-7 rounded-lg object-cover ring-1 ring-purple-200/70 dark:ring-purple-400/25 shrink-0"
                />
                <span className="text-base font-extrabold tracking-[0.06em] text-[#261B45] dark:text-white truncate">
                  LEAPEST
                </span>
              </div>
            </div>

            {/* Desktop Spacer (keeps utility cluster right-aligned like blueprint) */}
            <div className="hidden lg:block" />

            {/* Right Utility Cluster */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {onOpenQuickSearch && (
                <button
                  type="button"
                  onClick={onOpenQuickSearch}
                  aria-label="単語を検索"
                  className="h-10 px-3 sm:w-56 rounded-full bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/75 dark:border-purple-400/20 text-[#6F628B] dark:text-[#BFB5DB] hover:border-purple-400/60 transition flex items-center gap-2 text-xs font-semibold cursor-pointer shadow-xs"
                >
                  <Search className="w-4 h-4 shrink-0 text-purple-600/80 dark:text-purple-300" />
                  <span className="hidden sm:inline truncate">検索... (Ctrl + K)</span>
                </button>
              )}

              {onSyncSheet && (
                <button
                  type="button"
                  onClick={onSyncSheet}
                  disabled={isSyncingSheet}
                  aria-label="単語データを同期"
                  title={isSyncingSheet ? '同期中...' : '単語データを再同期'}
                  className="hidden sm:flex w-10 h-10 rounded-full bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/75 dark:border-purple-400/20 text-[#594E78] dark:text-[#D5CCE8] hover:border-purple-400/60 items-center justify-center transition cursor-pointer disabled:opacity-50 shadow-xs"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'ライトモードに切替' : 'ダークモードに切替'}
                className="w-10 h-10 rounded-full bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/75 dark:border-purple-400/20 text-[#594E78] dark:text-amber-300 hover:border-purple-400/60 flex items-center justify-center transition cursor-pointer shadow-xs"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {onOpenWordTips && (
                <button
                  type="button"
                  onClick={onOpenWordTips}
                  aria-label="配信メモ・お知らせを開く"
                  className="hidden sm:flex relative w-10 h-10 rounded-full bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/75 dark:border-purple-400/20 text-[#594E78] dark:text-[#D5CCE8] hover:border-purple-400/60 items-center justify-center transition cursor-pointer shadow-xs"
                >
                  <Bell className="w-4 h-4" />
                  {publishedTips.length > 0 && (
                    <span className="absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-rose-500" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onOpenProfile}
                aria-label="プロフィールを開く"
                className="w-10 h-10 rounded-full bg-purple-100/95 dark:bg-purple-500/30 border border-purple-300/75 dark:border-purple-300/35 text-purple-700 dark:text-white flex items-center justify-center hover:scale-105 transition cursor-pointer shadow-xs"
              >
                <UserCircle2 className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Bento Canvas */}
        <main className="relative z-10 px-4 sm:px-6 lg:px-8 pt-2 sm:pt-3 pb-8 md:pb-10">
          <div className="max-w-[1220px] mx-auto space-y-5 sm:space-y-6">
            {/* Hero Welcome & 3 Real KPI Summary Cards */}
            <section className="space-y-4 sm:space-y-5">
              <div className="pt-1 sm:pt-2">
                <h1 className="text-2xl sm:text-[32px] font-extrabold tracking-tight text-[#241748] dark:text-white leading-tight">
                  ようこそ、{displayName} さん
                </h1>
                <p className="text-xs sm:text-sm font-medium text-[#5A4E7A] dark:text-[#C5BBE0] mt-1">
                  今日も一歩、未来に近づきましょう。
                  <span className="ml-2 text-[11px] font-bold text-purple-600/90 dark:text-purple-300 tabular-nums">
                    Lv.{rankInfo.level} · {rankInfo.title}
                  </span>
                </p>
                <div className="w-9 h-[3px] rounded-full bg-purple-600 dark:bg-purple-400 mt-2.5" />
              </div>

              {/* 3 KPI Summary Cards (100% Real Data) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:max-w-[780px] gap-3 sm:gap-4">
                {/* Today's Study Time */}
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="leapest-card rounded-[22px] p-4 text-left hover:border-purple-400/50 dark:hover:border-purple-400/35 transition cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-purple-100 dark:bg-purple-500/20 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold text-[#6B5E8B] dark:text-[#B4A9D4]">
                        今日の学習時間
                      </div>
                      <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
                        {todayHours > 0 ? (
                          <span className="text-[22px] font-extrabold text-[#1E1638] dark:text-white leading-none">
                            {formatStudyTimeJp(todayStudySeconds)}
                          </span>
                        ) : (
                          <>
                            <span className="text-[26px] font-extrabold text-[#1E1638] dark:text-white leading-none">
                              {todayMins}
                            </span>
                            <span className="text-xs font-bold text-[#5A4E7A] dark:text-[#C5BBE0]">
                              分
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 h-1.5 rounded-full bg-purple-100 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-purple-500 to-violet-500 transition-all duration-500"
                      style={{ width: `${todayMinsPct}%` }}
                    />
                  </div>
                </button>

                {/* Mastered Words Count */}
                <button
                  type="button"
                  onClick={onOpenWordbook}
                  className="leapest-card rounded-[22px] p-4 text-left hover:border-purple-400/50 dark:hover:border-purple-400/35 transition cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-purple-100 dark:bg-purple-500/20 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold text-[#6B5E8B] dark:text-[#B4A9D4]">
                        暗記済み単語数
                      </div>
                      <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
                        <span className="text-[26px] font-extrabold text-[#1E1638] dark:text-white leading-none">
                          {masteredIds.size.toLocaleString()}
                        </span>
                        <span className="text-xs font-bold text-[#5A4E7A] dark:text-[#C5BBE0]">
                          語
                        </span>
                        <span className="ml-auto text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          {masteryPct}%
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 h-1.5 rounded-full bg-purple-100 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-purple-500 to-violet-500 transition-all duration-500"
                      style={{ width: `${masteryPct}%` }}
                    />
                  </div>
                </button>

                {/* Streak Days */}
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="leapest-card rounded-[22px] p-4 text-left hover:border-purple-400/50 dark:hover:border-purple-400/35 transition cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Flame className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold text-[#6B5E8B] dark:text-[#B4A9D4]">
                        連続学習日数
                      </div>
                      <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
                        <span className="text-[26px] font-extrabold text-[#1E1638] dark:text-white leading-none">
                          {streakInfo.currentStreak}
                        </span>
                        <span className="text-xs font-bold text-[#5A4E7A] dark:text-[#C5BBE0]">
                          日
                        </span>
                        {isStreakBest && (
                          <Crown className="w-4 h-4 text-amber-500 fill-amber-400 ml-1 self-center" />
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 text-[11px] font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                    {isStreakBest
                      ? '自己ベスト更新中！'
                      : `最長記録 ${streakInfo.longestStreak}日 · 累計 ${streakInfo.totalActiveDays}日`}
                  </div>
                </button>
              </div>
            </section>

            {/* Bento Row 1: Today's Recommendation (5) + Learning Calendar (4) + Weekly Goal Ring (3) */}
            <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
              {/* Today's Recommendation */}
              <div className="md:col-span-2 xl:col-span-5 leapest-card rounded-[26px] p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </span>
                    <h2 className="text-sm sm:text-[15px] font-extrabold text-[#1E1638] dark:text-white">
                      今日のおすすめ
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={recommendation.onClick}
                    aria-label="おすすめを始める"
                    className="w-7 h-7 rounded-full border border-purple-200/80 dark:border-purple-400/20 text-[#6B5E8B] dark:text-purple-200 hover:bg-purple-100/70 dark:hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center flex-1">
                  <div className="w-full sm:w-[44%] h-40 sm:h-44 rounded-2xl overflow-hidden shrink-0 bg-purple-100/60 dark:bg-[#2A214A]">
                    <img
                      src={studyDeskThumb}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 flex flex-col justify-between gap-3 min-w-0">
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-purple-600 dark:text-purple-300 tracking-wide">
                        {recommendation.tag}
                      </div>
                      <h3 className="text-lg font-extrabold text-[#1E1638] dark:text-white leading-snug">
                        {recommendation.title}
                      </h3>
                      <p className="text-xs font-medium text-[#645785] dark:text-[#BFB5DB] leading-relaxed">
                        {recommendation.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={recommendation.onClick}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white text-xs sm:text-sm font-extrabold shadow-[0_8px_20px_-6px_rgba(124,58,237,0.55)] transition cursor-pointer active:scale-[0.98]"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{recommendation.ctaLabel}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Learning Calendar Month Widget */}
              <div className="xl:col-span-4">
                <HomeCalendarWidget
                  examGoal={examGoal}
                  totalWords={words.length}
                  masteredCount={masteredIds.size}
                  weakCount={weakWordsCount}
                  onOpenCalendar={onOpenCalendar || onOpenExamCountdown}
                />
              </div>

              {/* Weekly Goal Donut Ring Card (100% real weekly seconds) */}
              <div className="xl:col-span-3 leapest-card rounded-[26px] p-4 sm:p-5 flex flex-col justify-between items-center text-center">
                <div className="w-full flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Target className="w-4 h-4" />
                  </span>
                  <h2 className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                    今週の目標
                  </h2>
                </div>

                <div className="relative w-32 h-32 my-2 flex items-center justify-center">
                  <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
                    <defs>
                      <linearGradient id="leapestWeekGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#A78BFA" />
                        <stop offset="100%" stopColor="#6D28D9" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="56"
                      cy="56"
                      r={weekRingR}
                      fill="none"
                      strokeWidth="10"
                      className="stroke-purple-100 dark:stroke-white/10"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r={weekRingR}
                      fill="none"
                      strokeWidth="10"
                      strokeLinecap="round"
                      stroke="url(#leapestWeekGrad)"
                      strokeDasharray={weekRingC}
                      strokeDashoffset={weekRingOffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[28px] font-extrabold text-[#1E1638] dark:text-white leading-none tabular-nums">
                      {weekGoalPct}%
                    </span>
                    <span className="text-[10px] font-bold text-[#6F628B] dark:text-[#B4A9D4] mt-1 tabular-nums">
                      {weekGoalPct >= 100 ? '目標達成！' : `週間目標 5時間`}
                    </span>
                  </div>
                </div>

                <div className="w-full space-y-2">
                  <div className="text-xs font-bold text-[#4B3F6B] dark:text-[#D5CCE8] tabular-nums">
                    現在：{weekHoursDisplay}時間{weekMinsDisplay}分 / 5時間
                  </div>
                  <div className="h-2 rounded-full bg-purple-100 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-purple-400 to-purple-600 transition-all duration-500"
                      style={{ width: `${weekGoalPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Bento Row 2: Learning Analytics (5) + Quick Access (3) + Daily Quests (4) */}
            <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
              {/* Learning Analytics (Mastery Donut + Real 7-day Trend) */}
              <div className="md:col-span-2 xl:col-span-5 leapest-card rounded-[26px] p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                      <BarChart3 className="w-4 h-4" />
                    </span>
                    <h2 className="text-sm sm:text-[15px] font-extrabold text-[#1E1638] dark:text-white">
                      学習状況の分析
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenDashboard}
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-purple-600 dark:text-purple-300 hover:translate-x-0.5 transition cursor-pointer whitespace-nowrap"
                  >
                    詳細を見る
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  {/* Donut Breakdown */}
                  <div className="flex items-center gap-3.5">
                    <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
                        <circle
                          cx="48"
                          cy="48"
                          r={masteryRingR}
                          fill="none"
                          strokeWidth="10"
                          className="stroke-purple-100 dark:stroke-white/10"
                        />
                        <circle
                          cx="48"
                          cy="48"
                          r={masteryRingR}
                          fill="none"
                          strokeWidth="10"
                          strokeLinecap="round"
                          className="stroke-purple-600 dark:stroke-purple-400 transition-all duration-700"
                          strokeDasharray={masteryRingC}
                          strokeDashoffset={masteryRingOffset}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-lg font-extrabold text-[#1E1638] dark:text-white tabular-nums leading-none">
                          {masteryPct}%
                        </span>
                        <span className="text-[9px] font-semibold text-[#7A6D97] dark:text-[#A99DC9] mt-0.5">
                          単語
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 flex-1 min-w-0 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#4B3F6B] dark:text-[#D5CCE8]">
                          <span className="w-2 h-2 rounded-full bg-purple-500" />
                          単語
                        </span>
                        <span className="font-extrabold text-[#1E1638] dark:text-white tabular-nums">
                          {masteryPct}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#4B3F6B] dark:text-[#D5CCE8]">
                          <span className="w-2 h-2 rounded-full bg-sky-500" />
                          熟語
                        </span>
                        <span className="font-extrabold text-[#1E1638] dark:text-white tabular-nums">
                          {idiomPct}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#4B3F6B] dark:text-[#D5CCE8]">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          構文
                        </span>
                        <span className="font-extrabold text-[#1E1638] dark:text-white tabular-nums">
                          {syntaxPct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Real 7-Day Study Activity Line Chart */}
                  <div className="rounded-2xl bg-purple-50/70 dark:bg-[#251E44]/75 border border-purple-200/45 dark:border-purple-400/10 p-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold text-[#4B3F6B] dark:text-[#D5CCE8]">
                        過去7日間の学習(分)
                      </span>
                      <span className="text-[10px] font-bold text-purple-600 dark:text-purple-300 tabular-nums">
                        最大 {Math.round(maxMins)}分
                      </span>
                    </div>
                    <svg
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      className="w-full h-[86px] overflow-visible"
                      aria-label="過去7日間の学習時間グラフ"
                    >
                      <defs>
                        <linearGradient id="leapestLineArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      <line
                        x1={chartPadX}
                        y1={chartH - chartPadY}
                        x2={chartW - chartPadX}
                        y2={chartH - chartPadY}
                        className="stroke-purple-200/80 dark:stroke-white/10"
                        strokeWidth="1"
                      />
                      <line
                        x1={chartPadX}
                        y1={chartH / 2}
                        x2={chartW - chartPadX}
                        y2={chartH / 2}
                        strokeDasharray="3 3"
                        className="stroke-purple-200/70 dark:stroke-white/10"
                        strokeWidth="1"
                      />
                      {areaPath && <path d={areaPath} fill="url(#leapestLineArea)" />}
                      {linePath && (
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#7C3AED"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {chartPoints.map(p => (
                        <circle
                          key={p.dateKey}
                          cx={p.x}
                          cy={p.y}
                          r={p.isToday ? 4 : 3}
                          className={
                            p.isToday
                              ? 'fill-purple-600 stroke-white dark:stroke-[#251E44]'
                              : 'fill-white dark:fill-[#251E44] stroke-purple-600 dark:stroke-purple-400'
                          }
                          strokeWidth="2"
                        />
                      ))}
                    </svg>
                    <div className="flex items-center justify-between text-[9px] font-semibold text-[#7A6D97] dark:text-[#9E93BF] px-1 tabular-nums">
                      {weeklySeries.map(d => (
                        <span
                          key={d.dateKey}
                          className={d.isToday ? 'text-purple-600 dark:text-purple-300 font-extrabold' : ''}
                        >
                          {d.dayOfWeek}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Access 2x2 Grid */}
              <div className="xl:col-span-3 leapest-card rounded-[26px] p-4 sm:p-5 flex flex-col justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" />
                  </span>
                  <h2 className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                    クイックアクセス
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-2.5 flex-1">
                  <button
                    type="button"
                    onClick={onOpenWordbook}
                    className="rounded-2xl bg-purple-50/80 dark:bg-[#2A224B]/80 hover:bg-purple-100/90 dark:hover:bg-[#34295C] border border-purple-200/50 dark:border-purple-400/15 p-3 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer group"
                  >
                    <BookOpen className="w-5 h-5 text-purple-600 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-bold text-[#2A1F49] dark:text-white">単語帳</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenQuiz}
                    className="rounded-2xl bg-purple-50/80 dark:bg-[#2A224B]/80 hover:bg-purple-100/90 dark:hover:bg-[#34295C] border border-purple-200/50 dark:border-purple-400/15 p-3 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer group"
                  >
                    <Gamepad2 className="w-5 h-5 text-purple-600 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-bold text-[#2A1F49] dark:text-white">クイズ</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenNotebook || onOpenSpeedReview || onStart}
                    className="rounded-2xl bg-purple-50/80 dark:bg-[#2A224B]/80 hover:bg-purple-100/90 dark:hover:bg-[#34295C] border border-purple-200/50 dark:border-purple-400/15 p-3 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer group"
                  >
                    {onOpenNotebook ? (
                      <NotebookPen className="w-5 h-5 text-purple-600 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    ) : (
                      <Headphones className="w-5 h-5 text-purple-600 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    )}
                    <span className="text-xs font-bold text-[#2A1F49] dark:text-white">
                      {onOpenNotebook ? '手書き' : 'リスニング'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenExam}
                    className="rounded-2xl bg-purple-50/80 dark:bg-[#2A224B]/80 hover:bg-purple-100/90 dark:hover:bg-[#34295C] border border-purple-200/50 dark:border-purple-400/15 p-3 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer group"
                  >
                    <Trophy className="w-5 h-5 text-purple-600 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-bold text-[#2A1F49] dark:text-white">模擬試験</span>
                  </button>
                </div>
              </div>

              {/* Today's Quests (100% Real Daily Missions) */}
              <div className="xl:col-span-4 leapest-card rounded-[26px] p-4 sm:p-5 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Crown className="w-4 h-4" />
                    </span>
                    <h2 className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                      今日のクエスト
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenQuiz}
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-purple-600 dark:text-purple-300 hover:translate-x-0.5 transition cursor-pointer whitespace-nowrap"
                  >
                    挑戦する
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-3 flex-1 flex flex-col justify-center">
                  {dailyMissions.map(mission => {
                    const pct = Math.min(100, Math.round((mission.current / mission.target) * 100));
                    const Icon =
                      mission.id === 'quiz'
                        ? BookOpen
                        : mission.id === 'handwriting'
                        ? NotebookPen
                        : Zap;
                    return (
                      <div key={mission.id} className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            mission.done
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                              : 'bg-purple-100 dark:bg-purple-500/20 text-purple-600 dark:text-purple-300'
                          }`}
                        >
                          {mission.done ? (
                            <Check className="w-4 h-4 stroke-[2.8]" />
                          ) : (
                            <Icon className="w-4 h-4" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#261B45] dark:text-white truncate">
                              {mission.label}
                            </span>
                            <span className="text-[10px] font-bold text-[#7A6D97] dark:text-[#A99DC9] tabular-nums shrink-0">
                              {mission.done ? (
                                <span className="text-emerald-600 dark:text-emerald-400">達成済み</span>
                              ) : (
                                `${mission.current} / ${mission.target}`
                              )}
                            </span>
                          </div>
                          {!mission.done && (
                            <div className="mt-1.5 h-1.5 rounded-full bg-purple-100 dark:bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-purple-400 to-purple-600 transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-purple-600 dark:text-purple-300 tabular-nums shrink-0">
                          <Diamond className="w-3.5 h-3.5 fill-purple-500/80 text-purple-600 dark:text-purple-300" />
                          +{mission.rewardXp}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Quiet 7-Day Activity Dots (inspired by IMG_0107) */}
                <div className="pt-2.5 border-t border-purple-200/50 dark:border-purple-400/15 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-[#6F628B] dark:text-[#A99DC9]">
                    直近7日の記録
                  </span>
                  <div className="flex items-center gap-1" aria-label="直近7日間の学習スタンプ">
                    {streakInfo.last7Days.map(day => (
                      <div
                        key={day.dateKey}
                        title={`${day.dateKey}${day.active ? ' 学習済' : ''}`}
                        className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-extrabold transition ${
                          day.active
                            ? 'bg-emerald-500 text-white shadow-xs'
                            : day.isToday
                            ? 'border border-dashed border-purple-400 text-purple-600 dark:text-purple-300 bg-purple-50/70 dark:bg-white/5'
                            : 'bg-purple-100/65 dark:bg-white/5 text-[#8E81AB] dark:text-[#7E729E]'
                        }`}
                      >
                        {day.label}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Collapsible Other Decks & Reference Library (preserves 100% of app features!) */}
            <section className="leapest-card rounded-[24px] overflow-hidden">
              <button
                type="button"
                onClick={() => setIsMoreLibraryOpen(prev => !prev)}
                aria-expanded={isMoreLibraryOpen}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-purple-50/60 dark:hover:bg-white/5 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-purple-100 dark:bg-purple-500/20 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
                    <Library className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                      その他の教材・資料室
                    </div>
                    <div className="text-[11px] font-medium text-[#6F628B] dark:text-[#A99DC9] truncate">
                      英熟語 · 英語構文 · 論表例文 · 教科書 · 語源 · 似た単語 · 不規則動詞 · 人称代名詞
                    </div>
                  </div>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-[#6F628B] dark:text-[#B4A9D4] shrink-0 transition-transform duration-200 ${
                    isMoreLibraryOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isMoreLibraryOpen && (
                <div className="px-5 pb-5 pt-2 border-t border-purple-200/45 dark:border-purple-400/15 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {onOpenIdioms && (
                    <button
                      type="button"
                      onClick={onOpenIdioms}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#1E1638] dark:text-white truncate">英熟語</div>
                        <div className="text-[10px] font-semibold text-[#6F628B] dark:text-[#A99DC9] tabular-nums">
                          {idiomMasteredCount}/{idiomsCount}
                        </div>
                      </div>
                    </button>
                  )}

                  {onOpenSyntax && (
                    <button
                      type="button"
                      onClick={onOpenSyntax}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-indigo-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#1E1638] dark:text-white truncate">英語構文</div>
                        <div className="text-[10px] font-semibold text-[#6F628B] dark:text-[#A99DC9] tabular-nums">
                          {syntaxMasteredCount}/{syntaxCount}
                        </div>
                      </div>
                    </button>
                  )}

                  {onOpenGrammar && (
                    <button
                      type="button"
                      onClick={onOpenGrammar}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <BookOpenCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#1E1638] dark:text-white truncate">論表例文</div>
                        <div className="text-[10px] font-semibold text-[#6F628B] dark:text-[#A99DC9] tabular-nums">
                          {grammarCount.toLocaleString()} 文
                        </div>
                      </div>
                    </button>
                  )}

                  {onOpenTextbook && (
                    <button
                      type="button"
                      onClick={onOpenTextbook}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-amber-500 shrink-0" />
                      <div className="min-w-0 text-xs font-extrabold text-[#1E1638] dark:text-white truncate">
                        教科書リーダー
                      </div>
                    </button>
                  )}

                  {onOpenSpeedReview && (
                    <button
                      type="button"
                      onClick={onOpenSpeedReview}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <ClipboardCheck className="w-4 h-4 text-sky-500 shrink-0" />
                      <div className="min-w-0 text-xs font-extrabold text-[#1E1638] dark:text-white truncate">
                        10問スピード復習
                      </div>
                    </button>
                  )}

                  {onOpenEtymology && (
                    <button
                      type="button"
                      onClick={onOpenEtymology}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <Puzzle className="w-4 h-4 text-purple-500 shrink-0" />
                      <div className="min-w-0 text-xs font-extrabold text-[#1E1638] dark:text-white truncate">
                        語源・接辞
                      </div>
                    </button>
                  )}

                  {onOpenConfusable && (
                    <button
                      type="button"
                      onClick={onOpenConfusable}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-purple-500 shrink-0" />
                      <div className="min-w-0 text-xs font-extrabold text-[#1E1638] dark:text-white truncate">
                        似た単語
                      </div>
                    </button>
                  )}

                  {onOpenIrregularVerbs && (
                    <button
                      type="button"
                      onClick={onOpenIrregularVerbs}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <Table2 className="w-4 h-4 text-purple-500 shrink-0" />
                      <div className="min-w-0 text-xs font-extrabold text-[#1E1638] dark:text-white truncate">
                        不規則動詞
                      </div>
                    </button>
                  )}

                  {onOpenPronouns && (
                    <button
                      type="button"
                      onClick={onOpenPronouns}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-purple-500 shrink-0" />
                      <div className="min-w-0 text-xs font-extrabold text-[#1E1638] dark:text-white truncate">
                        人称代名詞
                      </div>
                    </button>
                  )}

                  {onOpenWordTips && (
                    <button
                      type="button"
                      onClick={onOpenWordTips}
                      className="rounded-2xl bg-purple-50/75 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/45 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <BookMarked className="w-4 h-4 text-purple-500 shrink-0" />
                      <div className="min-w-0 text-xs font-extrabold text-[#1E1638] dark:text-white truncate">
                        配信メモ・覚え方
                      </div>
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Bottom Notice / Latest Published Tip Strip */}
            <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex-1 leapest-card rounded-full px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-purple-100 dark:bg-purple-500/25 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
                    <Megaphone className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E1638] dark:text-white">
                      {latestTip?.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}
                      <span className="truncate">
                        {latestTip
                          ? `配信メモ：${latestTip.word}（${latestTip.meaning}）`
                          : 'お知らせ'}
                      </span>
                      {latestTip && (
                        <span className="hidden sm:inline text-[10px] font-semibold text-purple-600 dark:text-purple-300">
                          · {WORD_TIP_CATEGORY_LABELS[latestTip.category]}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-[#645785] dark:text-[#BFB5DB] truncate mt-0.5">
                      {latestTip
                        ? latestTip.tip
                        : noticeText || '毎日少しずつ単語に触れて、着実に力をつけましょう。'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {latestTip && (
                    <button
                      type="button"
                      onClick={() => speakWord(latestTip.word)}
                      aria-label={`${latestTip.word}の発音を再生`}
                      className="hidden sm:flex w-8 h-8 rounded-full hover:bg-purple-100/80 dark:hover:bg-white/10 text-purple-600 dark:text-purple-300 items-center justify-center cursor-pointer transition"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  )}
                  {onOpenWordTips && (
                    <button
                      type="button"
                      onClick={onOpenWordTips}
                      className="px-4 py-2 rounded-full bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap shadow-xs"
                    >
                      <span>詳しく見る</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="hidden xl:flex items-center gap-2 text-xs font-medium text-[#6F628B] dark:text-[#A99DC9] px-2 whitespace-nowrap shrink-0">
                <span className="w-8 h-[1px] bg-purple-300 dark:bg-purple-500/40" />
                <span>一緒に、もっと上を目指しましょう。</span>
              </div>
            </section>
          </div>
        </main>

      {/* Fallback local drawer only if parent does not supply onOpenMenu */}
      {!onOpenMenu && (
        <HamburgerMenuDrawer
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          theme={theme}
          onToggleTheme={onToggleTheme}
          onStartTimer={onStart}
          onOpenWordbook={onOpenWordbook}
          onOpenIdioms={onOpenIdioms}
          onOpenSyntax={onOpenSyntax}
          onOpenQuickSearch={onOpenQuickSearch}
          onOpenSpeedReview={onOpenSpeedReview}
          onOpenTransfer={onOpenTransfer}
          onOpenEtymology={onOpenEtymology}
          onOpenConfusable={onOpenConfusable}
          onOpenIrregularVerbs={onOpenIrregularVerbs}
          onOpenPronouns={onOpenPronouns}
          onOpenGrammar={onOpenGrammar}
          onOpenTextbook={onOpenTextbook}
          onOpenNotebook={onOpenNotebook}
          onOpenWordTips={onOpenWordTips}
          onOpenQuiz={onOpenQuiz}
          onOpenExam={onOpenExam}
          onOpenProfile={onOpenProfile}
          onOpenExamCountdown={onOpenExamCountdown}
          onOpenSchoolCalendar={onOpenCalendar}
          onOpenLeaderboard={onOpenLeaderboard}
          onOpenDashboard={onOpenDashboard}
          onOpenHistory={onOpenHistory}
          onOpenSettings={onOpenSettings}
          onOpenAdmin={onOpenAdmin}
          onOpenGuide={onOpenGuide}
          onSyncSheet={onSyncSheet}
          isSyncingSheet={isSyncingSheet}
          rankTitle={rankInfo.title}
          level={rankInfo.level}
          xp={profile.xp || 0}
          masteredCount={masteredIds.size}
          totalWordsCount={words.length}
        />
      )}
    </div>
  );
};
