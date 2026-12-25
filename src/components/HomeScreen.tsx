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
  CalendarClock,
  RefreshCw,
  Target,
  FileText,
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
import { HamburgerMenuDrawer } from './HamburgerMenuDrawer';
import { HomeCalendarWidget } from './HomeCalendarWidget';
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
  const profile = useMemo(() => getUserProfile(), [words, masteredIds.size, masteryVersion]);
  const streakInfo = useMemo(() => getLiveStreakInfo(), [words, masteredIds.size, masteryVersion]);
  const rankInfo = getLearnerRankInfo(profile.xp || 0);
  const noticeText = getSystemNotice();
  const examDaysLeft = examGoal ? getDaysUntilExam(examGoal.targetDate) : null;

  const masteryPct = words.length > 0 ? Math.round((masteredIds.size / words.length) * 100) : 0;
  const unmemorizedCount = Math.max(0, words.length - masteredIds.size);
  const dailyExamWords =
    examGoal && examDaysLeft !== null && examDaysLeft >= 0 && unmemorizedCount > 0
      ? Math.ceil(unmemorizedCount / Math.max(1, examDaysLeft))
      : null;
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
      <header className="sticky top-0 z-30 bg-purple-50/92 dark:bg-purple-950/92 backdrop-blur-md border-b border-purple-200/80 dark:border-purple-800/50">
        <div className="max-w-6xl mx-auto px-3.5 md:px-6 h-12 md:h-16 flex items-center justify-between gap-2 md:gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2 md:gap-2.5 shrink-0 cursor-pointer min-h-[40px]"
          >
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest"
              className="w-7 h-7 md:w-9 md:h-9 rounded-xl object-cover border border-purple-300/80 dark:border-purple-700/70 shadow-xs"
            />
            <div className="text-left leading-tight">
              <div className="text-base md:text-lg font-black tracking-tight text-[#241738] dark:text-white whitespace-nowrap">
                Leapest
              </div>
              <div className="hidden md:block text-[9px] font-mono font-bold tracking-[0.18em] uppercase text-purple-700 dark:text-purple-300">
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
            {onOpenTextbook && (
              <button
                type="button"
                onClick={onOpenTextbook}
                className="px-2.5 py-1.5 rounded-lg hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                <span>教科書</span>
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
          <div className="flex items-center gap-1 md:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenProfile}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-100/90 dark:bg-purple-900/50 border border-purple-300/70 dark:border-purple-700/60 text-[11px] font-mono font-extrabold text-purple-800 dark:text-purple-100 hover:bg-purple-200/70 dark:hover:bg-purple-800/60 transition cursor-pointer whitespace-nowrap"
              title="プロフィール・戦績"
            >
              <span>Lv.{rankInfo.level}</span>
            </button>
            {onOpenQuickSearch && (
              <button
                type="button"
                onClick={onOpenQuickSearch}
                className="min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 flex items-center justify-center p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition cursor-pointer"
                aria-label="単語を検索"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 flex items-center justify-center p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition cursor-pointer"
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
              className="flex items-center justify-center gap-1.5 min-w-[44px] min-h-[40px] px-2.5 md:px-3 py-1.5 md:py-2 rounded-xl border border-purple-300/80 dark:border-purple-700/70 bg-white/90 dark:bg-purple-900/50 hover:bg-purple-100/70 dark:hover:bg-purple-800/70 text-xs font-bold text-[#241738] dark:text-[#F5F0FF] shadow-xs transition cursor-pointer whitespace-nowrap"
              aria-label="メニューを開く"
            >
              <Menu className="w-4 h-4" />
              <span className="hidden md:inline">メニュー</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-3.5 md:px-6 py-3.5 md:py-8 space-y-4 md:space-y-8 pb-6 md:pb-14">
        {/* Optional Admin Notice Banner */}
        {noticeText && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/85 dark:bg-[#1A122B]/85 border border-[#C9A45C]/45 shadow-xs text-xs text-[#3E2D5C] dark:text-purple-100">
            <Bell className="w-3.5 h-3.5 text-[#A97F2E] dark:text-amber-300 shrink-0" />
            <p className="leading-snug line-clamp-2">{noticeText}</p>
          </div>
        )}

        {/* Smartphone-Only Focused Home Layout (< 768px) */}
        <div className="md:hidden space-y-4">
          {/* 1. Primary Action Hero (Clear #1 & #2 Entry Points) */}
          <section className="relative rounded-2xl overflow-hidden border border-purple-300/70 dark:border-purple-700/60 shadow-lg bg-purple-950 p-4 space-y-3.5">
            <img
              src={academyPainting}
              alt="アテナイの学堂"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-40 dark:opacity-35"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-purple-950/94 via-purple-900/84 to-purple-950/75"
            />

            <div className="relative z-10 space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-purple-100/90 tabular-nums whitespace-nowrap">
                <span>必修 {words.length.toLocaleString()}語</span>
                <span aria-hidden="true">·</span>
                <span>暗記 {masteryPct}%</span>
                <span aria-hidden="true">·</span>
                <span>連続 {streakInfo.currentStreak}日</span>
              </div>

              <h1 className="text-xl font-black tracking-tight leading-snug text-white text-balance">
                言葉を磨き、確かな記憶へ。
              </h1>

              {examGoal && examDaysLeft !== null && examDaysLeft >= 0 && (
                <button
                  type="button"
                  onClick={onOpenExamCountdown}
                  className="w-full flex items-center justify-between gap-2 text-left text-xs text-purple-100 hover:text-white transition cursor-pointer py-1"
                >
                  <span className="truncate font-bold">
                    {examGoal.title} あと{examDaysLeft}日
                    {dailyExamWords !== null ? ` · 1日約${dailyExamWords.toLocaleString()}語` : ''}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-80" />
                </button>
              )}

              <div className="space-y-2 pt-0.5">
                <button
                  type="button"
                  onClick={onStart}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-purple-700 hover:bg-purple-600 active:scale-[0.99] border border-purple-400/50 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>タイマー学習をはじめる</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onOpenQuiz}
                    className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white/15 active:bg-white/25 backdrop-blur-xs border border-white/30 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Gamepad2 className="w-4 h-4 shrink-0" />
                    <span>クエスト演習</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSpeedReview || onOpenWordbook}
                    className="min-h-[44px] px-3 py-2.5 rounded-xl bg-black/25 active:bg-black/40 border border-white/25 text-purple-100 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    {onOpenSpeedReview ? (
                      <>
                        <Zap className="w-4 h-4 text-purple-200 shrink-0" />
                        <span>10問復習</span>
                      </>
                    ) : (
                      <>
                        <BookOpen className="w-4 h-4 shrink-0" />
                        <span>英単語帳</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Purpose-Driven Navigation List (Zero Redundancy, Thumb-Friendly) */}
          <section className="space-y-2">
            <h2 className="text-xs font-extrabold text-[#6E5B8C] dark:text-purple-300 px-1">
              学習メニュー
            </h2>
            <div className="rounded-2xl bg-white/95 dark:bg-[#19112A]/95 border border-purple-200/75 dark:border-purple-800/60 divide-y divide-purple-100 dark:divide-purple-900/50 overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={onOpenWordbook}
                className="w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left hover:bg-purple-50/70 dark:hover:bg-[#23183A]/60 transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-black text-[#241738] dark:text-white">
                    英単語帳
                  </div>
                  <div className="text-[11px] font-semibold text-[#6E5B8C] dark:text-purple-300/85 tabular-nums truncate">
                    {masteredIds.size.toLocaleString()} / {words.length.toLocaleString()} 暗記 · 要復習 {weakWordsCount}語
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#A492C0] shrink-0" />
              </button>

              {onOpenNotebook && (
                <button
                  type="button"
                  onClick={onOpenNotebook}
                  className="w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left hover:bg-purple-50/70 dark:hover:bg-[#23183A]/60 transition cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-full bg-violet-100 dark:bg-violet-900/45 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                    <NotebookPen className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-black text-[#241738] dark:text-white">
                      手書きノート
                    </div>
                    <div className="text-[11px] font-medium text-[#6E5B8C] dark:text-purple-300/85 truncate">
                      4線罫線で書いてスペル定着
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A492C0] shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={onOpenExam}
                className="w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left hover:bg-purple-50/70 dark:hover:bg-[#23183A]/60 transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-black text-[#241738] dark:text-white">
                    本番模試
                  </div>
                  <div className="text-[11px] font-medium text-[#6E5B8C] dark:text-purple-300/85 truncate">
                    範囲指定テストで実力を確認
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#A492C0] shrink-0" />
              </button>

              {onOpenCalendar && (
                <button
                  type="button"
                  onClick={onOpenCalendar}
                  className="w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left hover:bg-purple-50/70 dark:hover:bg-[#23183A]/60 transition cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-black text-[#241738] dark:text-white">
                      学校・学習カレンダー
                    </div>
                    <div className="text-[11px] font-medium text-[#6E5B8C] dark:text-purple-300/85 truncate">
                      テスト日程と学習予定を確認
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A492C0] shrink-0" />
                </button>
              )}

              {onOpenWordTips && (
                <button
                  type="button"
                  onClick={onOpenWordTips}
                  className="w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left hover:bg-purple-50/70 dark:hover:bg-[#23183A]/60 transition cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-full bg-[#F4E6C8]/75 dark:bg-amber-900/35 text-[#8C6D32] dark:text-[#E4C988] flex items-center justify-center shrink-0">
                    <BookMarked className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-black text-[#241738] dark:text-white">
                      配信メモ・覚え方
                    </div>
                    <div className="text-[11px] font-medium text-[#6E5B8C] dark:text-purple-300/85 truncate">
                      {latestTips.length > 0
                        ? `${latestTips[0].word}（${latestTips[0].meaning}）ほか${publishedTips.length}件`
                        : '覚え方のコツを確認'}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A492C0] shrink-0" />
                </button>
              )}
            </div>

            {/* Collapsible Extra Decks & Reference Library */}
            <div className="rounded-2xl bg-white/95 dark:bg-[#19112A]/95 border border-purple-200/75 dark:border-purple-800/60 overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={() => setIsMoreLibraryOpen(prev => !prev)}
                className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-purple-50/60 dark:hover:bg-[#23183A]/60 transition cursor-pointer"
                aria-expanded={isMoreLibraryOpen}
              >
                <div className="min-w-0">
                  <div className="text-sm font-black text-[#241738] dark:text-white">
                    その他の教材・資料室
                  </div>
                  <div className="text-[11px] font-medium text-[#6E5B8C] dark:text-purple-300/80 truncate">
                    英熟語・英語構文・論表例文・語源など
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[#6E5B8C] dark:text-purple-300 shrink-0 transition-transform duration-200 ${
                    isMoreLibraryOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isMoreLibraryOpen && (
                <div className="px-3.5 pb-3.5 pt-2 border-t border-purple-100 dark:border-purple-900/50 grid grid-cols-2 gap-2">
                  {onOpenIdioms && (
                    <button
                      type="button"
                      onClick={onOpenIdioms}
                      className="min-h-[44px] rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-amber-200/80 dark:border-amber-800/50 p-2.5 text-left flex items-center gap-2 transition cursor-pointer"
                    >
                      <Zap className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-black text-[#241738] dark:text-white truncate">
                          英熟語
                        </div>
                        <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
                          {idiomMasteredCount}/{idiomsCount}
                        </div>
                      </div>
                    </button>
                  )}
                  {onOpenSyntax && (
                    <button
                      type="button"
                      onClick={onOpenSyntax}
                      className="min-h-[44px] rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-indigo-200/80 dark:border-indigo-800/50 p-2.5 text-left flex items-center gap-2 transition cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-black text-[#241738] dark:text-white truncate">
                          英語構文
                        </div>
                        <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
                          {syntaxMasteredCount}/{syntaxCount}
                        </div>
                      </div>
                    </button>
                  )}
                  {onOpenGrammar && (
                    <button
                      type="button"
                      onClick={onOpenGrammar}
                      className="min-h-[44px] rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-emerald-200/80 dark:border-emerald-800/50 p-2.5 text-left flex items-center gap-2 transition cursor-pointer"
                    >
                      <BookOpenCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-black text-[#241738] dark:text-white truncate">
                          論表例文
                        </div>
                        <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
                          {grammarCount.toLocaleString()}文
                        </div>
                      </div>
                    </button>
                  )}
                  {onOpenEtymology && (
                    <button
                      type="button"
                      onClick={onOpenEtymology}
                      className="min-h-[44px] rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-[#C9A45C]/35 p-2.5 text-left flex items-center gap-2 transition cursor-pointer"
                    >
                      <Puzzle className="w-4 h-4 text-[#8C6D32] dark:text-[#E4C988] shrink-0" />
                      <div className="text-xs font-black text-[#241738] dark:text-white truncate">
                        語源・接辞
                      </div>
                    </button>
                  )}
                  {onOpenConfusable && (
                    <button
                      type="button"
                      onClick={onOpenConfusable}
                      className="min-h-[44px] rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-[#C9A45C]/35 p-2.5 text-left flex items-center gap-2 transition cursor-pointer"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-[#8C6D32] dark:text-[#E4C988] shrink-0" />
                      <div className="text-xs font-black text-[#241738] dark:text-white truncate">
                        似た単語
                      </div>
                    </button>
                  )}
                  {onOpenIrregularVerbs && (
                    <button
                      type="button"
                      onClick={onOpenIrregularVerbs}
                      className="min-h-[44px] rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-[#C9A45C]/35 p-2.5 text-left flex items-center gap-2 transition cursor-pointer"
                    >
                      <Table2 className="w-4 h-4 text-[#8C6D32] dark:text-[#E4C988] shrink-0" />
                      <div className="text-xs font-black text-[#241738] dark:text-white truncate">
                        不規則動詞
                      </div>
                    </button>
                  )}
                  {onOpenPronouns && (
                    <button
                      type="button"
                      onClick={onOpenPronouns}
                      className="min-h-[44px] rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-[#C9A45C]/35 p-2.5 text-left flex items-center gap-2 transition cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-[#8C6D32] dark:text-[#E4C988] shrink-0" />
                      <div className="text-xs font-black text-[#241738] dark:text-white truncate">
                        人称代名詞
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 3. Compact Learning Status Summary */}
          <section className="rounded-2xl bg-white/95 dark:bg-[#19112A]/95 border border-purple-200/75 dark:border-purple-800/60 p-4 space-y-3 shadow-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="text-xs font-black text-[#241738] dark:text-white truncate cursor-pointer text-left"
                >
                  Lv.{rankInfo.level} · {rankInfo.title}
                </button>
                <span className="text-[11px] font-semibold text-[#6E5B8C] dark:text-purple-300/85 tabular-nums shrink-0">
                  次まで {xpToNext.toLocaleString()} XP
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-purple-100 dark:bg-purple-950 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] via-violet-500 to-[#C9A45C]"
                  style={{ width: `${Math.min(100, Math.max(4, rankInfo.progressPct))}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-purple-100 dark:divide-purple-900/50 text-center tabular-nums py-0.5">
              <div className="px-1">
                <div className="text-[10px] font-bold text-[#7A6699] dark:text-purple-300/80">
                  暗記率
                </div>
                <div className="text-base font-black text-[#241738] dark:text-white mt-0.5">
                  {masteryPct}%
                </div>
              </div>
              <div className="px-1">
                <div className="text-[10px] font-bold text-[#7A6699] dark:text-purple-300/80">
                  累計時間
                </div>
                <div className="text-sm font-black text-[#241738] dark:text-white mt-1">
                  {formatDurationShort(profile.totalStudySeconds || 0)}
                </div>
              </div>
              <div className="px-1">
                <div className="text-[10px] font-bold text-[#7A6699] dark:text-purple-300/80">
                  最長連続
                </div>
                <div className="text-base font-black text-[#241738] dark:text-white mt-0.5">
                  {streakInfo.longestStreak}日
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-purple-100 dark:divide-purple-900/50 pt-2 border-t border-purple-100 dark:border-purple-900/50">
              <button
                type="button"
                onClick={onOpenDashboard}
                className="min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-bold text-[#4D3B6C] dark:text-purple-200 hover:text-purple-700 transition cursor-pointer whitespace-nowrap"
              >
                <BarChart3 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0" />
                <span>統計</span>
              </button>
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-bold text-[#4D3B6C] dark:text-purple-200 hover:text-purple-700 transition cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>ランキング</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenSettings('appearance')}
                className="min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-bold text-[#4D3B6C] dark:text-purple-200 hover:text-purple-700 transition cursor-pointer whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5 text-[#6E5B8C] dark:text-purple-300 shrink-0" />
                <span>設定</span>
              </button>
            </div>
          </section>
        </div>

        {/* Tablet & Desktop Full Academy Layout (>= 768px) */}
        <div className="hidden md:block space-y-8">
        {/* Framed Hero Painting Banner (School of Athens) */}
        <section className="relative rounded-3xl overflow-hidden border border-purple-300/80 dark:border-purple-700/60 shadow-xl bg-purple-950">
          <img
            src={academyPainting}
            alt="アテナイの学堂"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-45 dark:opacity-38"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-purple-950/94 via-purple-900/82 to-purple-950/55"
          />
          <RpgArcaneRing className="hidden md:flex absolute -right-14 -bottom-16 opacity-65" />

          <div className="relative z-10 p-5 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
            {/* Left ~2/3: Title, CTAs, and Compact Status Pills */}
            <div className="flex-1 min-w-0 lg:w-2/3 space-y-3 sm:space-y-4">
              <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-full bg-black/30 border border-purple-300/45 text-[10px] sm:text-[11px] font-mono font-bold tracking-[0.14em] sm:tracking-[0.18em] uppercase text-purple-100 whitespace-nowrap">
                <span>LEAPEST</span>
                <span className="opacity-50">•</span>
                <span>必修 {words.length.toLocaleString()}語</span>
              </div>
              <h1 className="text-[22px] sm:text-4xl font-black tracking-tight leading-tight text-white drop-shadow-sm">
                言葉を磨き、確かな記憶へ。
              </h1>
              <p className="hidden sm:block text-sm text-purple-100/90 leading-relaxed max-w-xl">
                1/100秒精密タイマー・4線罫線手書きノート・クエスト演習・配信メモをひとつに集約した英語学習スタジオ。
              </p>

              {/* Clean Mobile CTA Grid */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 pt-0.5 sm:pt-1">
                <button
                  type="button"
                  onClick={onStart}
                  className="px-3.5 sm:px-6 py-2.5 sm:py-3 rounded-2xl bg-purple-700 hover:bg-purple-600 border border-purple-300/50 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 shadow-lg transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" />
                  <span className="sm:hidden">タイマー学習</span>
                  <span className="hidden sm:inline">タイマー学習をはじめる</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenQuiz}
                  className="px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/35 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition cursor-pointer whitespace-nowrap"
                >
                  <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>クエスト</span>
                </button>
                {onOpenNotebook && (
                  <button
                    type="button"
                    onClick={onOpenNotebook}
                    className="hidden sm:flex px-4 py-3 rounded-2xl bg-black/25 hover:bg-black/40 border border-white/25 text-purple-100 text-sm font-bold items-center gap-2 transition cursor-pointer whitespace-nowrap"
                  >
                    <NotebookPen className="w-4 h-4" />
                    <span>手書きノート</span>
                  </button>
                )}
              </div>

              {/* Compact Status Pills */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onOpenLeaderboard}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/30 hover:bg-black/45 backdrop-blur-xs border border-purple-300/40 text-purple-100 text-xs font-extrabold transition cursor-pointer whitespace-nowrap"
                >
                  <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="tabular-nums">連続 {streakInfo.currentStreak}日</span>
                  <span className="hidden sm:inline text-[10px] text-purple-200/80">ランキング →</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenExamCountdown}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/30 hover:bg-black/45 backdrop-blur-xs border border-purple-300/40 text-purple-100 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                >
                  <CalendarClock className="w-3.5 h-3.5 text-purple-200 shrink-0" />
                  <span className="tabular-nums truncate max-w-[180px] sm:max-w-none">
                    {examGoal && examDaysLeft !== null
                      ? `${examGoal.title} あと${examDaysLeft}日`
                      : '試験日を設定'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right ~1/3: Compact Calendar Widget */}
            {onOpenCalendar && (
              <div className="w-full lg:w-1/3 lg:max-w-[310px] shrink-0">
                <HomeCalendarWidget
                  examGoal={examGoal}
                  totalWords={words.length}
                  masteredCount={masteredIds.size}
                  weakCount={weakWordsCount}
                  onOpenCalendar={onOpenCalendar}
                />
              </div>
            )}
          </div>
        </section>

        {/* Chronicle Card: Heraldic Crest + XP + Live Streak 7-Day Stamps */}
        <section className="rounded-3xl bg-white/92 dark:bg-[#19112A]/92 backdrop-blur-xs border border-purple-200/80 dark:border-purple-800/55 shadow-sm p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex flex-col md:flex-row md:items-center gap-4 sm:gap-5">
            <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
              <RpgHeraldicCrest level={rankInfo.level} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-mono font-extrabold uppercase tracking-[0.18em] text-purple-700 dark:text-purple-300 shrink-0">
                    Lv.{rankInfo.level}
                  </span>
                  <span className="text-sm sm:text-base font-black text-[#241738] dark:text-white truncate">
                    {rankInfo.title}
                  </span>
                </div>
                <div className="h-2 sm:h-2.5 rounded-full bg-purple-100 dark:bg-purple-950 overflow-hidden border border-purple-200/70 dark:border-purple-800/60">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-700 via-purple-600 to-purple-500 transition-all duration-300"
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
            </div>
          </div>
          {/* Compact Test Countdown Daily Target Strip */}
          {examGoal && examDaysLeft !== null && examDaysLeft >= 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-rose-50/90 via-purple-50/80 to-amber-50/80 dark:from-rose-950/40 dark:via-purple-950/40 dark:to-amber-950/30 border border-rose-300/60 dark:border-rose-700/50 px-3.5 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <Target className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0" />
                <div className="min-w-0 text-xs">
                  <span className="font-black text-[#241738] dark:text-white truncate">
                    {examGoal.title}
                  </span>
                  <span className="ml-1.5 font-extrabold text-rose-600 dark:text-rose-300 tabular-nums">
                    {examDaysLeft === 0 ? '今日' : `あと${examDaysLeft}日`}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {dailyExamWords !== null && (
                  <span className="text-[11px] font-extrabold text-purple-800 dark:text-purple-200 tabular-nums">
                    1日約 {dailyExamWords.toLocaleString()}語目安
                  </span>
                )}
                <button
                  type="button"
                  onClick={onStart}
                  className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                >
                  今すぐ学習
                </button>
              </div>
            </div>
          )}

          {/* Compact Utility Row (replaces separate duplicate Quick Action strip) */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-purple-200/70 dark:border-purple-800/50 hover:border-[#C9A45C] text-[11px] sm:text-xs font-extrabold text-[#3E2D5C] dark:text-purple-100 transition cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>順位</span>
            </button>
            <button
              type="button"
              onClick={onOpenDashboard}
              className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-purple-200/70 dark:border-purple-800/50 hover:border-[#C9A45C] text-[11px] sm:text-xs font-extrabold text-[#3E2D5C] dark:text-purple-100 transition cursor-pointer whitespace-nowrap"
            >
              <BarChart3 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0" />
              <span>統計</span>
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-purple-200/70 dark:border-purple-800/50 hover:border-[#C9A45C] text-[11px] sm:text-xs font-extrabold text-[#3E2D5C] dark:text-purple-100 transition cursor-pointer whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300 shrink-0" />
              <span>履歴</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSettings('appearance')}
              className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl bg-[#FAF7FF] dark:bg-[#211638] border border-purple-200/70 dark:border-purple-800/50 hover:border-[#C9A45C] text-[11px] sm:text-xs font-extrabold text-[#3E2D5C] dark:text-purple-100 transition cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 text-[#6E5B8C] dark:text-purple-300 shrink-0" />
              <span>設定</span>
            </button>
          </div>
        </section>

        {/* Focused Primary Study Menu */}
        <section className="space-y-3 sm:space-y-3.5">
          <RpgClassicalDivider label="Main Study" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={onOpenWordbook}
              className="group rounded-2xl sm:rounded-3xl bg-white/95 dark:bg-[#19112A]/95 border border-purple-200/85 dark:border-purple-800/60 hover:border-purple-600 p-3.5 sm:p-5 text-left shadow-sm hover:shadow-md transition flex flex-col justify-between gap-2.5 sm:gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center border border-purple-200 dark:border-purple-700/50">
                  <BookOpen className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-purple-400 group-hover:text-purple-700 group-hover:translate-x-0.5 transition" />
              </div>
              <div className="space-y-1.5">
                <div className="text-sm sm:text-base font-black text-[#241738] dark:text-white whitespace-nowrap">
                  英単語帳
                </div>
                <div className="text-[11px] sm:text-xs font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums whitespace-nowrap">
                  {masteredIds.size.toLocaleString()} / {words.length.toLocaleString()} 暗記
                </div>
                <div className="h-1.5 rounded-full bg-purple-100 dark:bg-purple-950 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-purple-700 dark:bg-purple-400"
                    style={{ width: `${masteryPct}%` }}
                  />
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onStart}
              className="group rounded-2xl sm:rounded-3xl bg-white/95 dark:bg-[#19112A]/95 border border-purple-200/85 dark:border-purple-800/60 hover:border-purple-600 p-3.5 sm:p-5 text-left shadow-sm hover:shadow-md transition flex flex-col justify-between gap-2.5 sm:gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-purple-700 dark:bg-purple-600 text-white flex items-center justify-center shadow-xs">
                  <Play className="w-5 h-5 fill-current" />
                </div>
                <ChevronRight className="w-4 h-4 text-purple-400 group-hover:text-purple-700 group-hover:translate-x-0.5 transition" />
              </div>
              <div className="space-y-1">
                <div className="text-sm sm:text-base font-black text-[#241738] dark:text-white whitespace-nowrap">
                  タイマー学習
                </div>
                <div className="text-[11px] sm:text-xs font-medium text-[#6E5B8C] dark:text-purple-300/90 leading-snug">
                  一定テンポで反復暗記
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenQuiz}
              className="group rounded-2xl sm:rounded-3xl bg-white/95 dark:bg-[#19112A]/95 border border-purple-200/85 dark:border-purple-800/60 hover:border-purple-600 p-3.5 sm:p-5 text-left shadow-sm hover:shadow-md transition flex flex-col justify-between gap-2.5 sm:gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center border border-purple-200 dark:border-purple-700/50">
                  <Gamepad2 className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-purple-400 group-hover:text-purple-700 group-hover:translate-x-0.5 transition" />
              </div>
              <div className="space-y-1">
                <div className="text-sm sm:text-base font-black text-[#241738] dark:text-white whitespace-nowrap">
                  クエスト
                </div>
                <div className="text-[11px] sm:text-xs font-medium text-[#6E5B8C] dark:text-purple-300/90 leading-snug">
                  4択・ペアマッチ・手書き
                </div>
              </div>
            </button>

            {onOpenNotebook && (
              <button
                type="button"
                onClick={onOpenNotebook}
                className="group rounded-2xl sm:rounded-3xl bg-white/95 dark:bg-[#19112A]/95 border border-purple-200/85 dark:border-purple-800/60 hover:border-purple-600 p-3.5 sm:p-5 text-left shadow-sm hover:shadow-md transition flex flex-col justify-between gap-2.5 sm:gap-3 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center border border-purple-200 dark:border-purple-700/50">
                    <NotebookPen className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-purple-400 group-hover:text-purple-700 group-hover:translate-x-0.5 transition" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm sm:text-base font-black text-[#241738] dark:text-white whitespace-nowrap">
                    手書きノート
                  </div>
                  <div className="text-[11px] sm:text-xs font-medium text-[#6E5B8C] dark:text-purple-300/90 leading-snug">
                    4線罫線で書いて定着
                  </div>
                </div>
              </button>
            )}
          </div>

          {/* Slim Secondary Challenge Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {onOpenTextbook && (
              <button
                type="button"
                onClick={onOpenTextbook}
                className="group rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-purple-200/80 dark:border-purple-800/60 hover:border-amber-500 px-4 py-3 text-left flex items-center gap-3 transition shadow-xs cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white whitespace-nowrap">
                    教科書リーダー
                  </div>
                  <div className="text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                    タップ詳細・音声・マーカー・訳
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#A492C0] shrink-0" />
              </button>
            )}

            {onOpenSpeedReview && (
              <button
                type="button"
                onClick={onOpenSpeedReview}
                className="group rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-purple-200/80 dark:border-purple-800/60 hover:border-sky-500 px-4 py-3 text-left flex items-center gap-3 transition shadow-xs cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white whitespace-nowrap">
                    10問スピード復習
                  </div>
                  <div className="text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                    スキマ時間でサクッと復習・連続記録キープ
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#A492C0] shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenExam}
              className="group rounded-2xl bg-white/90 dark:bg-[#19112A]/90 border border-purple-200/80 dark:border-purple-800/60 hover:border-purple-500 px-4 py-3 text-left flex items-center gap-3 transition shadow-xs cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white whitespace-nowrap">
                  本番模試
                </div>
                <div className="text-[11px] text-[#7A6699] dark:text-purple-300/80 truncate">
                  範囲指定テストで実力チェック
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#A492C0] shrink-0" />
            </button>
          </div>
        </section>

        {/* Collapsible Other Decks & Reference Library (keeps Home focused & uncluttered) */}
        <section className="rounded-3xl bg-white/92 dark:bg-[#19112A]/92 border border-purple-200/80 dark:border-purple-800/55 shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setIsMoreLibraryOpen(prev => !prev)}
            className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 text-left hover:bg-purple-50/60 dark:hover:bg-[#23183A]/60 transition cursor-pointer"
            aria-expanded={isMoreLibraryOpen}
          >
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-black text-[#241738] dark:text-white">
                その他の教材・資料室
              </div>
              <div className="text-[11px] font-medium text-[#7A6699] dark:text-purple-300/80 truncate">
                英熟語・構文・論表例文・語源・似た単語・不規則動詞・人称代名詞
              </div>
            </div>
            <ChevronDown
              className={`w-5 h-5 text-[#6E5B8C] dark:text-purple-300 shrink-0 transition-transform duration-200 ${
                isMoreLibraryOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isMoreLibraryOpen && (
            <div className="px-4 sm:px-6 pb-4 sm:pb-6 pt-1 space-y-3 border-t border-purple-100 dark:border-purple-900/50">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {onOpenIdioms && (
                  <button
                    type="button"
                    onClick={onOpenIdioms}
                    className="rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-amber-200/80 dark:border-amber-800/50 hover:border-amber-500 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Zap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                        英熟語
                      </div>
                      <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
                        {idiomMasteredCount}/{idiomsCount}
                      </div>
                    </div>
                  </button>
                )}

                {onOpenSyntax && (
                  <button
                    type="button"
                    onClick={onOpenSyntax}
                    className="rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-indigo-200/80 dark:border-indigo-800/50 hover:border-indigo-500 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                        英語構文
                      </div>
                      <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
                        {syntaxMasteredCount}/{syntaxCount}
                      </div>
                    </div>
                  </button>
                )}

                {onOpenGrammar && (
                  <button
                    type="button"
                    onClick={onOpenGrammar}
                    className="rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-emerald-200/80 dark:border-emerald-800/50 hover:border-emerald-500 p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <BookOpenCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                        論表例文
                      </div>
                      <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
                        {grammarCount.toLocaleString()} 文
                      </div>
                    </div>
                  </button>
                )}

                {onOpenEtymology && (
                  <button
                    type="button"
                    onClick={onOpenEtymology}
                    className="rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-[#C9A45C]/35 hover:border-[#C9A45C] p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[#F4E6C8]/60 dark:bg-amber-900/30 text-[#8C6D32] dark:text-[#E4C988] flex items-center justify-center shrink-0">
                      <Puzzle className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                      語源・接辞
                    </div>
                  </button>
                )}

                {onOpenConfusable && (
                  <button
                    type="button"
                    onClick={onOpenConfusable}
                    className="rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-[#C9A45C]/35 hover:border-[#C9A45C] p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[#F4E6C8]/60 dark:bg-amber-900/30 text-[#8C6D32] dark:text-[#E4C988] flex items-center justify-center shrink-0">
                      <ArrowLeftRight className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                      似た単語
                    </div>
                  </button>
                )}

                {onOpenIrregularVerbs && (
                  <button
                    type="button"
                    onClick={onOpenIrregularVerbs}
                    className="rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-[#C9A45C]/35 hover:border-[#C9A45C] p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[#F4E6C8]/60 dark:bg-amber-900/30 text-[#8C6D32] dark:text-[#E4C988] flex items-center justify-center shrink-0">
                      <Table2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                      不規則動詞
                    </div>
                  </button>
                )}

                {onOpenPronouns && (
                  <button
                    type="button"
                    onClick={onOpenPronouns}
                    className="rounded-2xl bg-[#FAF7FF] dark:bg-[#211638] border border-[#C9A45C]/35 hover:border-[#C9A45C] p-3 text-left flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[#F4E6C8]/60 dark:bg-amber-900/30 text-[#8C6D32] dark:text-[#E4C988] flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 text-xs sm:text-sm font-black text-[#241738] dark:text-white truncate">
                      人称代名詞
                    </div>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Compact Published Word Tips Strip (Admin -> Learners) */}
        {onOpenWordTips && (
          <section className="rounded-3xl bg-white/92 dark:bg-[#19112A]/92 border border-purple-200/80 dark:border-purple-800/55 shadow-sm p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2 pb-2.5 sm:pb-3 border-b border-purple-100 dark:border-purple-800/50">
              <div className="flex items-center gap-2 min-w-0">
                <BookMarked className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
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
