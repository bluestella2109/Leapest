import React, { useState, useMemo, useEffect } from 'react';
import {
  Play,
  Settings,
  History,
  BookOpen,
  Gamepad2,
  BarChart3,
  Bell,
  Sun,
  Moon,
  Menu,
  Clock,
  Compass,
  Crown,
  Sparkles,
  Flame,
  Star,
  CheckCircle2,
  ChevronRight,
  ScrollText,
  Trophy,
  HelpCircle,
  Target,
  Calendar,
  ClipboardCheck,
  UserCircle2,
  Palette,
  Puzzle,
  ArrowLeftRight,
  Table2,
  Users,
  Search,
  Zap,
  BookOpenCheck,
  QrCode,
  Layers,
  NotebookPen,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode, ExamGoal } from '../types';
import { getUserProfile, getLearnerRankInfo, formatDurationShort, getDaysUntilExam } from '../utils/history';
import { getSystemNotice } from '../utils/admin';
import { getMasteredWords, getWordBookmarks, getWeakWords } from '../utils/wordbook';
import {
  RpgClassicalDivider,
  RpgHeraldicCrest,
  RpgPalaceColumns,
  RpgArcaneRing,
} from './RpgDecorations';
import { HamburgerMenuDrawer } from './HamburgerMenuDrawer';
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
  const [bookmarkIds, setBookmarkIds] = useState<Set<number>>(() => getWordBookmarks());

  useEffect(() => {
    setMasteredIds(getMasteredWords());
    setIdiomMasteredCount(getMasteredWords('idioms').size);
    setSyntaxMasteredCount(getMasteredWords('syntax').size);
    setBookmarkIds(getWordBookmarks());
  }, [words, masteryVersion]);

  const weakWordsCount = useMemo(() => getWeakWords(words).length, [words, masteryVersion]);
  const profile = useMemo(() => getUserProfile(), [words, masteredIds.size]);
  const rankInfo = getLearnerRankInfo(profile.xp || 0);
  const noticeText = getSystemNotice();
  const examDaysLeft = examGoal ? getDaysUntilExam(examGoal.targetDate) : null;

  const masteryPct = words.length > 0 ? Math.round((masteredIds.size / words.length) * 100) : 0;
  const xpToNext = Math.max(0, rankInfo.nextLevelXp - (profile.xp || 0));

  const quickIcons = [
    {
      roman: 'I. CHRONO',
      label: 'タイマー',
      icon: Play,
      onClick: onStart,
      accent: true,
    },
    {
      roman: 'II. CODEX',
      label: '単語図鑑',
      icon: BookOpen,
      onClick: onOpenWordbook,
    },
    ...(onOpenGrammar
      ? [
          {
            roman: 'III. GRAMMAR',
            label: '論表例文',
            icon: BookOpenCheck,
            onClick: onOpenGrammar,
          },
        ]
      : []),
    {
      roman: 'IV. QUEST',
      label: 'クエスト',
      icon: Gamepad2,
      onClick: onOpenQuiz,
    },
    {
      roman: 'V. EXAM',
      label: '本番模試',
      icon: ClipboardCheck,
      onClick: onOpenExam,
    },
    {
      roman: 'VI. PROFILE',
      label: 'マイページ',
      icon: UserCircle2,
      onClick: onOpenProfile,
    },
  ];

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col justify-between relative z-10 overflow-x-hidden transition-colors duration-300">
      {/* Classical Fluted Columns along Desktop Palace Margins */}
      <RpgPalaceColumns />

      {/* Subtle Pale Amethyst & Champagne Gold Palace Glow Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="animate-sun-drift absolute -top-28 -left-24 w-[420px] sm:w-[540px] h-[420px] sm:h-[540px] rounded-full bg-purple-300/30 dark:bg-purple-600/18 blur-3xl" />
        <div
          className="animate-sun-drift absolute top-36 -right-28 w-[360px] sm:w-[480px] h-[360px] sm:h-[480px] rounded-full bg-[#E4C988]/28 dark:bg-[#C9A45C]/12 blur-3xl"
          style={{ animationDelay: '3s' }}
        />
        <div
          className="animate-sun-drift absolute bottom-0 left-1/3 w-[380px] h-[320px] rounded-full bg-violet-300/20 dark:bg-purple-800/15 blur-3xl"
          style={{ animationDelay: '6s' }}
        />
      </div>

      {/* Clean Royal Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#C9A45C]/55 dark:border-[#C9A45C]/30 bg-[#FAF7FF]/92 dark:bg-[#120D1D]/92 backdrop-blur-md shadow-xs">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover shadow-md border-2 border-[#C9A45C]/85 shrink-0"
            />
            <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#241738] dark:text-[#F7F3FF] whitespace-nowrap">
              Leapest
            </span>

            {/* PC / iPad inline primary navigation */}
            <nav aria-label="主要学習画面" className="hidden lg:flex items-center gap-1 ml-2 pl-3 border-l border-[#C9A45C]/35">
              <button
                type="button"
                onClick={onOpenWordbook}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#3D2B5A] dark:text-purple-100 hover:bg-purple-100/80 dark:hover:bg-[#24193D] flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>単語図鑑</span>
              </button>
              {onOpenIdioms && (
                <button
                  type="button"
                  onClick={onOpenIdioms}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#3D2B5A] dark:text-purple-100 hover:bg-purple-100/80 dark:hover:bg-[#24193D] flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>英熟語</span>
                </button>
              )}
              {onOpenSyntax && (
                <button
                  type="button"
                  onClick={onOpenSyntax}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#3D2B5A] dark:text-purple-100 hover:bg-purple-100/80 dark:hover:bg-[#24193D] flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Layers className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>英語構文</span>
                </button>
              )}
              {onOpenGrammar && (
                <button
                  type="button"
                  onClick={onOpenGrammar}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#3D2B5A] dark:text-purple-100 hover:bg-purple-100/80 dark:hover:bg-[#24193D] flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookOpenCheck className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>論表例文</span>
                </button>
              )}
              {onOpenNotebook && (
                <button
                  type="button"
                  onClick={onOpenNotebook}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#3D2B5A] dark:text-purple-100 hover:bg-purple-100/80 dark:hover:bg-[#24193D] flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <NotebookPen className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>手書きノート</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenQuiz}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#3D2B5A] dark:text-purple-100 hover:bg-purple-100/80 dark:hover:bg-[#24193D] flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>クエスト</span>
              </button>
              <button
                type="button"
                onClick={onOpenExam}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#3D2B5A] dark:text-purple-100 hover:bg-purple-100/80 dark:hover:bg-[#24193D] flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>模試</span>
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenQuickSearch && (
              <button
                type="button"
                onClick={onOpenQuickSearch}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-[#C9A45C]/50 dark:border-purple-800/60 bg-white/90 dark:bg-[#1E1533] text-purple-700 dark:text-purple-200 hover:border-[#C9A45C] text-xs font-bold transition cursor-pointer whitespace-nowrap"
                title="2,300語をどこからでも即検索 (Ctrl+K)"
                aria-label="単語即検索"
              >
                <Search className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">検索</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenProfile}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C9A45C]/50 bg-white/85 dark:bg-[#1E1533] hover:border-[#C9A45C] text-xs font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer whitespace-nowrap shrink-0"
              title="マイプロフィールを開く"
            >
              <Crown className="w-3.5 h-3.5 text-[#B89042] dark:text-[#E4C988]" />
              <span className="font-mono">Lv.{rankInfo.level}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 sm:p-2.5 rounded-xl border border-[#C9A45C]/45 dark:border-purple-800/60 bg-white/90 dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 hover:border-[#C9A45C] transition cursor-pointer"
              title={theme === 'light' ? '濃紫テーマに切替' : '淡紫テーマに切替'}
              aria-label="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenMenu || (() => setIsMenuOpen(true))}
              className="p-2 sm:px-3.5 sm:py-2 rounded-xl border border-[#C9A45C]/75 bg-[#2D1F4B] hover:bg-[#3A2860] dark:bg-[#271B42] dark:hover:bg-[#352459] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap"
              aria-label="メニューを開く"
              aria-expanded={isMenuOpen}
            >
              <Menu className="w-4 h-4 text-[#E4C988]" />
              <span className="hidden sm:inline">メニュー</span>
            </button>
          </div>
        </div>
      </header>

      {/* Optional Admin Notice */}
      {noticeText && (
        <div className="relative z-10 max-w-6xl mx-auto w-full px-3.5 sm:px-6 pt-3 sm:pt-4">
          <div className="px-4 py-2.5 rounded-2xl bg-purple-100/90 dark:bg-[#24193D] border border-[#C9A45C]/60 text-xs font-semibold text-purple-950 dark:text-purple-100 flex items-center justify-center gap-2 shadow-xs">
            <Bell className="w-3.5 h-3.5 text-[#A88438] dark:text-[#E4C988] shrink-0" />
            <span className="truncate">{noticeText}</span>
          </div>
        </div>
      )}

      {/* Main Western Palace Guide & Cover Artwork */}
      <main className="relative z-10 flex-1 max-w-6xl mx-auto w-full px-3.5 sm:px-6 py-4 sm:py-7 space-y-5 sm:space-y-6">
        <RpgClassicalDivider label="IMPERIUM VERBORUM · GRAND SALON" />

        {/* Exam Countdown Banner Card */}
        <section className="rounded-2xl border border-[#C9A45C]/60 dark:border-[#C9A45C]/35 bg-white/95 dark:bg-[#1B142B]/95 px-4 py-3 sm:px-5 sm:py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              {examGoal ? (
                <>
                  <div className="text-[11px] font-bold text-[#8C6D32] dark:text-[#E4C988]">
                    目標試験日 · {examGoal.targetDate}
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-[#241738] dark:text-white truncate">
                    {examGoal.title}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[11px] font-bold text-[#8C6D32] dark:text-[#E4C988]">
                    EXAM COUNTDOWN
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[#4B386B] dark:text-purple-200">
                    共通テストや英検などの試験日を設定してカウントダウンを表示できます
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 ml-auto">
            {examDaysLeft !== null && (
              <div className="font-mono font-black text-lg sm:text-2xl text-purple-700 dark:text-purple-300 tabular-nums">
                {examDaysLeft > 0 ? `あと ${examDaysLeft} 日` : examDaysLeft === 0 ? '本日が試験日！' : `${Math.abs(examDaysLeft)}日経過`}
              </div>
            )}
            <button
              type="button"
              onClick={onOpenExamCountdown}
              className="px-3.5 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-[#251B3D] hover:border-purple-500 text-xs font-bold text-purple-700 dark:text-purple-200 transition cursor-pointer"
            >
              {examGoal ? '日程を変更' : '試験日を設定'}
            </button>
          </div>
        </section>

        {/* Hero Salon Card with School of Athens Cover Image inside Gilded Museum Frame */}
        <section className="relative animate-card-enter rounded-3xl sm:rounded-[2rem] border-2 border-[#C9A45C]/75 dark:border-[#C9A45C]/45 bg-white/95 dark:bg-[#181128]/95 shadow-2xl shadow-purple-950/15 dark:shadow-black/65 overflow-hidden">

          {/* Gilded Renaissance Picture Matte Framing around School of Athens */}
          <div className="p-2.5 sm:p-4 bg-[#FAF4E8] dark:bg-[#221738] border-b-2 border-[#C9A45C]/65">
            <figure className="relative w-full h-56 sm:h-80 lg:h-[380px] rounded-2xl sm:rounded-[1.35rem] bg-[#160D28] overflow-hidden border-2 border-[#C9A45C]/80 shadow-inner">
              <img
                src={academyPainting}
                alt="ラファエロ・サンティ『アテネの学堂』（1509–1511）"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#140B24]/92 via-[#140B24]/30 to-transparent" />
              <div className="pointer-events-none absolute inset-2 rounded-xl border border-[#F4E6C8]/25" />

              {/* Top Engraved Brass Plaque Badge */}
              <div className="absolute top-3 left-3 sm:top-4 sm:left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#160D28]/78 backdrop-blur-sm border border-[#E4C988]/60 text-[10px] sm:text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#F4E6C8]">
                <Crown className="w-3.5 h-3.5 text-[#E4C988] shrink-0" />
                <span>Leapest Grand Salon</span>
              </div>

              <figcaption className="absolute inset-x-0 bottom-0 p-4 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-white">
                <div className="space-y-1">
                  <div className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#E4C988]">
                    SCHOLA ATHENIENSIS · 必修英単語 2300
                  </div>
                  <h1 className="text-lg sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-snug text-balance">
                    西洋の宮殿と名画に抱かれる、優雅なる語彙の旅。
                  </h1>
                </div>
                <div className="px-2.5 py-1 rounded-lg bg-[#160D28]/70 border border-[#E4C988]/40 text-[10px] sm:text-xs font-medium text-[#F4E6C8] shrink-0 self-start sm:self-end">
                  『アテネの学堂』ラファエロ（1509–1511）
                </div>
              </figcaption>
            </figure>
          </div>

          {/* Salon Guide & Primary Action Buttons */}
          <div className="relative z-10 p-4 sm:p-7 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5 overflow-hidden">
            <div className="pointer-events-none absolute -left-16 -bottom-16 opacity-35 dark:opacity-25">
              <RpgArcaneRing className="scale-90" />
            </div>

            <div className="relative z-10 space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-[#8C6D32] dark:text-[#E4C988]">
                <ScrollText className="w-3.5 h-3.5" />
                <span>ROYAL ACADEMY GUIDE</span>
              </div>
              <p className="text-xs sm:text-base text-[#4B386B] dark:text-purple-100/85 leading-relaxed">
                <strong>Leapest（リーペスト）</strong>は、発音記号・覚え方・対応例文を備えた2,300語の英単語を、精密タイマーと10種のRPGクエストで楽しく完全習得する西洋学習宮殿です。
              </p>
            </div>

            <div className="relative z-10 grid grid-cols-2 gap-2.5 sm:gap-3 lg:w-[410px] shrink-0">
              <button
                type="button"
                onClick={onStart}
                className="py-3.5 sm:py-4 px-3 sm:px-5 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-purple-600/25 border-2 border-[#E4C988]/65 flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current shrink-0 text-[#F4E6C8]" />
                <span>タイマー学習</span>
              </button>

              <button
                type="button"
                onClick={onOpenQuiz}
                className="py-3.5 sm:py-4 px-3 sm:px-5 rounded-2xl bg-[#2D1F4B] hover:bg-[#3A2860] dark:bg-purple-400 dark:hover:bg-purple-300 text-purple-50 dark:text-[#160F24] font-extrabold text-xs sm:text-sm shadow-lg border-2 border-[#C9A45C]/70 flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
              >
                <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-[#E4C988] dark:text-[#2D1F4B]" />
                <span>クエスト挑戦</span>
              </button>

              {onOpenNotebook && (
                <button
                  type="button"
                  onClick={onOpenNotebook}
                  className="col-span-2 py-2.5 px-4 rounded-xl bg-[#FAF4E8] hover:bg-[#F3E8D2] dark:bg-[#22183A] dark:hover:bg-[#2D204C] border border-[#C9A45C]/65 text-[#3D2B5A] dark:text-[#F4E6C8] font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <NotebookPen className="w-4 h-4 text-[#A88438] dark:text-[#E4C988] shrink-0" />
                  <span>英語4本線 手書きノート（左に単語・右に4本線）</span>
                </button>
              )}
              {onOpenSpeedReview && (
                <button
                  type="button"
                  onClick={onOpenSpeedReview}
                  className="col-span-2 py-2.5 px-4 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-[#261B3E] dark:hover:bg-[#30234D] border border-purple-300 dark:border-purple-700 text-purple-800 dark:text-purple-100 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Zap className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
                  <span>10問スピード復習（苦手・未暗記を即出題）</span>
                </button>
              )}
            </div>
          </div>
        </section>

        <RpgClassicalDivider label="ADVENTURER CHRONICLE · 冒険者の紋章" />

        {/* Heraldic RPG Status & Palace Chronicle Panel */}
        <section
          onClick={onOpenProfile}
          role="button"
          tabIndex={0}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenProfile();
            }
          }}
          className="relative group rounded-2xl sm:rounded-3xl border-2 border-[#C9A45C]/65 dark:border-[#C9A45C]/35 bg-white dark:bg-[#1B142B] p-4 sm:p-6 shadow-xl hover:border-[#C9A45C] transition cursor-pointer overflow-hidden"
        >

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
            {/* Left: Heraldic Shield Crest + Rank + Gilded XP Bar */}
            <div className="flex items-center gap-3.5 sm:gap-5 min-w-0 flex-1">
              <RpgHeraldicCrest level={rankInfo.level} />

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#8C6D32] dark:text-[#E4C988]">
                      PALACE RANK & EXPERIENCE
                    </div>
                    <h2 className="text-base sm:text-xl font-extrabold text-[#241738] dark:text-white truncate">
                      {rankInfo.title}
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 dark:text-purple-300 group-hover:translate-x-0.5 transition">
                    <span>プロフィール</span>
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>

                {/* Gilded XP Progress Gauge */}
                <div className="space-y-1">
                  <div className="w-full h-2.5 rounded-full bg-purple-100 dark:bg-[#120D1D] border border-[#C9A45C]/45 overflow-hidden p-0.5">
                    <div
                      className="h-full rounded-full bg-purple-600 dark:bg-purple-400 transition-all duration-500"
                      style={{ width: `${Math.max(4, rankInfo.progressPct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#5D4B7A] dark:text-purple-200/75">
                    <span>{(profile.xp || 0).toLocaleString()} XP</span>
                    <span>次のランクまであと {xpToNext.toLocaleString()} XP</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: 4 Ornamental Palace Stat Medallions */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 shrink-0 lg:w-[480px]">
              <div className="rounded-xl sm:rounded-2xl bg-white/85 dark:bg-[#161024]/85 border border-[#C9A45C]/45 p-2.5 sm:p-3 text-center space-y-0.5">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>暗記達成</span>
                </div>
                <div className="text-sm sm:text-base font-black font-mono text-[#241738] dark:text-white tabular-nums">
                  {masteredIds.size}
                  <span className="text-[11px] font-semibold text-[#6D5B8A] dark:text-purple-300/75 ml-0.5">
                    ({masteryPct}%)
                  </span>
                </div>
              </div>

              <div className="rounded-xl sm:rounded-2xl bg-white/85 dark:bg-[#161024]/85 border border-[#C9A45C]/45 p-2.5 sm:p-3 text-center space-y-0.5">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] font-bold text-[#8C6D32] dark:text-[#E4C988]">
                  <Flame className="w-3 h-3" />
                  <span>連続学習</span>
                </div>
                <div className="text-sm sm:text-base font-black font-mono text-[#241738] dark:text-white tabular-nums">
                  {profile.streakDays}
                  <span className="text-[11px] font-semibold text-[#6D5B8A] dark:text-purple-300/75 ml-0.5">日</span>
                </div>
              </div>

              <div className="rounded-xl sm:rounded-2xl bg-white/85 dark:bg-[#161024]/85 border border-[#C9A45C]/45 p-2.5 sm:p-3 text-center space-y-0.5">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                  <Clock className="w-3 h-3" />
                  <span>累計時間</span>
                </div>
                <div className="text-sm sm:text-base font-black font-mono text-[#241738] dark:text-white tabular-nums">
                  {formatDurationShort(profile.totalStudySeconds)}
                </div>
              </div>

              <div className="rounded-xl sm:rounded-2xl bg-white/85 dark:bg-[#161024]/85 border border-[#C9A45C]/45 p-2.5 sm:p-3 text-center space-y-0.5">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                  <Target className="w-3 h-3" />
                  <span>苦手 / 要復習</span>
                </div>
                <div className="text-sm sm:text-base font-black font-mono text-[#241738] dark:text-white tabular-nums flex items-center justify-center gap-1">
                  <span>{weakWordsCount}</span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#6D5B8A] dark:text-purple-300/75">
                    <span>·</span>
                    <Star className="w-3 h-3 text-purple-500 fill-current" />
                    <span>{bookmarkIds.size}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <RpgClassicalDivider label="PALACE PORTALS · 宮殿ポータル" />

        {/* Icon-Centric Quick Launcher Dock */}
        <section className="relative rounded-2xl sm:rounded-3xl border-2 border-[#C9A45C]/60 dark:border-[#C9A45C]/35 bg-white/95 dark:bg-[#1B142B]/95 p-4 sm:p-6 shadow-xl space-y-3.5 overflow-hidden">

          <div className="relative z-10 flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#B89042] dark:text-[#E4C988]" />
              <h2 className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white">
                クイックアクセス
              </h2>
            </div>
            <span className="text-[10px] sm:text-xs font-mono text-[#8C6D32] dark:text-[#E4C988]/85 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>各部屋へワープ</span>
            </span>
          </div>

          <div className="relative z-10 grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-3">
            {quickIcons.map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className={`group relative p-3 sm:p-4 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer overflow-hidden ${
                    item.accent
                      ? 'bg-purple-600 hover:bg-purple-500 border-[#E4C988]/80 text-white shadow-md hover:-translate-y-0.5'
                      : 'bg-purple-50/90 dark:bg-[#22183A] border-[#C9A45C]/45 dark:border-[#C9A45C]/30 hover:border-[#C9A45C] hover:-translate-y-0.5 text-[#241738] dark:text-white shadow-xs'
                  }`}
                >
                  <span
                    className={`text-[9px] font-mono font-bold tracking-widest ${
                      item.accent ? 'text-[#F4E6C8]' : 'text-[#8C6D32] dark:text-[#E4C988]/85'
                    }`}
                  >
                    {item.roman}
                  </span>
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 ${
                      item.accent
                        ? 'bg-white/18 text-white border border-[#F4E6C8]/40'
                        : 'bg-white dark:bg-[#161024] text-purple-700 dark:text-purple-300 border border-[#C9A45C]/45 shadow-2xs'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-extrabold tracking-tight whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Dedicated Lexical Reference Portals */}
          <div className="relative z-10 pt-2 border-t border-[#C9A45C]/30 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onOpenEtymology}
              className="group p-3 sm:p-3.5 rounded-2xl border border-[#C9A45C]/45 dark:border-purple-800/60 bg-purple-50/75 dark:bg-[#241A3B]/90 hover:border-[#C9A45C] flex items-center gap-3 text-left transition cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#161024] border border-[#C9A45C]/45 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Puzzle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white truncate">
                  語源・接辞一覧
                </div>
                <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 truncate">
                  接頭辞・語根・接尾辞を関連表示
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-purple-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onOpenConfusable}
              className="group p-3 sm:p-3.5 rounded-2xl border border-[#C9A45C]/45 dark:border-purple-800/60 bg-purple-50/75 dark:bg-[#241A3B]/90 hover:border-[#C9A45C] flex items-center gap-3 text-left transition cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#161024] border border-[#C9A45C]/45 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white truncate">
                  似た単語の比較帳
                </div>
                <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 truncate">
                  似た意味・似た綴りを並べて整理
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-purple-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onOpenIrregularVerbs}
              className="group p-3 sm:p-3.5 rounded-2xl border border-[#C9A45C]/45 dark:border-purple-800/60 bg-purple-50/75 dark:bg-[#241A3B]/90 hover:border-[#C9A45C] flex items-center gap-3 text-left transition cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#161024] border border-[#C9A45C]/45 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Table2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white truncate">
                  不規則動詞 活用表
                </div>
                <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 truncate">
                  過去・過去分詞・ing形を一覧確認
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-purple-400 shrink-0" />
            </button>

            {onOpenPronouns && (
              <button
                type="button"
                onClick={onOpenPronouns}
                className="group p-3 sm:p-3.5 rounded-2xl border border-[#C9A45C]/45 dark:border-purple-800/60 bg-purple-50/75 dark:bg-[#241A3B]/90 hover:border-[#C9A45C] flex items-center gap-3 text-left transition cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#161024] border border-[#C9A45C]/45 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white truncate">
                    人称代名詞 一覧表
                  </div>
                  <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 truncate">
                    主格・所有格・目的格を完全網羅
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-purple-400 shrink-0" />
              </button>
            )}
          </div>

          <div className={`relative z-10 grid grid-cols-1 ${onOpenSyntax ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} gap-3`}>
            {onOpenIdioms && (
              <button
                type="button"
                onClick={onOpenIdioms}
                className="w-full group p-3.5 sm:p-4 rounded-2xl border-2 border-[#C9A45C]/65 dark:border-[#C9A45C]/45 bg-[#F5F0FF] dark:bg-[#23193B] hover:border-purple-500 flex items-center gap-3.5 text-left transition cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-[#2D1F4B] dark:bg-purple-400 text-[#E4C988] dark:text-[#160F24] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white flex items-center gap-2 flex-wrap">
                    <span>英熟語帳 &amp; 類義・対義熟語</span>
                    <span className="text-[10px] font-mono font-bold text-purple-700 dark:text-purple-300">
                      · {idiomMasteredCount}/{idiomsCount} 熟語習得
                    </span>
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#5D4B7A] dark:text-purple-200/80 truncate">
                    言い換え・対義熟語・前置詞イメージ付き詳細画面＆クイズ・模試・PDF完全対応
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
              </button>
            )}

            {onOpenSyntax && (
              <button
                type="button"
                onClick={onOpenSyntax}
                className="w-full group p-3.5 sm:p-4 rounded-2xl border-2 border-[#C9A45C]/65 dark:border-[#C9A45C]/45 bg-[#F3EFFF] dark:bg-[#24183C] hover:border-purple-500 flex items-center gap-3.5 text-left transition cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-[#3D2568] dark:bg-purple-300 text-[#E4C988] dark:text-[#160F24] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white flex items-center gap-2 flex-wrap">
                    <span>英語構文帳 &amp; 似た構文・対義構文</span>
                    <span className="text-[10px] font-mono font-bold text-purple-700 dark:text-purple-300">
                      · {syntaxMasteredCount}/{syntaxCount} 構文習得
                    </span>
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#5D4B7A] dark:text-purple-200/80 truncate">
                    似た構文・対義構文・構造イメージ＆例文マーカー・クエスト・模試・PDF完全対応
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
              </button>
            )}

            {onOpenGrammar && (
              <button
                type="button"
                onClick={onOpenGrammar}
                className="w-full group p-3.5 sm:p-4 rounded-2xl border-2 border-[#C9A45C]/65 dark:border-[#C9A45C]/45 bg-[#FAF4E8] dark:bg-[#261A3F] hover:border-purple-500 flex items-center gap-3.5 text-left transition cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <BookOpenCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white flex items-center gap-2 flex-wrap">
                    <span>論表例文リスト &amp; 文法問題演習</span>
                    <span className="text-[10px] font-mono font-bold text-[#8C6D32] dark:text-[#E4C988]">
                      · {grammarCount}例文 / 6種演習
                    </span>
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#5D4B7A] dark:text-purple-200/80 truncate">
                    太字マーカー＆赤シート対応の例文帳と、並び替え・空欄補充・英作文問題に挑戦
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
              </button>
            )}
          </div>
        </section>
      </main>

      {/* Ornate Classical Motto Footer */}
      <footer className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 pb-24 md:pb-6 pt-2 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#6D5B8A] dark:text-purple-300/75 text-center sm:text-left">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Crown className="w-3.5 h-3.5 text-[#B89042] dark:text-[#E4C988]" />
          <span>Leapest — Scientia potentia est · 知識は力なり</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono">
          <Clock className="w-3.5 h-3.5 text-[#B89042] dark:text-[#E4C988]" />
          <span>右上のメニューから管理・統計を含む全機能を開けます</span>
        </span>
      </footer>

      {/* Hamburger Menu Drawer (fallback if not wrapped globally) */}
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
        onOpenEtymology={onOpenEtymology}
        onOpenConfusable={onOpenConfusable}
        onOpenIrregularVerbs={onOpenIrregularVerbs}
        onOpenPronouns={onOpenPronouns}
        onOpenGrammar={onOpenGrammar}
        onOpenNotebook={onOpenNotebook}
        onOpenTransfer={onOpenTransfer}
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
