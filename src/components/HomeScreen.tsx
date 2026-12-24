import React, { useState, useMemo, useEffect } from 'react';
import {
  Play,
  BookOpen,
  Gamepad2,
  Trophy,
  BarChart3,
  Clock,
  Settings,
  Bell,
  Sun,
  Moon,
  Menu,
  ChevronRight,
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
  CalendarClock,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode, ExamGoal } from '../types';
import {
  getUserProfile,
  getLearnerRankInfo,
  formatDurationShort,
  getDaysUntilExam,
  getLiveStreakInfo,
} from '../utils/history';
import { getSystemNotice } from '../utils/admin';
import { getMasteredWords, getWeakWords } from '../utils/wordbook';
import { speakWord } from '../utils/audio';
import { PublishedWordTip, WORD_TIP_CATEGORY_LABELS } from '../utils/wordTipsService';
import {
  getDailyMissionList,
  loadDailyMissions,
  DAILY_MISSION_UPDATED_EVENT,
  DAILY_ALL_CLEAR_BONUS_XP,
} from '../utils/dailyMissions';
import { HamburgerMenuDrawer } from './HamburgerMenuDrawer';
import {
  RpgPalaceColumns,
  RpgClassicalDivider,
  RpgHeraldicCrest,
  RpgArcaneRing,
} from './RpgDecorations';
import academyPainting from '../assets/paintings/school_of_athens.jpg';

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
  masteryVersion = 0,
  isSyncingSheet = false,
  onSyncSheet,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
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

  const weakWordsCount = useMemo(() => getWeakWords(words).length, [words, masteryVersion]);
  const [missionVersion, setMissionVersion] = useState(0);
  useEffect(() => {
    const onUpdate = () => setMissionVersion(v => v + 1);
    window.addEventListener(DAILY_MISSION_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(DAILY_MISSION_UPDATED_EVENT, onUpdate);
  }, []);
  const profile = useMemo(() => getUserProfile(), [words, masteredIds.size, masteryVersion, missionVersion]);
  const streakInfo = useMemo(() => getLiveStreakInfo(), [words, masteredIds.size, masteryVersion]);
  const dailyState = useMemo(() => loadDailyMissions(), [masteryVersion, words.length, missionVersion]);
  const dailyMissions = useMemo(() => getDailyMissionList(dailyState), [dailyState]);
  const rankInfo = getLearnerRankInfo(profile.xp || 0);
  const noticeText = getSystemNotice();
  const examDaysLeft = examGoal ? getDaysUntilExam(examGoal.targetDate) : null;

  const masteryPct = words.length > 0 ? Math.round((masteredIds.size / words.length) * 100) : 0;
  const xpToNext = Math.max(0, rankInfo.nextLevelXp - (profile.xp || 0));
  const latestTips = publishedTips.slice(0, 3);

  const openMenu = () => {
    if (onOpenMenu) onOpenMenu();
    else setIsMenuOpen(true);
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F5F0FF] relative flex flex-col">
      {/* Classical Neoclassical Marble Columns on wide screens */}
      <RpgPalaceColumns />

      {/* Top Palace Bar */}
      <header className="sticky top-0 z-30 bg-[#FAF7FF]/90 dark:bg-[#120D1D]/90 backdrop-blur-md border-b border-[#C9A45C]/30 dark:border-[#C9A45C]/25">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 cursor-pointer"
          >
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover border border-[#C9A45C]/60 shadow-xs"
            />
            <div className="text-left leading-tight">
              <div className="text-base sm:text-lg font-black tracking-tight text-[#241738] dark:text-white whitespace-nowrap">
                Leapest
              </div>
              <div className="hidden sm:block text-[9px] font-mono font-bold tracking-[0.18em] uppercase text-[#8C6D32] dark:text-[#E4C988]">
                Academy Studio
              </div>
            </div>
          </button>

          {/* Classical Quick Icon Bar (desktop) */}
          <nav
            aria-label="クイックナビ"
            className="hidden lg:flex items-center gap-1 text-xs font-bold text-[#4D3B6C] dark:text-purple-200"
          >
            <button
              type="button"
              onClick={onOpenWordbook}
              className="px-2.5 py-1.5 rounded-lg hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300" />
              <span>単語図鑑</span>
            </button>
            {onOpenIdioms && (
              <button
                type="button"
                onClick={onOpenIdioms}
                className="px-2.5 py-1.5 rounded-lg hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                <span>熟語</span>
              </button>
            )}
            {onOpenSyntax && (
              <button
                type="button"
                onClick={onOpenSyntax}
                className="px-2.5 py-1.5 rounded-lg hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300" />
                <span>構文</span>
              </button>
            )}
            {onOpenGrammar && (
              <button
                type="button"
                onClick={onOpenGrammar}
                className="px-2.5 py-1.5 rounded-lg hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <BookOpenCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
                <span>論表</span>
              </button>
            )}
            {onOpenNotebook && (
              <button
                type="button"
                onClick={onOpenNotebook}
                className="px-2.5 py-1.5 rounded-lg hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <NotebookPen className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300" />
                <span>手書き</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenQuiz}
              className="px-2.5 py-1.5 rounded-lg hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-fuchsia-600 dark:text-fuchsia-300" />
              <span>クエスト</span>
            </button>
            {onOpenWordTips && (
              <button
                type="button"
                onClick={onOpenWordTips}
                className="px-2.5 py-1.5 rounded-lg hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <BookMarked className="w-3.5 h-3.5 text-[#9E7B34] dark:text-[#E4C988]" />
                <span>配信メモ</span>
              </button>
            )}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenProfile}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-100/90 dark:bg-purple-900/50 border border-[#C9A45C]/50 text-[11px] font-mono font-extrabold text-purple-900 dark:text-[#F4E6C8] hover:bg-purple-200/70 dark:hover:bg-purple-800/60 transition cursor-pointer whitespace-nowrap"
              title="プロフィール・戦績"
            >
              <span>Lv.{rankInfo.level}</span>
            </button>
            {onOpenQuickSearch && (
              <button
                type="button"
                onClick={onOpenQuickSearch}
                className="p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition cursor-pointer"
                aria-label="単語を検索"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition cursor-pointer"
              aria-label="テーマを切り替え"
            >
              {theme === 'dark' ? (
                <Sun className="w-[18px] h-[18px] text-amber-300" />
              ) : (
                <Moon className="w-[18px] h-[18px]" />
              )}
            </button>
            <button
              type="button"
              onClick={openMenu}
              className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 rounded-xl border border-[#C9A45C]/50 bg-white/85 dark:bg-[#1B132C]/90 hover:bg-purple-50 dark:hover:bg-[#261A3E] text-xs font-bold text-[#241738] dark:text-[#F5F0FF] shadow-xs transition cursor-pointer whitespace-nowrap"
              aria-label="メニューを開く"
            >
              <Menu className="w-4 h-4" />
              <span className="hidden sm:inline">メニュー</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 space-y-5 sm:space-y-8 pb-14">
        {/* Optional Admin Notice Banner */}
        {noticeText && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/85 dark:bg-[#1A122B]/85 border border-[#C9A45C]/45 shadow-xs text-xs text-[#3E2D5C] dark:text-purple-100">
            <Bell className="w-3.5 h-3.5 text-[#A97F2E] dark:text-amber-300 shrink-0" />
            <p className="leading-snug line-clamp-2">{noticeText}</p>
          </div>
        )}

        {/* Framed Hero Painting Banner (School of Athens) */}
        <section className="relative rounded-3xl overflow-hidden border-2 border-[#C9A45C]/55 dark:border-[#C9A45C]/40 shadow-xl bg-[#241738]">
          <img
            src={academyPainting}
            alt="アテナイの学堂"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55 dark:opacity-45"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#1A102E]/92 via-[#241738]/78 to-[#1A102E]/45"
          />
          <RpgArcaneRing className="hidden md:flex absolute -right-14 -bottom-16 opacity-65" />

          <div className="relative z-10 p-5 sm:p-9 lg:p-11 flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6">
            <div className="space-y-3 sm:space-y-4 max-w-xl">
              <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-full bg-black/35 border border-[#C9A45C]/55 text-[10px] sm:text-[11px] font-mono font-bold tracking-[0.14em] sm:tracking-[0.18em] uppercase text-[#F4E6C8] whitespace-nowrap">
                <span>LEAPEST</span>
                <span className="opacity-50">•</span>
                <span>必修 {words.length.toLocaleString()}語</span>
              </div>
              <h1 className="text-[22px] sm:text-4xl font-black tracking-tight leading-tight text-white drop-shadow-sm">
                言葉を磨き、確かな記憶へ。
              </h1>
              <p className="hidden sm:block text-sm text-purple-100/90 leading-relaxed">
                1/100秒精密タイマー・4線罫線手書きノート・クエスト演習・配信メモをひとつに集約した英語学習スタジオ。
              </p>

              {/* Clean Mobile CTA Grid */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 pt-0.5 sm:pt-1">
                <button
                  type="button"
                  onClick={onStart}
                  className="px-3.5 sm:px-6 py-2.5 sm:py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 border border-[#E4C988]/50 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 shadow-lg transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" />
                  <span className="sm:hidden">タイマー学習</span>
                  <span className="hidden sm:inline">タイマー学習をはじめる</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenQuiz}
                  className="px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-[#E4C988]/45 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition cursor-pointer whitespace-nowrap"
                >
                  <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>クエスト</span>
                </button>
                {onOpenNotebook && (
                  <button
                    type="button"
                    onClick={onOpenNotebook}
                    className="hidden sm:flex px-4 py-3 rounded-2xl bg-black/30 hover:bg-black/45 border border-white/25 text-purple-100 text-sm font-bold items-center gap-2 transition cursor-pointer whitespace-nowrap"
                  >
                    <NotebookPen className="w-4 h-4" />
                    <span>手書きノート</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Hero Compact Status Pills */}
            <div className="flex flex-wrap lg:flex-col items-center lg:items-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl sm:rounded-2xl bg-black/40 hover:bg-black/55 backdrop-blur-xs border border-amber-400/50 text-amber-200 text-xs font-extrabold transition cursor-pointer whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                <span className="tabular-nums">連続 {streakInfo.currentStreak}日</span>
                <span className="hidden sm:inline text-[10px] text-amber-100/75">ランキング →</span>
              </button>

              <button
                type="button"
                onClick={onOpenExamCountdown}
                className="flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl sm:rounded-2xl bg-black/35 hover:bg-black/50 backdrop-blur-xs border border-[#C9A45C]/45 text-[#F4E6C8] text-xs font-bold transition cursor-pointer whitespace-nowrap"
              >
                <CalendarClock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#E4C988] shrink-0" />
                <span className="tabular-nums truncate max-w-[160px] sm:max-w-none">
                  {examGoal && examDaysLeft !== null
                    ? `${examGoal.title} あと${examDaysLeft}日`
                    : '試験日を設定'}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Chronicle Card: Heraldic Crest + XP + Live Streak 7-Day Stamps */}
        <section className="rounded-3xl bg-white/90 dark:bg-[#19112A]/90 backdrop-blur-xs border border-[#C9A45C]/40 dark:border-[#C9A45C]/30 shadow-md p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex flex-col md:flex-row md:items-center gap-4 sm:gap-5">
            <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
              <RpgHeraldicCrest level={rankInfo.level} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-mono font-extrabold uppercase tracking-[0.18em] text-[#8C6D32] dark:text-[#E4C988] shrink-0">
                    Lv.{rankInfo.level}
                  </span>
                  <span className="text-sm sm:text-base font-black text-[#241738] dark:text-white truncate">
                    {rankInfo.title}
                  </span>
                </div>
                <div className="h-2 sm:h-2.5 rounded-full bg-purple-100 dark:bg-purple-950 overflow-hidden border border-purple-200/70 dark:border-purple-800/60">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] via-violet-500 to-[#C9A45C] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(4, rankInfo.progressPct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#6E5B8C] dark:text-purple-300/85 tabular-nums whitespace-nowrap">
                  <span>{(profile.xp || 0).toLocaleString()} XP</span>
                  <span>次Lvまで {xpToNext.toLocaleString()} XP</span>
                </div>
              </div>
            </div>

            {/* Key Metrics Grid */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5 md:w-[430px] shrink-0">
              <div className="rounded-xl sm:rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-purple-200/70 dark:border-purple-800/50 px-1.5 sm:px-3 py-2 text-center">
                <div className="text-[10px] font-bold text-[#7A6699] dark:text-purple-300/80 whitespace-nowrap">
                  暗記
                </div>
                <div className="text-sm sm:text-lg font-black text-[#241738] dark:text-white tabular-nums leading-tight mt-0.5 whitespace-nowrap">
                  {masteryPct}<span className="text-[10px] sm:text-xs font-bold ml-0.5">%</span>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="rounded-xl sm:rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/50 px-1.5 sm:px-3 py-2 text-center hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition cursor-pointer"
              >
                <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                  連続
                </div>
                <div className="text-sm sm:text-lg font-black text-amber-900 dark:text-amber-100 tabular-nums leading-tight mt-0.5 whitespace-nowrap">
                  {streakInfo.currentStreak}<span className="text-[10px] sm:text-xs font-bold ml-0.5">日</span>
                </div>
              </button>
              <div className="rounded-xl sm:rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-purple-200/70 dark:border-purple-800/50 px-1.5 sm:px-3 py-2 text-center">
                <div className="text-[10px] font-bold text-[#7A6699] dark:text-purple-300/80 whitespace-nowrap">
                  合計
                </div>
                <div className="text-xs sm:text-base font-black text-[#241738] dark:text-white tabular-nums leading-tight mt-1 whitespace-nowrap">
                  {formatDurationShort(profile.totalStudySeconds || 0)}
                </div>
              </div>
              <div className="rounded-xl sm:rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-purple-200/70 dark:border-purple-800/50 px-1.5 sm:px-3 py-2 text-center">
                <div className="text-[10px] font-bold text-[#7A6699] dark:text-purple-300/80 whitespace-nowrap">
                  要復習
                </div>
                <div className="text-sm sm:text-lg font-black text-[#241738] dark:text-white tabular-nums leading-tight mt-0.5 whitespace-nowrap">
                  {weakWordsCount.toLocaleString()}<span className="hidden sm:inline text-xs font-bold ml-0.5">語</span>
                </div>
              </div>
            </div>
          </div>

          {/* 連続学習記録 7日間スタンプバー */}
          <div className="pt-3 sm:pt-4 border-t border-[#C9A45C]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center justify-between sm:justify-start gap-x-3 text-xs">
              <div className="flex items-center gap-1.5 font-extrabold text-[#241738] dark:text-white whitespace-nowrap">
                <Flame className="w-4 h-4 text-amber-500 shrink-0" />
                <span>連続記録</span>
                <span className="text-amber-700 dark:text-amber-300 tabular-nums">
                  {streakInfo.currentStreak}日
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#7A6699] dark:text-purple-300/80 tabular-nums whitespace-nowrap">
                最長 {streakInfo.longestStreak}日 · 累計 {streakInfo.totalActiveDays}日
              </span>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2">
              <div className="flex items-center gap-1 sm:gap-1.5" aria-label="直近7日間の学習スタンプ">
                {streakInfo.last7Days.map(day => (
                  <div
                    key={day.dateKey}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-extrabold border transition ${
                      day.active
                        ? 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-500 text-white shadow-xs'
                        : day.isToday
                        ? 'bg-purple-50 dark:bg-purple-900/30 border-amber-400 text-[#6E5B8C] dark:text-purple-200 border-dashed'
                        : 'bg-[#F5F0FA] dark:bg-[#24193B] border-purple-200/70 dark:border-purple-800/50 text-[#9A88B5] dark:text-purple-400/70'
                    }`}
                    title={`${day.dateKey}${day.active ? ' 学習済' : ''}`}
                  >
                    {day.label}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="px-2.5 py-1.5 rounded-lg bg-purple-100/80 dark:bg-purple-900/50 hover:bg-purple-200/80 dark:hover:bg-purple-800/60 text-[11px] font-bold text-purple-800 dark:text-purple-200 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>順位</span>
              </button>
            </div>
          </div>

          {/* 今日のミニ目標 (3 compact quiet goals, single surface layer) */}
          <div className="pt-3 sm:pt-4 border-t border-[#C9A45C]/20 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-[#241738] dark:text-white whitespace-nowrap">
                今日のミニ目標
              </span>
              <span className="text-[11px] font-semibold text-[#7A6699] dark:text-purple-300/80 tabular-nums whitespace-nowrap">
                {dailyMissions.filter(m => m.done).length} / {dailyMissions.length} 達成
                {dailyState.allClearBonusClaimed
                  ? ` · 全達成+${DAILY_ALL_CLEAR_BONUS_XP}XP済`
                  : ` · 全達成で+${DAILY_ALL_CLEAR_BONUS_XP}XP`}
                {dailyState.sprintBestScore > 0
                  ? ` · 60秒自己ベスト ${dailyState.sprintBestScore.toLocaleString()}pt`
                  : ''}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {dailyMissions.map(m => {
                const pct = Math.min(100, Math.round((m.current / m.target) * 100));
                const onClickGoal =
                  m.id === 'handwriting' && onOpenNotebook ? onOpenNotebook : onOpenQuiz;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={onClickGoal}
                    className={`text-left px-3 py-2 rounded-xl border transition cursor-pointer space-y-1.5 ${
                      m.done
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300/70 dark:border-emerald-800/60'
                        : 'bg-[#FAF7FF] dark:bg-[#211638] border-purple-200/70 dark:border-purple-800/50 hover:border-purple-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold truncate flex items-center gap-1.5 ${
                          m.done
                            ? 'text-emerald-800 dark:text-emerald-200'
                            : 'text-[#241738] dark:text-purple-100'
                        }`}
                      >
                        {m.done && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                        <span className="truncate">{m.label}</span>
                      </span>
                      <span className="text-[11px] font-mono font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums shrink-0 whitespace-nowrap">
                        {m.done ? `+${m.rewardXp}XP` : `${m.current}/${m.target}`}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-purple-100 dark:bg-purple-950 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          m.done
                            ? 'bg-emerald-500'
                            : 'bg-gradient-to-r from-purple-500 to-violet-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Compact Quick Action Strip (4 neat columns on both mobile & desktop) */}
        <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 sm:gap-2 px-2 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-white/85 dark:bg-[#19112A]/85 border border-[#C9A45C]/35 hover:border-[#C9A45C] transition cursor-pointer shadow-xs"
          >
            <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2.5 min-w-0">
              <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="text-[11px] sm:text-sm font-extrabold whitespace-nowrap">ランキング</span>
            </div>
            <ChevronRight className="hidden sm:block w-4 h-4 text-[#A492C0] shrink-0" />
          </button>
          <button
            type="button"
            onClick={onOpenDashboard}
            className="flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 sm:gap-2 px-2 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-white/85 dark:bg-[#19112A]/85 border border-[#C9A45C]/35 hover:border-[#C9A45C] transition cursor-pointer shadow-xs"
          >
            <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2.5 min-w-0">
              <BarChart3 className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
              <span className="text-[11px] sm:text-sm font-extrabold whitespace-nowrap">
                <span className="sm:hidden">統計</span>
                <span className="hidden sm:inline">統計ダッシュボード</span>
              </span>
            </div>
            <ChevronRight className="hidden sm:block w-4 h-4 text-[#A492C0] shrink-0" />
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 sm:gap-2 px-2 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-white/85 dark:bg-[#19112A]/85 border border-[#C9A45C]/35 hover:border-[#C9A45C] transition cursor-pointer shadow-xs"
          >
            <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2.5 min-w-0">
              <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-300 shrink-0" />
              <span className="text-[11px] sm:text-sm font-extrabold whitespace-nowrap">
                <span className="sm:hidden">履歴</span>
                <span className="hidden sm:inline">学習履歴</span>
              </span>
            </div>
            <ChevronRight className="hidden sm:block w-4 h-4 text-[#A492C0] shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => onOpenSettings('appearance')}
            className="flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 sm:gap-2 px-2 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-white/85 dark:bg-[#19112A]/85 border border-[#C9A45C]/35 hover:border-[#C9A45C] transition cursor-pointer shadow-xs"
          >
            <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2.5 min-w-0">
              <Settings className="w-4 h-4 text-[#6E5B8C] dark:text-purple-300 shrink-0" />
              <span className="text-[11px] sm:text-sm font-extrabold whitespace-nowrap">
                <span className="sm:hidden">設定</span>
                <span className="hidden sm:inline">設定・表示</span>
              </span>
            </div>
            <ChevronRight className="hidden sm:block w-4 h-4 text-[#A492C0] shrink-0" />
          </button>
        </div>

        {/* Main Decks Section (2x2 clean grid on mobile) */}
        <section className="space-y-3 sm:space-y-4">
          <RpgClassicalDivider label="Grimoire Decks" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={onOpenWordbook}
              className="group rounded-2xl sm:rounded-3xl bg-white/92 dark:bg-[#19112A]/92 border border-[#C9A45C]/40 hover:border-purple-500 p-3.5 sm:p-5 text-left shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3 sm:gap-4 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center border border-purple-200 dark:border-purple-700/50">
                  <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-[#A492C0] group-hover:translate-x-0.5 transition-transform" />
              </div>
              <div className="space-y-1.5">
                <div className="text-sm sm:text-base font-black text-[#241738] dark:text-white whitespace-nowrap">
                  英単語
                </div>
                <div className="text-[11px] sm:text-xs font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums whitespace-nowrap">
                  {masteredIds.size.toLocaleString()} / {words.length.toLocaleString()}
                </div>
                <div className="h-1.5 rounded-full bg-purple-100 dark:bg-purple-950 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-purple-600 dark:bg-purple-400"
                    style={{ width: `${masteryPct}%` }}
                  />
                </div>
              </div>
            </button>

            {onOpenIdioms && (
              <button
                type="button"
                onClick={onOpenIdioms}
                className="group rounded-2xl sm:rounded-3xl bg-white/92 dark:bg-[#19112A]/92 border border-[#C9A45C]/40 hover:border-amber-500 p-3.5 sm:p-5 text-left shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3 sm:gap-4 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center border border-amber-200 dark:border-amber-700/50">
                    <Zap className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A492C0] group-hover:translate-x-0.5 transition-transform" />
                </div>
                <div className="space-y-1.5">
                  <div className="text-sm sm:text-base font-black text-[#241738] dark:text-white whitespace-nowrap">
                    英熟語
                  </div>
                  <div className="text-[11px] sm:text-xs font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums whitespace-nowrap">
                    {idiomMasteredCount.toLocaleString()} / {idiomsCount.toLocaleString()}
                  </div>
                  <div className="h-1.5 rounded-full bg-amber-100 dark:bg-amber-950 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{
                        width: `${idiomsCount > 0 ? Math.round((idiomMasteredCount / idiomsCount) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              </button>
            )}

            {onOpenSyntax && (
              <button
                type="button"
                onClick={onOpenSyntax}
                className="group rounded-2xl sm:rounded-3xl bg-white/92 dark:bg-[#19112A]/92 border border-[#C9A45C]/40 hover:border-indigo-500 p-3.5 sm:p-5 text-left shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3 sm:gap-4 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 flex items-center justify-center border border-indigo-200 dark:border-indigo-700/50">
                    <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A492C0] group-hover:translate-x-0.5 transition-transform" />
                </div>
                <div className="space-y-1.5">
                  <div className="text-sm sm:text-base font-black text-[#241738] dark:text-white whitespace-nowrap">
                    英語構文
                  </div>
                  <div className="text-[11px] sm:text-xs font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums whitespace-nowrap">
                    {syntaxMasteredCount.toLocaleString()} / {syntaxCount.toLocaleString()}
                  </div>
                  <div className="h-1.5 rounded-full bg-indigo-100 dark:bg-indigo-950 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{
                        width: `${syntaxCount > 0 ? Math.round((syntaxMasteredCount / syntaxCount) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              </button>
            )}

            {onOpenGrammar && (
              <button
                type="button"
                onClick={onOpenGrammar}
                className="group rounded-2xl sm:rounded-3xl bg-white/92 dark:bg-[#19112A]/92 border border-[#C9A45C]/40 hover:border-emerald-500 p-3.5 sm:p-5 text-left shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3 sm:gap-4 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center border border-emerald-200 dark:border-emerald-700/50">
                    <BookOpenCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A492C0] group-hover:translate-x-0.5 transition-transform" />
                </div>
                <div className="space-y-1.5">
                  <div className="text-sm sm:text-base font-black text-[#241738] dark:text-white whitespace-nowrap">
                    論表例文
                  </div>
                  <div className="text-[11px] sm:text-xs font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums whitespace-nowrap">
                    {grammarCount.toLocaleString()} 文
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                    音声・暗記対応
                  </div>
                </div>
              </button>
            )}
          </div>
        </section>

        {/* Training Section (2-col clean grid on mobile) */}
        <section className="space-y-3 sm:space-y-4">
          <RpgClassicalDivider label="Training Hall" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={onStart}
              className="group rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-purple-200/80 dark:border-purple-800/60 hover:border-purple-500 p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3.5 transition shadow-xs cursor-pointer"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                <Play className="w-4 h-4 fill-current" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white whitespace-nowrap truncate">
                  タイマー学習
                </div>
                <div className="hidden sm:block text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                  一定テンポで反復暗記
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenQuiz}
              className="group rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-purple-200/80 dark:border-purple-800/60 hover:border-fuchsia-500 p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3.5 transition shadow-xs cursor-pointer"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-fuchsia-100 dark:bg-fuchsia-900/40 text-fuchsia-700 dark:text-fuchsia-300 flex items-center justify-center shrink-0">
                <Gamepad2 className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white whitespace-nowrap truncate">
                  クエスト
                </div>
                <div className="hidden sm:block text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                  4択・ペアマッチ・手書き
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenExam}
              className="group rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-purple-200/80 dark:border-purple-800/60 hover:border-amber-500 p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3.5 transition shadow-xs cursor-pointer"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white whitespace-nowrap truncate">
                  本番模試
                </div>
                <div className="hidden sm:block text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                  範囲指定テストで実力確認
                </div>
              </div>
            </button>

            {onOpenNotebook && (
              <button
                type="button"
                onClick={onOpenNotebook}
                className="group rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-purple-200/80 dark:border-purple-800/60 hover:border-violet-500 p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3.5 transition shadow-xs cursor-pointer"
              >
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <NotebookPen className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white whitespace-nowrap truncate">
                    手書きノート
                  </div>
                  <div className="hidden sm:block text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                    4線罫線で書いて定着
                  </div>
                </div>
              </button>
            )}

            {onOpenSpeedReview && (
              <button
                type="button"
                onClick={onOpenSpeedReview}
                className="group rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-purple-200/80 dark:border-purple-800/60 hover:border-sky-500 p-3 sm:p-4 text-left flex items-center gap-3 transition shadow-xs cursor-pointer col-span-2 lg:col-span-4"
              >
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white whitespace-nowrap">
                    10問スピード復習
                  </div>
                  <div className="text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                    スキマ時間でサクッと復習・連続記録もキープ
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#A492C0] shrink-0" />
              </button>
            )}
          </div>
        </section>

        {/* Reference Library Section (compact 2-col grid on mobile) */}
        <section className="space-y-3 sm:space-y-4">
          <RpgClassicalDivider label="Reference Library" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            {onOpenEtymology && (
              <button
                type="button"
                onClick={onOpenEtymology}
                className="rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-[#C9A45C]/30 hover:border-[#C9A45C] p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3 transition shadow-xs cursor-pointer"
              >
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F4E6C8]/60 dark:bg-amber-900/30 text-[#8C6D32] dark:text-[#E4C988] flex items-center justify-center shrink-0">
                  <Puzzle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                    <span className="sm:hidden">語源・接辞</span>
                    <span className="hidden sm:inline">語源・接辞一覧</span>
                  </div>
                  <div className="hidden sm:block text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                    接頭辞・語根・接尾辞
                  </div>
                </div>
              </button>
            )}
            {onOpenConfusable && (
              <button
                type="button"
                onClick={onOpenConfusable}
                className="rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-[#C9A45C]/30 hover:border-[#C9A45C] p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3 transition shadow-xs cursor-pointer"
              >
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F4E6C8]/60 dark:bg-amber-900/30 text-[#8C6D32] dark:text-[#E4C988] flex items-center justify-center shrink-0">
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                    <span className="sm:hidden">似た単語</span>
                    <span className="hidden sm:inline">似た単語の比較帳</span>
                  </div>
                  <div className="hidden sm:block text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                    紛らわしい語を整理
                  </div>
                </div>
              </button>
            )}
            {onOpenIrregularVerbs && (
              <button
                type="button"
                onClick={onOpenIrregularVerbs}
                className="rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-[#C9A45C]/30 hover:border-[#C9A45C] p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3 transition shadow-xs cursor-pointer"
              >
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F4E6C8]/60 dark:bg-amber-900/30 text-[#8C6D32] dark:text-[#E4C988] flex items-center justify-center shrink-0">
                  <Table2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                    <span className="sm:hidden">不規則動詞</span>
                    <span className="hidden sm:inline">不規則動詞 活用表</span>
                  </div>
                  <div className="hidden sm:block text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                    原形・過去・過去分詞
                  </div>
                </div>
              </button>
            )}
            {onOpenPronouns && (
              <button
                type="button"
                onClick={onOpenPronouns}
                className="rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-[#C9A45C]/30 hover:border-[#C9A45C] p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3 transition shadow-xs cursor-pointer"
              >
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F4E6C8]/60 dark:bg-amber-900/30 text-[#8C6D32] dark:text-[#E4C988] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                    <span className="sm:hidden">人称代名詞</span>
                    <span className="hidden sm:inline">人称代名詞 一覧表</span>
                  </div>
                  <div className="hidden sm:block text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                    主格・所有格・目的格
                  </div>
                </div>
              </button>
            )}
          </div>
        </section>

        {/* Compact Published Word Tips Strip (Admin -> Learners) */}
        {onOpenWordTips && (
          <section className="rounded-3xl bg-white/90 dark:bg-[#19112A]/90 border border-[#C9A45C]/40 shadow-sm p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2 pb-2.5 sm:pb-3 border-b border-[#C9A45C]/25">
              <div className="flex items-center gap-2 min-w-0">
                <BookMarked className="w-4 h-4 text-[#9E7B34] dark:text-[#E4C988] shrink-0" />
                <h2 className="text-sm sm:text-base font-black text-[#241738] dark:text-white truncate">
                  配信メモ・覚え方
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenWordTips}
                className="text-xs font-bold text-[#6E5B8C] dark:text-purple-300 hover:text-[#241738] dark:hover:text-white flex items-center gap-0.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>すべて</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {latestTips.length === 0 ? (
              <p className="text-xs text-[#7A6699] dark:text-purple-300/80 py-4 text-center">
                まだ配信された覚え方はありません。
              </p>
            ) : (
              <div className="divide-y divide-purple-100 dark:divide-purple-900/50">
                {latestTips.map(item => (
                  <div key={item.id} className="py-2.5 sm:py-3 flex items-start justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={onOpenWordTips}
                      className="min-w-0 flex-1 text-left space-y-0.5 sm:space-y-1 cursor-pointer group"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {item.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}
                        <span className="text-sm font-black text-[#241738] dark:text-white group-hover:text-purple-700 dark:group-hover:text-purple-300 transition">
                          {item.word}
                        </span>
                        <span className="text-xs font-bold text-[#5D4B7A] dark:text-purple-200/85">
                          {item.meaning}
                        </span>
                        <span className="hidden sm:inline text-[11px] text-[#8E7BAA] dark:text-purple-400/75">
                          {WORD_TIP_CATEGORY_LABELS[item.category]}
                        </span>
                      </div>
                      <p className="text-xs text-[#554272] dark:text-purple-200/80 line-clamp-1 sm:line-clamp-2 leading-relaxed">
                        {item.tip}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => speakWord(item.word)}
                      className="p-1.5 rounded-lg text-[#6E5B8C] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer shrink-0"
                      aria-label={`${item.word}の発音を再生`}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Quiet Footer Utility Row */}
        {onSyncSheet && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={onSyncSheet}
              disabled={isSyncingSheet}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold text-[#7A6699] dark:text-purple-300/75 hover:text-[#241738] dark:hover:text-white hover:bg-purple-100/60 dark:hover:bg-purple-900/40 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              <span>{isSyncingSheet ? '同期中...' : '単語データを再同期'}</span>
            </button>
          </div>
        )}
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
          onOpenNotebook={onOpenNotebook}
          onOpenWordTips={onOpenWordTips}
          onOpenQuiz={onOpenQuiz}
          onOpenExam={onOpenExam}
          onOpenProfile={onOpenProfile}
          onOpenExamCountdown={onOpenExamCountdown}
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
