import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Gamepad2,
  Trophy,
  BarChart3,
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
  RefreshCw,
  FileText,
  UserCircle2,
  Crown,
  Diamond,
  Check,
  Headphones,
  Megaphone,
  Library,
  ArrowUpRight,
  ArrowRight,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode, ExamGoal } from '../types';
import {
  getUserProfile,
  getLearnerRankInfo,
  getDaysUntilExam,
  getLiveStreakInfo,
  getTodayStudySeconds,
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
import { RubyLabel } from './RubyLabel';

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

const StarGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12 1.2l2.15 7.65L21.8 11l-7.65 2.15L12 20.8l-2.15-7.65L2.2 11l7.65-2.15L12 1.2z" />
  </svg>
);

function formatCompactDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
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

  const displayName = getStoredUsername().trim() || 'Adventurer';
  const latestTip = publishedTips[0] || null;
  const isDark = theme === 'dark';

  // Smooth 7-day trend chart
  const chartW = 280;
  const chartH = 98;
  const chartPadX = 14;
  const chartPadY = 16;
  const maxMins = Math.max(15, ...weeklySeries.map(d => d.durationMinutes));
  const chartPoints = weeklySeries.map((d, i) => {
    const x =
      weeklySeries.length > 1
        ? chartPadX + (i / (weeklySeries.length - 1)) * (chartW - chartPadX * 2)
        : chartW / 2;
    const y =
      chartH - chartPadY - (d.durationMinutes / maxMins) * (chartH - chartPadY * 2);
    return { x, y, ...d };
  });

  // Smooth cubic bezier curve path
  const linePath = useMemo(() => {
    if (chartPoints.length === 0) return '';
    if (chartPoints.length === 1) return `M ${chartPoints[0].x} ${chartPoints[0].y}`;
    let d = `M ${chartPoints[0].x.toFixed(1)} ${chartPoints[0].y.toFixed(1)}`;
    for (let i = 1; i < chartPoints.length; i++) {
      const prev = chartPoints[i - 1];
      const cur = chartPoints[i];
      const cx = ((prev.x + cur.x) / 2).toFixed(1);
      d += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${cur.y.toFixed(1)}, ${cur.x.toFixed(1)} ${cur.y.toFixed(1)}`;
    }
    return d;
  }, [chartPoints]);

  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(chartH - chartPadY).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(chartH - chartPadY).toFixed(1)} Z`
      : '';

  const openMenu = () => {
    if (onOpenMenu) onOpenMenu();
    else setIsMenuOpen(true);
  };

  // Focus Quest Spotlight (100% real data, zero AI copy)
  const focusQuest = useMemo(() => {
    if (examGoal && examDaysLeft !== null && examDaysLeft >= 0) {
      return {
        label: '試験対策クエスト',
        labelEn: 'Exam Quest',
        title: examDaysLeft === 0 ? 'いよいよ本番！' : `あと ${examDaysLeft} 日`,
        titleEn: examDaysLeft === 0 ? 'Final Day!' : `${examDaysLeft} days left`,
        desc:
          dailyExamWords !== null
            ? `${examGoal.title}に向けて、1日 ${dailyExamWords.toLocaleString()} 語ペースで進めよう。`
            : `${examGoal.title}に向けて、今日の復習クエストに挑戦しましょう。`,
        cta: 'クエストを始める',
        onClick: onStart,
      };
    }
    if (weakWordsCount > 0) {
      return {
        label: '弱点攻略クエスト',
        labelEn: 'Focus Quest',
        title: 'あと少し！',
        titleEn: 'Keep going!',
        desc: `要復習 ${weakWordsCount.toLocaleString()} 語を中心に、弱点をひとつずつ攻略しましょう。`,
        cta: '弱点を復習する',
        onClick: onOpenSpeedReview || onOpenQuiz,
      };
    }
    return {
      label: '今日のチャプター',
      labelEn: 'Daily Chapter',
      title: 'この調子！',
      titleEn: 'Keep going!',
      desc: '今日の積み重ねが、目標達成への確かな一歩になります。',
      cta: '演習を始める',
      onClick: onStart,
    };
  }, [examGoal, examDaysLeft, dailyExamWords, weakWordsCount, onStart, onOpenSpeedReview, onOpenQuiz]);

  const todayDisplay = formatCompactDuration(todayStudySeconds);

  return (
    <div className="w-full text-[#1E1638] dark:text-[#F5F3FF]">
      {/* Top Utility Header */}
      <header className="relative z-20 px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-1">
        <div className="max-w-[1240px] mx-auto flex items-center justify-between gap-3">
          {/* Mobile Brand Lockup (left hamburger) */}
          <div className="flex items-center gap-2 lg:hidden min-w-0">
            <button
              type="button"
              onClick={openMenu}
              aria-label="Open menu"
              className="w-10 h-10 rounded-xl bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/70 dark:border-purple-400/20 flex items-center justify-center text-[#3A2D5C] dark:text-purple-100 shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="LEAPEST"
                className="w-7 h-7 rounded-full object-cover ring-1 ring-[#E4C988]/60 shrink-0"
              />
              <span className="font-bold text-lg tracking-[0.06em] text-[#261B45] dark:text-white truncate">
                <RubyLabel
                  jp="リーペスト"
                  en="Leapest"
                  jpClassName="text-[17px] font-extrabold leading-none"
                  enClassName="text-[8px] text-purple-500/80"
                />
              </span>
            </div>
          </div>

          {/* Desktop Spacer */}
          <div className="hidden lg:block" />

          {/* Right Utility Cluster */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {onOpenQuickSearch && (
              <button
                type="button"
                onClick={onOpenQuickSearch}
                aria-label="クイック検索"
                className="h-10 px-3 sm:w-60 rounded-full bg-white/82 dark:bg-[#231B42]/82 backdrop-blur-md border border-purple-200/80 dark:border-purple-400/20 text-[#6F628B] dark:text-[#BFB5DB] hover:border-purple-400/70 transition flex items-center gap-2 text-xs font-semibold cursor-pointer shadow-xs"
              >
                <Search className="w-4 h-4 shrink-0 text-purple-700/80 dark:text-purple-300" />
                <span className="hidden sm:inline truncate">キーワードで検索...</span>
                <span className="hidden sm:inline ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-100/85 dark:bg-white/10 text-purple-700/80 dark:text-purple-200">
                  Ctrl+K
                </span>
              </button>
            )}

            {onSyncSheet && (
              <button
                type="button"
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                aria-label="単語データを同期"
                title={isSyncingSheet ? '同期中...' : '単語データを同期'}
                className="hidden sm:flex w-10 h-10 rounded-full bg-white/82 dark:bg-[#231B42]/82 backdrop-blur-md border border-purple-200/80 dark:border-purple-400/20 text-[#594E78] dark:text-[#D5CCE8] hover:border-purple-400/70 items-center justify-center transition cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'ライトモードに切替' : 'ダークモードに切替'}
              className="w-10 h-10 rounded-full bg-white/82 dark:bg-[#231B42]/82 backdrop-blur-md border border-purple-200/80 dark:border-purple-400/20 text-[#594E78] dark:text-[#F6E4B0] hover:border-purple-400/70 flex items-center justify-center transition cursor-pointer shadow-xs"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {onOpenWordTips && (
              <button
                type="button"
                onClick={onOpenWordTips}
                aria-label="覚え方ノート"
                className="hidden sm:flex relative w-10 h-10 rounded-full bg-white/82 dark:bg-[#231B42]/82 backdrop-blur-md border border-purple-200/80 dark:border-purple-400/20 text-[#594E78] dark:text-[#D5CCE8] hover:border-purple-400/70 items-center justify-center transition cursor-pointer shadow-xs"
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
              className="w-10 h-10 rounded-full bg-[#2F2358] dark:bg-purple-500/40 border border-[#E4C988]/55 text-[#F6E4B0] flex items-center justify-center hover:scale-105 transition cursor-pointer shadow-sm"
            >
              <UserCircle2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main RPG Bento Canvas */}
      <main className="relative z-10 px-4 sm:px-6 lg:px-8 pt-2 sm:pt-3 pb-8 md:pb-12">
        <div className="max-w-[1240px] mx-auto space-y-5 sm:space-y-6">
          {/* Editorial Fantasy Hero Header */}
          <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-1 sm:pt-3 pb-1">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <RubyLabel
                  jp="学びの新しい章をはじめよう。"
                  en="A new chapter of your learning journey."
                  jpClassName="text-xs sm:text-sm font-semibold text-[#4B3978] dark:text-purple-200/90"
                  enClassName="text-[10.5px] text-purple-600/75 dark:text-purple-200/65"
                />
                <span className="hidden sm:block h-[1px] w-16 bg-gradient-to-r from-[#C9A45C]/70 to-transparent" />
              </div>

              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h1 className="text-4xl sm:text-[54px] font-extrabold tracking-[0.04em] text-[#241748] dark:text-white leading-none drop-shadow-[0_2px_10px_rgba(255,255,255,0.45)] dark:drop-shadow-none">
                  <RubyLabel
                    jp="リーペスト"
                    en="Leapest"
                    jpClassName="text-4xl sm:text-[54px] font-extrabold leading-none"
                    enClassName="text-base sm:text-xl font-bold text-purple-600/80 dark:text-[#D8C5FF] tracking-[0.08em]"
                  />
                </h1>
                <span className="text-sm sm:text-lg font-bold text-purple-600/90 dark:text-[#D8C5FF] leading-none">
                  <RubyLabel
                    jp="学ぶ・伸びる・飛躍する"
                    en="Study. Grow. Leap."
                    jpClassName="text-sm sm:text-base font-bold"
                    enClassName="text-[11px] sm:text-xs text-purple-500/80"
                  />
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs font-semibold text-[#5A4E7A] dark:text-[#C5BBE0]">
                <span className="text-[#4C3B78] dark:text-purple-200">英語学習アカデミー</span>
                <span className="text-[#C9A45C]">✦</span>
                <span className="tabular-nums">
                  おかえり、<strong className="text-[#241748] dark:text-white">{displayName}</strong> さん · Lv.{rankInfo.level} {rankInfo.title}
                </span>
              </div>
            </div>

            <div className="hidden lg:flex flex-col items-end text-right pb-1 shrink-0">
              <p className="text-xl font-bold text-[#2B1D52] dark:text-white/95 tracking-wide drop-shadow-[0_1px_8px_rgba(255,255,255,0.7)] dark:drop-shadow-none">
                “学びが、もっと楽しくなる。”
              </p>
              <p className="font-display-serif italic text-sm text-[#6B5897] dark:text-purple-200/80 mt-0.5">
                Learning is more fun.
              </p>
            </div>
          </section>

          {/* Bento Row 1: Today's Progress (4) + Velvet Focus Quest Spotlight (4) + Calendar (4) */}
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            {/* Today's Progress */}
            <div
              role="button"
              tabIndex={0}
              onClick={onOpenHistory}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenHistory();
                }
              }}
              className="xl:col-span-4 leapest-card rounded-[26px] p-5 sm:p-6 flex flex-col justify-between gap-4 cursor-pointer group hover:border-purple-400/55 transition-all relative overflow-hidden"
            >
              <StarGlyph className="pointer-events-none absolute right-5 bottom-12 w-12 h-12 text-[#C9A45C]/18 dark:text-[#E4C988]/15" />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StarGlyph className="w-4 h-4 text-[#C9A45C]" />
                  <h2 className="text-sm font-bold text-[#241748] dark:text-white tracking-wide">
                    <RubyLabel jp="今日の進捗" en="Today’s Progress" jpClassName="text-sm font-bold" enClassName="text-[10px]" />
                  </h2>
                </div>
                <span className="w-7 h-7 rounded-full border border-purple-200/80 dark:border-purple-400/25 flex items-center justify-center text-[#5A4E7A] dark:text-purple-200 group-hover:translate-x-0.5 transition">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-baseline gap-1 tabular-nums">
                  <span className="font-display-serif text-[56px] sm:text-[64px] font-bold leading-none text-[#241748] dark:text-white tracking-tight">
                    {masteryPct}
                  </span>
                  <span className="font-display-serif text-2xl font-bold text-[#5A4E7A] dark:text-purple-200">
                    %
                  </span>
                  <span className="ml-auto text-[11px] font-semibold text-[#6E608D] dark:text-purple-200/75">
                    習得率
                  </span>
                </div>

                <div className="h-2 rounded-full bg-purple-100/90 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#9B7EF7] via-[#7C4DFF] to-[#5B21B6] transition-all duration-700"
                    style={{ width: `${Math.max(masteryPct, 2)}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 tabular-nums">
                <div>
                  <div className="text-base sm:text-lg font-extrabold text-[#241748] dark:text-white leading-tight">
                    {todayDisplay}
                  </div>
                  <div className="text-[10px] font-semibold text-[#756795] dark:text-[#AFA3CC]">
                    学習時間
                  </div>
                </div>
                <div>
                  <div className="text-base sm:text-lg font-extrabold text-[#241748] dark:text-white leading-tight">
                    {masteredIds.size.toLocaleString()}
                  </div>
                  <div className="text-[10px] font-semibold text-[#756795] dark:text-[#AFA3CC]">
                    習得語数
                  </div>
                </div>
                <div>
                  <div className="text-base sm:text-lg font-extrabold text-[#241748] dark:text-white leading-tight">
                    {streakInfo.currentStreak}日
                  </div>
                  <div className="text-[10px] font-semibold text-[#756795] dark:text-[#AFA3CC]">
                    連続記録
                  </div>
                </div>
              </div>
            </div>

            {/* Pale-Lavender Pearl Crystal Spotlight Card (100% Real Data — Zero AI!) */}
            <div className="xl:col-span-4 leapest-spotlight-card rounded-[26px] p-5 sm:p-6 flex items-center justify-between gap-4 relative overflow-hidden text-[#2B1F4A] dark:text-white">
              {/* Atmospheric Arcane Crystal Gem + Soft Lavender Ring */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-4 top-1/2 -translate-y-1/2 w-44 h-44 flex items-center justify-center opacity-95"
              >
                <div className="absolute w-36 h-16 rounded-full border border-purple-300/70 dark:border-[#E4C988]/40 -rotate-[18deg]" />
                <div className="absolute w-28 h-28 rounded-full bg-purple-300/35 dark:bg-purple-400/25 blur-2xl" />
                <div className="relative w-20 h-20 rounded-[26px] rotate-45 bg-gradient-to-br from-white via-purple-100 to-purple-300/75 dark:from-white/50 dark:via-purple-200/35 dark:to-violet-700/45 border border-white dark:border-white/45 shadow-[0_10px_28px_rgba(124,90,224,0.28),inset_0_0_20px_rgba(255,255,255,0.85)] dark:shadow-[0_0_40px_rgba(196,181,253,0.55),inset_0_0_20px_rgba(255,255,255,0.45)] flex items-center justify-center backdrop-blur-sm">
                  <StarGlyph className="w-8 h-8 -rotate-45 text-purple-600 dark:text-[#F6E4B0] drop-shadow-[0_0_10px_rgba(167,139,250,0.65)] dark:drop-shadow-[0_0_12px_rgba(246,228,176,0.9)]" />
                </div>
                <StarGlyph className="absolute top-3 right-6 w-3 h-3 text-purple-400 dark:text-[#F6E4B0]/90" />
                <StarGlyph className="absolute bottom-4 left-4 w-2.5 h-2.5 text-purple-300 dark:text-white/75" />
              </div>

              <div className="relative z-10 flex flex-col justify-between h-full gap-3.5 max-w-[68%] sm:max-w-[66%]">
                <div className="flex items-center gap-2 text-xs font-bold text-purple-600 dark:text-[#F6E4B0]">
                  <StarGlyph className="w-3.5 h-3.5 shrink-0" />
                  <RubyLabel jp={focusQuest.label} en={focusQuest.labelEn} jpClassName="text-xs font-bold" enClassName="text-[9.5px]" />
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-2xl sm:text-[30px] font-extrabold leading-tight text-[#241748] dark:text-white">
                    <RubyLabel jp={focusQuest.title} en={focusQuest.titleEn} jpClassName="text-2xl sm:text-[30px] font-extrabold leading-tight" enClassName="text-xs text-purple-500/80 dark:text-purple-200/75" />
                  </h2>
                  <p className="text-xs font-medium text-[#5A4B80] dark:text-purple-100/85 leading-relaxed">
                    {focusQuest.desc}
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={focusQuest.onClick}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-500 dark:bg-white/14 dark:hover:bg-white/24 border border-purple-500/40 dark:border-[#E4C988]/45 text-white text-xs font-bold shadow-sm backdrop-blur-md transition cursor-pointer active:scale-[0.98]"
                  >
                    <span>{focusQuest.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Calendar Widget */}
            <div className="md:col-span-2 xl:col-span-4">
              <HomeCalendarWidget
                examGoal={examGoal}
                totalWords={words.length}
                masteredCount={masteredIds.size}
                weakCount={weakWordsCount}
                onOpenCalendar={onOpenCalendar || onOpenExamCountdown}
              />
            </div>
          </section>

          {/* Bento Row 2: Quick Access (3) + Learning Analytics (5) + Next Quest (4) */}
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            {/* Quick Access 2x2 */}
            <div className="xl:col-span-3 leapest-card rounded-[26px] p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <StarGlyph className="w-3.5 h-3.5 text-[#C9A45C]" />
                  <h2 className="text-sm font-bold text-[#241748] dark:text-white">
                    <RubyLabel jp="クイックアクセス" en="Quick Access" jpClassName="text-sm font-bold" enClassName="text-[10px]" />
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMoreLibraryOpen(true)}
                  className="text-[10px] font-bold text-purple-700 dark:text-purple-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                >
                  もっと見る
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 flex-1">
                <button
                  type="button"
                  onClick={onOpenWordbook}
                  className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#34295C] border border-purple-200/60 dark:border-purple-400/18 p-3 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer group"
                >
                  <BookOpen className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                  <RubyLabel jp="単語帳" en="Vocabulary" align="center" jpClassName="text-[11px] font-bold text-[#2A1F49] dark:text-white" enClassName="text-[8.5px]" />
                </button>

                <button
                  type="button"
                  onClick={onOpenGrammar || onOpenQuiz}
                  className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#34295C] border border-purple-200/60 dark:border-purple-400/18 p-3 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer group"
                >
                  <BookOpenCheck className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                  <RubyLabel
                    jp={onOpenGrammar ? '英文法' : 'クイズ'}
                    en={onOpenGrammar ? 'Grammar' : 'Quiz'}
                    align="center"
                    jpClassName="text-[11px] font-bold text-[#2A1F49] dark:text-white"
                    enClassName="text-[8.5px]"
                  />
                </button>

                <button
                  type="button"
                  onClick={onOpenNotebook || onOpenSpeedReview || onStart}
                  className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#34295C] border border-purple-200/60 dark:border-purple-400/18 p-3 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer group"
                >
                  {onOpenNotebook ? (
                    <NotebookPen className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                  ) : (
                    <Headphones className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                  )}
                  <RubyLabel
                    jp={onOpenNotebook ? '手書きノート' : 'リスニング'}
                    en={onOpenNotebook ? 'Handwriting' : 'Listening'}
                    align="center"
                    jpClassName="text-[11px] font-bold text-[#2A1F49] dark:text-white"
                    enClassName="text-[8.5px]"
                  />
                </button>

                <button
                  type="button"
                  onClick={onOpenExam}
                  className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#34295C] border border-purple-200/60 dark:border-purple-400/18 p-3 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer group"
                >
                  <Trophy className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                  <RubyLabel jp="模擬テスト" en="Mock Exam" align="center" jpClassName="text-[11px] font-bold text-[#2A1F49] dark:text-white" enClassName="text-[8.5px]" />
                </button>
              </div>
            </div>

            {/* Learning Analytics (Smooth 7-day trend + Mastery breakdown) */}
            <div
              role="button"
              tabIndex={0}
              onClick={onOpenDashboard}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenDashboard();
                }
              }}
              className="md:col-span-2 xl:col-span-5 leapest-card rounded-[26px] p-4 sm:p-5 flex flex-col justify-between gap-3 cursor-pointer group hover:border-purple-400/55 transition-all"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-purple-700 dark:text-purple-300" />
                  <h2 className="text-sm font-bold text-[#241748] dark:text-white">
                    <RubyLabel jp="学習分析" en="Learning Analytics" jpClassName="text-sm font-bold" enClassName="text-[10px]" />
                  </h2>
                </div>
                <div className="flex items-center gap-2.5 text-[10px] font-bold tabular-nums">
                  <span className="text-purple-700 dark:text-purple-300">単語 {masteryPct}%</span>
                  <span className="text-sky-600 dark:text-sky-300">熟語 {idiomPct}%</span>
                  <span className="hidden sm:inline text-emerald-600 dark:text-emerald-300">
                    構文 {syntaxPct}%
                  </span>
                </div>
              </div>

              <div className="relative pt-1">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-[108px] overflow-visible"
                  aria-label="7-day study trend"
                >
                  <defs>
                    <linearGradient id="leapestCurveArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.02" />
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
                  {areaPath && <path d={areaPath} fill="url(#leapestCurveArea)" />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#6D28D9"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  )}
                  {chartPoints.map(p => (
                    <circle
                      key={p.dateKey}
                      cx={p.x}
                      cy={p.y}
                      r={p.isToday ? 4.5 : 2.8}
                      className={
                        p.isToday
                          ? 'fill-[#241748] dark:fill-[#F6E4B0] stroke-white dark:stroke-[#231B42]'
                          : 'fill-white dark:fill-[#251E44] stroke-purple-600 dark:stroke-purple-400'
                      }
                      strokeWidth="2"
                    />
                  ))}
                </svg>

                <div className="flex items-center justify-between text-[10px] font-semibold text-[#7A6D97] dark:text-[#9E93BF] px-2 -mt-1 tabular-nums">
                  {weeklySeries.map(d => (
                    <span
                      key={d.dateKey}
                      className={
                        d.isToday ? 'text-purple-700 dark:text-[#F6E4B0] font-extrabold' : ''
                      }
                    >
                      {d.dayOfWeek}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs font-bold text-[#3D2E64] dark:text-purple-100">
                <span className="inline-flex items-center gap-1">
                  順調に伸びています
                  <ArrowUpRight className="w-3.5 h-3.5 text-purple-600 dark:text-[#F6E4B0]" />
                </span>
                <span className="text-[11px] font-semibold text-[#6E608D] dark:text-purple-300/80 tabular-nums">
                  最大 {Math.round(maxMins)}分 / 日
                </span>
              </div>
            </div>

            {/* Next Quest (Daily Missions) */}
            <div className="xl:col-span-4 leapest-card rounded-[26px] p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[#C9A45C] fill-[#E4C988]/40" />
                  <h2 className="text-sm font-bold text-[#241748] dark:text-white">
                    <RubyLabel jp="次のクエスト" en="Next Quest" jpClassName="text-sm font-bold" enClassName="text-[10px]" />
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onOpenQuiz}
                  aria-label="クエストを開く"
                  className="w-7 h-7 rounded-full border border-purple-200/80 dark:border-purple-400/25 flex items-center justify-center text-[#5A4E7A] dark:text-purple-200 hover:translate-x-0.5 transition cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-3 flex-1 flex flex-col justify-center">
                {dailyMissions.map(mission => {
                  const pct = Math.min(100, Math.round((mission.current / mission.target) * 100));
                  const Icon =
                    mission.id === 'quiz'
                      ? Gamepad2
                      : mission.id === 'handwriting'
                      ? NotebookPen
                      : Zap;
                  return (
                    <div key={mission.id} className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          mission.done
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                            : 'bg-purple-100/90 dark:bg-purple-500/20 text-purple-700 dark:text-purple-200'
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
                              <span className="text-emerald-600 dark:text-emerald-400">Clear!</span>
                            ) : (
                              `${mission.current}/${mission.target}`
                            )}
                          </span>
                        </div>
                        {!mission.done && (
                          <div className="mt-1.5 h-1.5 rounded-full bg-purple-100 dark:bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#9B7EF7] to-[#6D28D9] transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-purple-700 dark:text-[#F6E4B0] tabular-nums shrink-0">
                        <Diamond className="w-3.5 h-3.5 fill-purple-500/75 text-purple-700 dark:text-[#F6E4B0]" />
                        +{mission.rewardXp}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2.5 border-t border-purple-200/50 dark:border-purple-400/15 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-[#6F628B] dark:text-[#A99DC9]">
                  直近7日間
                </span>
                <div className="flex items-center gap-1" aria-label="7-day activity stamps">
                  {streakInfo.last7Days.map(day => (
                    <div
                      key={day.dateKey}
                      title={`${day.dateKey}${day.active ? ' Done' : ''}`}
                      className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-extrabold transition ${
                        day.active
                          ? 'bg-gradient-to-br from-purple-600 to-violet-700 text-white shadow-xs'
                          : day.isToday
                          ? 'border border-dashed border-purple-400 text-purple-700 dark:text-[#F6E4B0] bg-purple-50/70 dark:bg-white/5'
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

          {/* Collapsible Academy Library */}
          <section className="leapest-card rounded-[24px] overflow-hidden">
            <button
              type="button"
              onClick={() => setIsMoreLibraryOpen(prev => !prev)}
              aria-expanded={isMoreLibraryOpen}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-purple-50/50 dark:hover:bg-white/5 transition cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-200 flex items-center justify-center shrink-0">
                  <Library className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#241748] dark:text-white">
                    <RubyLabel jp="教材ライブラリ" en="Academy Library" jpClassName="text-sm font-bold" enClassName="text-[10px]" />
                  </div>
                  <div className="text-[11px] font-medium text-[#6F628B] dark:text-[#A99DC9] truncate">
                    英熟語 · 英語構文 · 英文法 · 教科書 · 語源 · 紛らわしい語 · 不規則動詞 · 代名詞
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
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#1E1638] dark:text-white truncate">
                        <RubyLabel jp="英熟語" en="Idioms" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                      </div>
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
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Layers className="w-4 h-4 text-indigo-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#1E1638] dark:text-white truncate">
                        <RubyLabel jp="英語構文" en="Syntax" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                      </div>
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
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <BookOpenCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#1E1638] dark:text-white truncate">
                        <RubyLabel jp="英文法" en="Grammar" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                      </div>
                      <div className="text-[10px] font-semibold text-[#6F628B] dark:text-[#A99DC9] tabular-nums">
                        {grammarCount.toLocaleString()} 項目
                      </div>
                    </div>
                  </button>
                )}

                {onOpenTextbook && (
                  <button
                    type="button"
                    onClick={onOpenTextbook}
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-amber-500 shrink-0" />
                    <div className="min-w-0 text-xs font-bold text-[#1E1638] dark:text-white truncate">
                      <RubyLabel jp="教科書リーダー" en="Textbook" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                    </div>
                  </button>
                )}

                {onOpenSpeedReview && (
                  <button
                    type="button"
                    onClick={onOpenSpeedReview}
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <ClipboardCheck className="w-4 h-4 text-sky-500 shrink-0" />
                    <div className="min-w-0 text-xs font-bold text-[#1E1638] dark:text-white truncate">
                      <RubyLabel jp="高速復習" en="Speed Review" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                    </div>
                  </button>
                )}

                {onOpenEtymology && (
                  <button
                    type="button"
                    onClick={onOpenEtymology}
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Puzzle className="w-4 h-4 text-purple-500 shrink-0" />
                    <div className="min-w-0 text-xs font-bold text-[#1E1638] dark:text-white truncate">
                      <RubyLabel jp="語源マップ" en="Etymology" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                    </div>
                  </button>
                )}

                {onOpenConfusable && (
                  <button
                    type="button"
                    onClick={onOpenConfusable}
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4 text-purple-500 shrink-0" />
                    <div className="min-w-0 text-xs font-bold text-[#1E1638] dark:text-white truncate">
                      <RubyLabel jp="紛らわしい語" en="Confusable" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                    </div>
                  </button>
                )}

                {onOpenIrregularVerbs && (
                  <button
                    type="button"
                    onClick={onOpenIrregularVerbs}
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Table2 className="w-4 h-4 text-purple-500 shrink-0" />
                    <div className="min-w-0 text-xs font-bold text-[#1E1638] dark:text-white truncate">
                      <RubyLabel jp="不規則動詞" en="Irregular Verbs" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                    </div>
                  </button>
                )}

                {onOpenPronouns && (
                  <button
                    type="button"
                    onClick={onOpenPronouns}
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-purple-500 shrink-0" />
                    <div className="min-w-0 text-xs font-bold text-[#1E1638] dark:text-white truncate">
                      <RubyLabel jp="代名詞表" en="Pronouns" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                    </div>
                  </button>
                )}

                {onOpenWordTips && (
                  <button
                    type="button"
                    onClick={onOpenWordTips}
                    className="rounded-2xl bg-white/65 dark:bg-[#2A224B]/70 hover:bg-purple-100/80 dark:hover:bg-[#352B5E] border border-purple-200/50 dark:border-purple-400/15 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <BookMarked className="w-4 h-4 text-purple-500 shrink-0" />
                    <div className="min-w-0 text-xs font-bold text-[#1E1638] dark:text-white truncate">
                      <RubyLabel jp="覚え方ノート" en="Academy Notes" jpClassName="text-xs font-bold" enClassName="text-[8.5px]" />
                    </div>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Bottom Academy Notice Bar + RPG Serif Motto */}
          <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
            <div className="flex-1 leapest-card rounded-full px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-purple-100 dark:bg-purple-500/25 text-purple-700 dark:text-purple-200 flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#241748] dark:text-white">
                    {latestTip?.pinned && <Pin className="w-3 h-3 text-[#C9A45C] shrink-0" />}
                    <span className="truncate">
                      {latestTip
                        ? `覚え方ノート · ${latestTip.word} (${latestTip.meaning})`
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
                      : noticeText || '毎日の小さな一歩が、確かな習得につながります。'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {latestTip && (
                  <button
                    type="button"
                    onClick={() => speakWord(latestTip.word)}
                    aria-label={`${latestTip.word} を再生`}
                    className="hidden sm:flex w-8 h-8 rounded-full hover:bg-purple-100/80 dark:hover:bg-white/10 text-purple-700 dark:text-purple-300 items-center justify-center cursor-pointer transition"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
                {onOpenWordTips && (
                  <button
                    type="button"
                    onClick={onOpenWordTips}
                    className="px-4 py-2 rounded-full bg-white/80 dark:bg-white/10 hover:bg-purple-100/90 dark:hover:bg-white/18 border border-purple-200/80 dark:border-purple-400/25 text-[#241748] dark:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                  >
                    <span>詳しく見る</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="hidden xl:flex items-center gap-2.5 px-2 whitespace-nowrap shrink-0">
              <RubyLabel
                jp="一歩ずつ、目標のその先へ。"
                en="Step by step, toward your dreams."
                jpClassName="text-[13px] font-bold text-[#4C3B78] dark:text-purple-200/85"
                enClassName="text-[12px] text-purple-500/80 dark:text-purple-200/70"
              />
              <StarGlyph className="w-3.5 h-3.5 text-[#C9A45C]" />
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
