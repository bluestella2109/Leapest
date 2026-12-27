import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  BookOpen,
  Gamepad2,
  Trophy,
  BarChart3,
  Bell,
  Sun,
  Moon,
  Menu,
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
  Diamond,
  Check,
  Headphones,
  Megaphone,
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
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
import {
  KineticTypography,
  ParallaxLayer,
  TextReveal,
  MagneticButton,
  ImageMaskReveal,
  CountUpNumber,
} from './EditorialMotion';
import heroLightImg from '../assets/images/leapest_academy_hero_light_1798199899794.jpg';
import heroDarkImg from '../assets/images/leapest_academy_hero_dark_1798199899217.jpg';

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
  const libraryRef = useRef<HTMLElement | null>(null);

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

  const now = new Date();
  const todaySlash = `${now.getMonth() + 1}/${now.getDate()}`;
  const todayWeekday = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][now.getDay()];

  // Smooth 7-day trend chart
  const chartW = 320;
  const chartH = 96;
  const chartPadX = 14;
  const chartPadY = 14;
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

  const openLibraryAndScroll = () => {
    setIsMoreLibraryOpen(true);
    requestAnimationFrame(() => {
      libraryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  // Focus Quest Spotlight (100% real data)
  const focusQuest = useMemo(() => {
    if (examGoal && examDaysLeft !== null && examDaysLeft >= 0) {
      return {
        label: '試験対策クエスト',
        labelEn: 'Exam Quest',
        title: examDaysLeft === 0 ? 'いよいよ本番。' : `あと ${examDaysLeft} 日。`,
        titleEn: examDaysLeft === 0 ? 'Final Day' : `${examDaysLeft} days left`,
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
        title: 'あと、もう少し。',
        titleEn: 'Keep going',
        desc: `要復習 ${weakWordsCount.toLocaleString()} 語を中心に、弱点をひとつずつ攻略しましょう。`,
        cta: '弱点を復習する',
        onClick: onOpenSpeedReview || onOpenQuiz,
      };
    }
    return {
      label: '今日のチャプター',
      labelEn: 'Daily Chapter',
      title: 'この調子で。',
      titleEn: 'On track',
      desc: '今日の積み重ねが、目標達成への確かな一歩になります。',
      cta: '演習を始める',
      onClick: onStart,
    };
  }, [examGoal, examDaysLeft, dailyExamWords, weakWordsCount, onStart, onOpenSpeedReview, onOpenQuiz]);


  const libraryItems = [
    onOpenIdioms
      ? {
          key: 'idioms',
          jp: '英熟語',
          en: 'Idioms',
          meta: `${idiomMasteredCount}/${idiomsCount}`,
          icon: Zap,
          onClick: onOpenIdioms,
        }
      : null,
    onOpenSyntax
      ? {
          key: 'syntax',
          jp: '英語構文',
          en: 'Syntax',
          meta: `${syntaxMasteredCount}/${syntaxCount}`,
          icon: Layers,
          onClick: onOpenSyntax,
        }
      : null,
    onOpenGrammar
      ? {
          key: 'grammar',
          jp: '英文法',
          en: 'Grammar',
          meta: `${grammarCount.toLocaleString()} 項目`,
          icon: BookOpenCheck,
          onClick: onOpenGrammar,
        }
      : null,
    onOpenTextbook
      ? {
          key: 'textbook',
          jp: '教科書リーダー',
          en: 'Textbook',
          meta: 'Reader',
          icon: FileText,
          onClick: onOpenTextbook,
        }
      : null,
    onOpenSpeedReview
      ? {
          key: 'speed',
          jp: '高速復習',
          en: 'Speed Review',
          meta: weakWordsCount > 0 ? `要復習 ${weakWordsCount}` : 'Ready',
          icon: ClipboardCheck,
          onClick: onOpenSpeedReview,
        }
      : null,
    onOpenEtymology
      ? {
          key: 'etymology',
          jp: '語源マップ',
          en: 'Etymology',
          meta: 'Roots',
          icon: Puzzle,
          onClick: onOpenEtymology,
        }
      : null,
    onOpenConfusable
      ? {
          key: 'confusable',
          jp: '紛らわしい語',
          en: 'Confusable',
          meta: 'Compare',
          icon: ArrowLeftRight,
          onClick: onOpenConfusable,
        }
      : null,
    onOpenIrregularVerbs
      ? {
          key: 'irregular',
          jp: '不規則動詞',
          en: 'Irregular Verbs',
          meta: 'Table',
          icon: Table2,
          onClick: onOpenIrregularVerbs,
        }
      : null,
    onOpenPronouns
      ? {
          key: 'pronouns',
          jp: '代名詞表',
          en: 'Pronouns',
          meta: 'Chart',
          icon: Users,
          onClick: onOpenPronouns,
        }
      : null,
    onOpenWordTips
      ? {
          key: 'tips',
          jp: '覚え方ノート',
          en: 'Academy Notes',
          meta: publishedTips.length > 0 ? `${publishedTips.length} 件` : 'Notes',
          icon: BookMarked,
          onClick: onOpenWordTips,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className="w-full text-[#1E1638] dark:text-[#F5F3FF]">
      {/* Top Utility Header */}
      <header className="relative z-20 px-4 sm:px-6 lg:px-10 pt-4 sm:pt-5 pb-3 border-b editorial-ruled bg-white/60 dark:bg-[#191330]/55 backdrop-blur-md">
        <div className="max-w-[1260px] mx-auto flex items-center justify-between gap-3">
          {/* Mobile Brand Lockup (left hamburger) */}
          <div className="flex items-center gap-2.5 lg:hidden min-w-0">
            <button
              type="button"
              onClick={openMenu}
              aria-label="Open menu"
              className="w-9 h-9 rounded-full border editorial-ruled bg-white/85 dark:bg-[#231B42]/85 flex items-center justify-center text-[#3A2D5C] dark:text-purple-100 shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest"
                className="w-7 h-7 rounded-full object-cover ring-1 ring-purple-300/70 dark:ring-[#E4C988]/50 shrink-0"
              />
              <span className="font-display-serif text-[22px] font-semibold tracking-[0.04em] text-[#241748] dark:text-white leading-none truncate">
                Leapest
              </span>
            </div>
          </div>

          {/* Desktop Subtle Editorial Masthead Mark */}
          <div className="hidden lg:flex items-center gap-3 text-[11px] tracking-[0.16em] text-[#6E608D] dark:text-purple-200/75 uppercase">
            <span className="font-display-serif italic text-sm tracking-[0.06em] normal-case text-[#2E2054] dark:text-white">
              Leapest
            </span>
            <span className="w-6 h-[1px] bg-purple-400/50 dark:bg-purple-300/40" />
            <span className="font-medium tracking-[0.14em] text-[10px]">
              英語学習アカデミー
            </span>
          </div>

          {/* Right Utility Cluster */}
          <div className="flex items-center gap-2 shrink-0">
            {onOpenQuickSearch && (
              <button
                type="button"
                onClick={onOpenQuickSearch}
                aria-label="クイック検索"
                className="h-9 px-3 sm:w-56 rounded-full bg-white/85 dark:bg-[#231B42]/80 border editorial-ruled text-[#6F628B] dark:text-[#BFB5DB] hover:border-purple-400/70 transition flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 shrink-0 text-purple-700/80 dark:text-purple-300" />
                <span className="hidden sm:inline truncate">キーワードで検索...</span>
                <span className="hidden sm:inline ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-100/80 dark:bg-white/10 text-purple-700/80 dark:text-purple-200">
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
                className="hidden sm:flex w-9 h-9 rounded-full bg-white/85 dark:bg-[#231B42]/80 border editorial-ruled text-[#594E78] dark:text-[#D5CCE8] hover:border-purple-400/70 items-center justify-center transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'ライトモードに切替' : 'ダークモードに切替'}
              className="w-9 h-9 rounded-full bg-white/85 dark:bg-[#231B42]/80 border editorial-ruled text-[#594E78] dark:text-[#F6E4B0] hover:border-purple-400/70 flex items-center justify-center transition cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {onOpenWordTips && (
              <button
                type="button"
                onClick={onOpenWordTips}
                aria-label="覚え方ノート"
                className="hidden sm:flex relative w-9 h-9 rounded-full bg-white/85 dark:bg-[#231B42]/80 border editorial-ruled text-[#594E78] dark:text-[#D5CCE8] hover:border-purple-400/70 items-center justify-center transition cursor-pointer"
              >
                <Bell className={`w-3.5 h-3.5 ${publishedTips.length > 0 ? 'home-bell-ring' : ''}`} />
                {publishedTips.length > 0 && (
                  <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
                )}
                {publishedTips.length > 0 && (
                  <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-rose-500" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="プロフィールを開く"
              className="w-9 h-9 rounded-full bg-[#2F2358] dark:bg-purple-500/40 border border-purple-300/60 dark:border-[#E4C988]/50 text-[#F6E4B0] flex items-center justify-center hover:scale-105 transition cursor-pointer"
            >
              <UserCircle2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Slim Editorial Announcement Ticker Bar (inspired by Crisp Salad Works) */}
      <div className="relative z-10 border-b editorial-ruled bg-[#F3EFFE]/85 dark:bg-[#221A40]/75 backdrop-blur-sm">
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-10 h-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-[0.1em] text-purple-700 dark:text-purple-200 shrink-0">
              {latestTip?.pinned ? (
                <Pin className="w-3 h-3 text-purple-600 dark:text-[#F6E4B0]" />
              ) : (
                <Megaphone className="w-3 h-3 text-purple-600 dark:text-purple-300" />
              )}
              <span>{latestTip ? '覚え方ノート' : 'お知らせ'}</span>
            </span>
            <span className="h-3 w-[1px] bg-purple-300/70 dark:bg-purple-400/30 shrink-0" />
            <p className="text-[11.5px] font-medium text-[#3D2E64] dark:text-purple-100/90 truncate">
              {latestTip ? (
                <>
                  <strong className="font-semibold text-[#241748] dark:text-white">
                    {latestTip.word}
                  </strong>
                  <span className="mx-1.5 text-purple-400">/</span>
                  <span>{latestTip.meaning}</span>
                  <span className="hidden md:inline text-[#6E608D] dark:text-purple-200/70">
                    {' '}
                    — {latestTip.tip}
                  </span>
                  <span className="hidden sm:inline ml-2 text-[10px] text-purple-600 dark:text-purple-300">
                    [{WORD_TIP_CATEGORY_LABELS[latestTip.category]}]
                  </span>
                </>
              ) : (
                noticeText || '毎日の小さな一歩が、確かな習得につながります。'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {latestTip && (
              <button
                type="button"
                onClick={() => speakWord(latestTip.word)}
                aria-label={`${latestTip.word} を再生`}
                className="w-7 h-7 rounded-full hover:bg-purple-200/60 dark:hover:bg-white/10 text-purple-700 dark:text-purple-200 flex items-center justify-center cursor-pointer transition"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            )}
            {onOpenWordTips && (
              <button
                type="button"
                onClick={onOpenWordTips}
                className="inline-flex items-center gap-1 text-[10.5px] font-bold tracking-[0.06em] text-purple-700 dark:text-purple-200 hover:text-purple-900 dark:hover:text-white transition cursor-pointer whitespace-nowrap"
              >
                <span>詳しく見る</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Editorial Magazine Canvas */}
      <main className="relative z-10 px-4 sm:px-6 lg:px-10 pt-7 sm:pt-10 pb-12 md:pb-16">
        <div className="max-w-[1260px] mx-auto space-y-10 sm:space-y-12">
          {/* Architectural Hairline-Ruled Editorial Hero (ReeL + honohono + 和乃果 + ジュウニ) */}
          <section className="relative">
            {/* Vibrant Ambient Floating Orbs & Twinkling Stars */}
            <div aria-hidden="true" className="pointer-events-none absolute -inset-x-8 -top-12 -bottom-6 overflow-hidden -z-10">
              <div className="home-orb-a absolute -top-10 left-[8%] w-56 h-56 sm:w-80 sm:h-80 rounded-full bg-purple-400/28 dark:bg-purple-500/24 blur-3xl" />
              <div className="home-orb-b absolute top-6 right-[6%] w-52 h-52 sm:w-72 sm:h-72 rounded-full bg-fuchsia-400/22 dark:bg-fuchsia-500/18 blur-3xl" />
              <div className="home-orb-c absolute bottom-4 left-[38%] w-44 h-44 sm:w-64 sm:h-64 rounded-full bg-amber-300/22 dark:bg-amber-400/14 blur-3xl" />
              <StarGlyph className="home-twinkle absolute top-8 right-[24%] w-4 h-4 text-purple-400/75 dark:text-[#F6E4B0]/80" />
              <StarGlyph className="home-twinkle absolute top-28 left-[4%] w-3 h-3 text-fuchsia-400/70 dark:text-purple-300/75 [animation-delay:0.9s]" />
              <StarGlyph className="home-twinkle absolute bottom-16 right-[12%] w-3.5 h-3.5 text-amber-400/75 dark:text-[#F6E4B0]/70 [animation-delay:1.8s]" />
            </div>

            {/* Subtle top metadata line */}
            <div className="flex items-center justify-between gap-4 pb-3 text-[11px] font-medium text-[#6B5D8C] dark:text-purple-200/75">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold text-[#2E2054] dark:text-white">
                  おかえり、{displayName} さん
                </span>
                <span className="text-purple-400">·</span>
                <span className="tabular-nums">
                  Lv.{rankInfo.level} {rankInfo.title}
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-2 font-mono-tech text-[10px] tracking-[0.18em] text-[#7A6C99] dark:text-purple-200/65">
                <span>{todayWeekday}</span>
                <span>{todaySlash}</span>
              </div>
            </div>

            {/* Full-width Ruled Headline Block */}
            <div className="border-t editorial-ruled overflow-hidden">
              {/* Line 1: Shippori Mincho Display Headline with Character Text Reveal */}
              <div className="border-b editorial-ruled py-3 sm:py-4 flex items-end justify-between gap-4">
                <h1 className="font-mincho font-semibold text-[32px] sm:text-[52px] lg:text-[66px] leading-[1.08] tracking-[0.04em] text-[#1F153B] dark:text-white">
                  <TextReveal text="言葉の力を、確かな翼に。" delayMs={40} stepMs={38} />
                </h1>
                <span
                  aria-hidden="true"
                  className="hidden md:block writing-vertical font-mono-tech text-[9.5px] tracking-[0.26em] text-purple-500/80 dark:text-purple-300/65 shrink-0 pb-1 select-none"
                >
                  CHAPTER
                </span>
              </div>

              {/* Line 2: Kinetic Dual-Tone English Wordmark + Shimmer Gradient */}
              <div className="border-b editorial-ruled py-2.5 sm:py-3.5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <KineticTypography direction="right" speed={0.14} maxShift={72}>
                  <div className="flex items-baseline gap-0 font-geo-display font-bold text-[44px] sm:text-[68px] lg:text-[88px] leading-[0.94] tracking-[-0.03em] select-none">
                    <span className="editorial-outline-word">Leap</span>
                    <span className="home-gradient-text">est</span>
                    <StarGlyph className="home-twinkle ml-2 sm:ml-3 inline-block w-4 h-4 sm:w-5 sm:h-5 text-fuchsia-500 dark:text-[#F6E4B0] self-center" />
                  </div>
                </KineticTypography>

                <KineticTypography direction="left" speed={0.1} maxShift={54}>
                  <div className="flex flex-col sm:items-end pb-1">
                    <span className="font-display-serif italic text-xl sm:text-2xl lg:text-[28px] text-purple-700/90 dark:text-purple-200/95 leading-none tracking-[0.02em]">
                      Study. Grow. Leap.
                    </span>
                    <span className="mt-1 text-[11px] font-medium tracking-[0.08em] text-[#7A6C99] dark:text-purple-200/65">
                      学ぶ・伸びる・飛躍する
                    </span>
                  </div>
                </KineticTypography>
              </div>
            </div>

            {/* Asymmetric 2-Column Mission & Hairline KPI Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 pt-6 sm:pt-8 items-start">
              {/* Left: Vertical label + Intro + Magnetic Capsule CTA */}
              <div className="lg:col-span-5 flex items-start gap-4 sm:gap-5">
                <div
                  aria-hidden="true"
                  className="hidden sm:flex flex-col items-center gap-2 pt-1 shrink-0 select-none"
                >
                  <span className="writing-vertical font-mono-tech text-[9.5px] tracking-[0.26em] text-purple-500/80 dark:text-purple-300/65">
                    TODAY
                  </span>
                  <span className="w-[1px] h-10 bg-purple-300/75 dark:bg-purple-400/35" />
                </div>

                <div className="space-y-4 max-w-md">
                  <p className="font-mincho text-[15px] sm:text-[16px] leading-[1.9] text-[#352759] dark:text-purple-100/90">
                    <span className="block font-semibold text-[#1F153B] dark:text-white mb-0.5">
                      学びの新しい章をはじめよう。
                    </span>
                    毎日の積み重ねを美しく整え、語彙・文法・読解をひとつずつ確かな力へ変える学習スタジオです。
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-0.5">
                    <MagneticButton
                      onClick={focusQuest.onClick}
                      className="home-cta-glow inline-flex items-center gap-3 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#5B21B6] via-[#7C3AED] to-[#A21CAF] text-[12px] font-bold tracking-[0.04em] text-white cursor-pointer active:scale-[0.97] transition"
                    >
                      <span>{focusQuest.cta}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </MagneticButton>

                    <button
                      type="button"
                      onClick={onOpenWordbook}
                      className="inline-flex items-center gap-1.5 px-2 py-2 text-[12px] font-semibold text-[#645588] dark:text-purple-200/85 hover:text-purple-800 dark:hover:text-white transition cursor-pointer"
                    >
                      <span>単語帳をひらく</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Poetic Mincho Quote + Smooth Count-Up Hairline KPI Strip */}
              <div className="lg:col-span-7 flex flex-col lg:items-end gap-5">
                <div className="lg:text-right">
                  <p className="font-mincho text-lg sm:text-[22px] tracking-[0.08em] text-[#26184D] dark:text-white/95">
                    <TextReveal text="“学びが、もっと楽しくなる。”" delayMs={260} stepMs={30} />
                  </p>
                  <p className="font-display-serif italic text-[13.5px] text-purple-600/80 dark:text-purple-200/75 mt-0.5">
                    Learning is more fun.
                  </p>
                </div>

                {/* Hairline-Divided 4-Column Numeric KPI Strip with Count-Up */}
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="w-full max-w-[600px] border-y editorial-ruled py-4 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-purple-200/80 dark:divide-purple-400/18 text-left cursor-pointer group hover:bg-purple-50/40 dark:hover:bg-white/[0.03] transition"
                >
                  <div className="pb-3 sm:pb-0 sm:pr-4">
                    <div className="text-[10px] font-semibold tracking-[0.08em] text-[#756795] dark:text-purple-200/70">
                      習得率
                    </div>
                    <div className="mt-1 flex items-baseline gap-0.5 tabular-nums">
                      <CountUpNumber
                        value={masteryPct}
                        duration={950}
                        className="font-mincho text-[28px] sm:text-[32px] font-semibold leading-none text-[#1F153B] dark:text-white"
                      />
                      <span className="text-xs font-semibold text-purple-600 dark:text-purple-300">
                        %
                      </span>
                    </div>
                  </div>

                  <div className="pb-3 sm:pb-0 sm:px-4">
                    <div className="text-[10px] font-semibold tracking-[0.08em] text-[#756795] dark:text-purple-200/70">
                      今日の学習
                    </div>
                    <div className="mt-1 font-mincho text-[24px] sm:text-[26px] font-semibold leading-none text-[#1F153B] dark:text-white tabular-nums pt-0.5">
                      <CountUpNumber
                        value={todayStudySeconds}
                        duration={950}
                        format={formatCompactDuration}
                      />
                    </div>
                  </div>

                  <div className="pt-3 sm:pt-0 sm:px-4">
                    <div className="text-[10px] font-semibold tracking-[0.08em] text-[#756795] dark:text-purple-200/70">
                      習得語数
                    </div>
                    <div className="mt-1 font-mincho text-[24px] sm:text-[26px] font-semibold leading-none text-[#1F153B] dark:text-white tabular-nums pt-0.5">
                      <CountUpNumber value={masteredIds.size} duration={1100} />
                    </div>
                  </div>

                  <div className="pt-3 sm:pt-0 sm:pl-4 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-semibold tracking-[0.08em] text-[#756795] dark:text-purple-200/70">
                        連続記録
                      </div>
                      <div className="mt-1 flex items-baseline gap-0.5 tabular-nums">
                        <CountUpNumber
                          value={streakInfo.currentStreak}
                          duration={850}
                          className="font-mincho text-[24px] sm:text-[26px] font-semibold leading-none text-[#1F153B] dark:text-white"
                        />
                        <span className="text-xs font-semibold text-[#6E608D] dark:text-purple-200/75">
                          日
                        </span>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-purple-400 group-hover:text-purple-700 dark:group-hover:text-purple-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition shrink-0" />
                  </div>
                </button>
              </div>
            </div>

            {/* Infinite Smooth Kinetic English Typography Scroll Ribbon */}
            <div
              aria-hidden="true"
              className="home-ribbon-border mt-8 sm:mt-10 py-2.5 border-y editorial-ruled overflow-hidden select-none"
            >
              <div className="home-marquee-track flex items-center gap-7 whitespace-nowrap font-geo-display text-[11px] sm:text-[12px] font-semibold tracking-[0.26em] text-purple-600/85 dark:text-purple-200/75 uppercase">
                {[0, 1].map(loopIdx => (
                  <div key={loopIdx} className="flex items-center gap-7 pr-7 shrink-0">
                    <span>Vocabulary</span>
                    <span className="text-fuchsia-400 dark:text-[#F6E4B0]">✦</span>
                    <span className="font-display-serif italic tracking-[0.14em] text-[14px] normal-case text-purple-800 dark:text-purple-100">
                      Study. Grow. Leap.
                    </span>
                    <span className="text-amber-400 dark:text-purple-300">✦</span>
                    <span>Idioms</span>
                    <span className="text-fuchsia-400 dark:text-[#F6E4B0]">✦</span>
                    <span>Syntax</span>
                    <span className="text-amber-400 dark:text-purple-300">✦</span>
                    <span>Grammar</span>
                    <span className="text-fuchsia-400 dark:text-[#F6E4B0]">✦</span>
                    <span>Listening</span>
                    <span className="text-amber-400 dark:text-purple-300">✦</span>
                    <span>Pronunciation</span>
                    <span className="text-fuchsia-400 dark:text-[#F6E4B0]">✦</span>
                    <span>Leapest</span>
                    <span className="text-amber-400 dark:text-purple-300">✦</span>
                    <span>Handwriting</span>
                    <span className="text-fuchsia-400 dark:text-[#F6E4B0]">✦</span>
                    <span>Mock Exam</span>
                    <span className="text-amber-400 dark:text-purple-300">✦</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Row 1: Editorial 01 Focus & Analytics (8) + 02 Calendar (4) */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            {/* 01 Today's Focus + Learning Analytics Combined Architectural Panel */}
            <div
              className="home-card-pop xl:col-span-8 editorial-card rounded-[20px] overflow-hidden flex flex-col"
              style={{ animationDelay: '80ms' }}
            >
              {/* Top Section: Focus Quest Spotlight with Image Mask + Parallax + Shimmer Sweep */}
              <div className="home-spotlight-sheen editorial-card-tint border-0 border-b editorial-ruled p-6 sm:p-8 relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="relative z-10 space-y-3 max-w-md flex-1">
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tech text-[11px] font-semibold tracking-[0.14em] text-purple-600 dark:text-purple-300">
                      01
                    </span>
                    <span className="w-6 h-[1px] bg-purple-400/60 dark:bg-purple-300/40" />
                    <RubyLabel
                      jp={focusQuest.label}
                      en={focusQuest.labelEn}
                      jpClassName="text-xs font-bold tracking-[0.06em] text-[#2D1F52] dark:text-white"
                      enClassName="text-[9.5px] text-purple-600/80 dark:text-purple-200/75"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="font-mincho text-2xl sm:text-[32px] font-semibold tracking-[0.04em] text-[#1F153B] dark:text-white leading-tight">
                      <TextReveal text={focusQuest.title} delayMs={160} stepMs={36} />
                    </h2>
                    <p className="text-[12.5px] sm:text-[13px] font-medium text-[#544678] dark:text-purple-100/85 leading-relaxed">
                      {focusQuest.desc}
                    </p>
                  </div>

                  <div className="pt-1">
                    <MagneticButton
                      onClick={focusQuest.onClick}
                      className="home-cta-glow inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#2F2157] via-[#5B21B6] to-[#7C3AED] hover:brightness-110 border border-transparent dark:border-[#E4C988]/40 text-white text-xs font-bold tracking-[0.04em] transition cursor-pointer active:scale-[0.98]"
                    >
                      <span>{focusQuest.cta}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </MagneticButton>
                  </div>
                </div>

                {/* Image Mask Reveal + Floating Counter-Parallax Feature Artwork Frame */}
                <ParallaxLayer
                  speed={-0.06}
                  maxOffset={22}
                  className="home-float-slow relative w-full md:w-[230px] lg:w-[260px] shrink-0"
                >
                  <ImageMaskReveal
                    src={isDark ? heroDarkImg : heroLightImg}
                    alt="Leapest Royal Academy"
                    className="h-[142px] sm:h-[158px] rounded-[16px] border border-white/80 dark:border-purple-300/25 shadow-[0_18px_36px_-14px_rgba(91,33,182,0.42)]"
                    imgClassName="object-center"
                    parallaxSpeed={0.07}
                    delayMs={180}
                  />
                  <div className="pointer-events-none absolute bottom-2.5 left-3 flex items-center gap-1.5 text-white drop-shadow-[0_1px_6px_rgba(24,14,52,0.65)]">
                    <StarGlyph className="home-twinkle w-3.5 h-3.5 text-[#F6E4B0]" />
                    <span className="font-mono-tech text-[9.5px] tracking-[0.2em] uppercase">
                      Academy
                    </span>
                  </div>
                </ParallaxLayer>
              </div>

              {/* Bottom Section: Learning Analytics Trend */}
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
                className="p-6 sm:p-7 flex-1 flex flex-col justify-between gap-4 cursor-pointer group hover:bg-purple-50/35 dark:hover:bg-white/[0.02] transition"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <BarChart3 className="w-4 h-4 text-purple-600 dark:text-purple-300" />
                    <h2 className="text-sm font-bold text-[#241748] dark:text-white">
                      <RubyLabel
                        jp="学習分析"
                        en="Learning Analytics"
                        jpClassName="text-sm font-bold"
                        enClassName="text-[10px]"
                      />
                    </h2>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-4 text-[11px] font-semibold tabular-nums">
                    <span className="text-purple-700 dark:text-purple-300">
                      単語 {masteryPct}%
                    </span>
                    <span className="text-sky-600 dark:text-sky-300">
                      熟語 {idiomPct}%
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-300">
                      構文 {syntaxPct}%
                    </span>
                  </div>
                </div>

                <div className="relative">
                  <svg
                    viewBox={`0 0 ${chartW} ${chartH}`}
                    className="w-full h-[108px] overflow-visible"
                    aria-label="7-day study trend"
                  >
                    <defs>
                      <linearGradient id="leapestCurveArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>
                    <line
                      x1={chartPadX}
                      y1={chartH - chartPadY}
                      x2={chartW - chartPadX}
                      y2={chartH - chartPadY}
                      className="stroke-purple-200/90 dark:stroke-white/12"
                      strokeWidth="1"
                    />
                    <line
                      x1={chartPadX}
                      y1={(chartH - chartPadY) / 2 + 4}
                      x2={chartW - chartPadX}
                      y2={(chartH - chartPadY) / 2 + 4}
                      className="stroke-purple-200/50 dark:stroke-white/6"
                      strokeDasharray="3 4"
                      strokeWidth="1"
                    />
                    {areaPath && <path d={areaPath} fill="url(#leapestCurveArea)" />}
                    {linePath && (
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#6D28D9"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        className="home-chart-draw"
                      />
                    )}
                    {chartPoints.map(p => (
                      <g key={p.dateKey}>
                        {p.isToday && (
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={6}
                            className="home-dot-ripple fill-purple-500/45 dark:fill-[#F6E4B0]/50"
                          />
                        )}
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={p.isToday ? 4.4 : 2.8}
                          className={
                            p.isToday
                              ? 'fill-[#241748] dark:fill-[#F6E4B0] stroke-white dark:stroke-[#231B42]'
                              : 'fill-white dark:fill-[#251E44] stroke-purple-600 dark:stroke-purple-400'
                          }
                          strokeWidth="1.8"
                        />
                      </g>
                    ))}
                  </svg>

                  <div className="flex items-center justify-between text-[10px] font-medium text-[#7A6D97] dark:text-[#9E93BF] px-2 -mt-0.5 tabular-nums">
                    {weeklySeries.map(d => (
                      <span
                        key={d.dateKey}
                        className={
                          d.isToday ? 'text-purple-700 dark:text-[#F6E4B0] font-bold' : ''
                        }
                      >
                        {d.dayOfWeek}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t editorial-ruled flex items-center justify-between text-[11.5px] font-semibold text-[#45356E] dark:text-purple-100">
                  <span className="inline-flex items-center gap-1.5 group-hover:text-purple-700 dark:group-hover:text-white transition">
                    <span>順調に伸びています</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-purple-600 dark:text-[#F6E4B0]" />
                  </span>
                  <span className="font-mono-tech text-[10.5px] text-[#6E608D] dark:text-purple-300/80 tabular-nums">
                    MAX <CountUpNumber value={Math.round(maxMins)} duration={850} /> MIN / DAY
                  </span>
                </div>
              </div>
            </div>

            {/* 02 Schedule / Calendar */}
            <div
              className="home-card-pop xl:col-span-4 flex flex-col gap-2.5"
              style={{ animationDelay: '180ms' }}
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tech text-[11px] font-semibold tracking-[0.14em] text-purple-600 dark:text-purple-300">
                    02
                  </span>
                  <span className="w-5 h-[1px] bg-purple-400/60 dark:bg-purple-300/40" />
                  <RubyLabel
                    jp="予定表"
                    en="Schedule"
                    jpClassName="text-xs font-bold tracking-[0.06em] text-[#2D1F52] dark:text-white"
                    enClassName="text-[9.5px] text-purple-600/80 dark:text-purple-200/75"
                  />
                </div>
                <button
                  type="button"
                  onClick={onOpenCalendar || onOpenExamCountdown}
                  className="text-[10.5px] font-semibold text-[#6E608D] dark:text-purple-200/80 hover:text-purple-700 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <span>開く</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="flex-1">
                <HomeCalendarWidget
                  examGoal={examGoal}
                  totalWords={words.length}
                  masteredCount={masteredIds.size}
                  weakCount={weakWordsCount}
                  onOpenCalendar={onOpenCalendar || onOpenExamCountdown}
                />
              </div>
            </div>
          </section>

          {/* Row 2: 03 Quick Access (5) + 04 Next Quest News-Style List (7) */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            {/* 03 Quick Access — Crisp Hairline 2x2 Grid */}
            <div
              className="home-card-pop xl:col-span-5 editorial-card rounded-[20px] p-6 sm:p-7 flex flex-col justify-between gap-5"
              style={{ animationDelay: '260ms' }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tech text-[11px] font-semibold tracking-[0.14em] text-purple-600 dark:text-purple-300">
                    03
                  </span>
                  <span className="w-5 h-[1px] bg-purple-400/60 dark:bg-purple-300/40" />
                  <h2 className="text-sm font-bold text-[#241748] dark:text-white">
                    <RubyLabel
                      jp="クイックアクセス"
                      en="Quick Access"
                      jpClassName="text-sm font-bold"
                      enClassName="text-[10px]"
                    />
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={openLibraryAndScroll}
                  className="text-[11px] font-semibold text-purple-700 dark:text-purple-300 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>もっと見る</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-2 border-t border-l editorial-ruled flex-1">
                <button
                  type="button"
                  onClick={onOpenWordbook}
                  className="home-tile-interactive border-r border-b editorial-ruled p-5 text-left flex flex-col justify-between gap-4 hover:bg-purple-50/75 dark:hover:bg-white/[0.06] cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <BookOpen className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    <ArrowUpRight className="w-3.5 h-3.5 text-purple-300 group-hover:text-purple-600 dark:group-hover:text-purple-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                  </div>
                  <div>
                    <RubyLabel
                      jp="単語帳"
                      en="Vocabulary"
                      jpClassName="text-[14px] font-bold text-[#241748] dark:text-white"
                      enClassName="text-[9.5px]"
                    />
                    <p className="mt-1 text-[10.5px] font-medium text-[#7A6C99] dark:text-purple-200/70 tabular-nums">
                      {masteredIds.size.toLocaleString()} / {words.length.toLocaleString()}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onOpenGrammar || onOpenQuiz}
                  className="home-tile-interactive border-r border-b editorial-ruled p-5 text-left flex flex-col justify-between gap-4 hover:bg-purple-50/75 dark:hover:bg-white/[0.06] cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <BookOpenCheck className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    <ArrowUpRight className="w-3.5 h-3.5 text-purple-300 group-hover:text-purple-600 dark:group-hover:text-purple-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                  </div>
                  <div>
                    <RubyLabel
                      jp={onOpenGrammar ? '英文法' : 'クイズ'}
                      en={onOpenGrammar ? 'Grammar' : 'Quiz'}
                      jpClassName="text-[14px] font-bold text-[#241748] dark:text-white"
                      enClassName="text-[9.5px]"
                    />
                    <p className="mt-1 text-[10.5px] font-medium text-[#7A6C99] dark:text-purple-200/70 tabular-nums">
                      {onOpenGrammar ? `${grammarCount.toLocaleString()} 項目` : 'Challenge'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onOpenNotebook || onOpenSpeedReview || onStart}
                  className="home-tile-interactive border-r border-b editorial-ruled p-5 text-left flex flex-col justify-between gap-4 hover:bg-purple-50/75 dark:hover:bg-white/[0.06] cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    {onOpenNotebook ? (
                      <NotebookPen className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    ) : (
                      <Headphones className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    )}
                    <ArrowUpRight className="w-3.5 h-3.5 text-purple-300 group-hover:text-purple-600 dark:group-hover:text-purple-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                  </div>
                  <div>
                    <RubyLabel
                      jp={onOpenNotebook ? '手書きノート' : 'リスニング'}
                      en={onOpenNotebook ? 'Handwriting' : 'Listening'}
                      jpClassName="text-[14px] font-bold text-[#241748] dark:text-white"
                      enClassName="text-[9.5px]"
                    />
                    <p className="mt-1 text-[10.5px] font-medium text-[#7A6C99] dark:text-purple-200/70">
                      {onOpenNotebook ? '書いて覚える' : '耳から定着'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onOpenExam}
                  className="home-tile-interactive border-r border-b editorial-ruled p-5 text-left flex flex-col justify-between gap-4 hover:bg-purple-50/75 dark:hover:bg-white/[0.06] cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <Trophy className="w-5 h-5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform" />
                    <ArrowUpRight className="w-3.5 h-3.5 text-purple-300 group-hover:text-purple-600 dark:group-hover:text-purple-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                  </div>
                  <div>
                    <RubyLabel
                      jp="模擬テスト"
                      en="Mock Exam"
                      jpClassName="text-[14px] font-bold text-[#241748] dark:text-white"
                      enClassName="text-[9.5px]"
                    />
                    <p className="mt-1 text-[10.5px] font-medium text-[#7A6C99] dark:text-purple-200/70">
                      実力チェック
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* 04 Next Quest — Editorial Hairline List (honohono News vibe) */}
            <div
              className="home-card-pop xl:col-span-7 editorial-card rounded-[20px] p-6 sm:p-7 flex flex-col justify-between gap-5"
              style={{ animationDelay: '360ms' }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tech text-[11px] font-semibold tracking-[0.14em] text-purple-600 dark:text-purple-300">
                    04
                  </span>
                  <span className="w-5 h-[1px] bg-purple-400/60 dark:bg-purple-300/40" />
                  <h2 className="text-sm font-bold text-[#241748] dark:text-white">
                    <RubyLabel
                      jp="次のクエスト"
                      en="Next Quest"
                      jpClassName="text-sm font-bold"
                      enClassName="text-[10px]"
                    />
                  </h2>
                </div>

                <MagneticButton
                  onClick={onOpenQuiz}
                  strength={0.2}
                  className="home-cta-glow px-4 py-1.5 rounded-full bg-gradient-to-r from-[#5B21B6] to-[#9333EA] text-[10.5px] font-bold tracking-[0.06em] text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition"
                >
                  <span>挑戦する</span>
                  <ArrowRight className="w-3 h-3" />
                </MagneticButton>
              </div>

              <div className="border-t editorial-ruled divide-y divide-purple-200/70 dark:divide-purple-400/15 flex-1 flex flex-col justify-center">
                {dailyMissions.map((mission, idx) => {
                  const pct = Math.min(100, Math.round((mission.current / mission.target) * 100));
                  const Icon =
                    mission.id === 'quiz'
                      ? Gamepad2
                      : mission.id === 'handwriting'
                      ? NotebookPen
                      : Zap;
                  return (
                    <div
                      key={mission.id}
                      className="py-4 flex items-center gap-3.5 sm:gap-4"
                    >
                      <span className="font-mono-tech text-[11px] font-semibold text-purple-400 dark:text-purple-300/70 w-5 shrink-0 tabular-nums">
                        0{idx + 1}
                      </span>

                      <div
                        className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${
                          mission.done
                            ? 'bg-emerald-50 dark:bg-emerald-500/18 border-emerald-300/80 dark:border-emerald-400/35 text-emerald-600 dark:text-emerald-300'
                            : 'bg-purple-50/90 dark:bg-purple-500/15 border-purple-200/90 dark:border-purple-400/25 text-purple-700 dark:text-purple-200'
                        }`}
                      >
                        {mission.done ? (
                          <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                        ) : (
                          <Icon className="w-3.5 h-3.5" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-bold text-[#241748] dark:text-white truncate">
                            {mission.label}
                          </span>
                          <span className="text-[11px] font-semibold text-[#7A6D97] dark:text-[#A99DC9] tabular-nums shrink-0">
                            {mission.done ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                達成
                              </span>
                            ) : (
                              `${mission.current} / ${mission.target}`
                            )}
                          </span>
                        </div>
                        <div className="mt-2 h-[4px] w-full rounded-full bg-purple-100/90 dark:bg-white/10 overflow-hidden">
                          <div
                            className={`home-bar-shimmer h-full rounded-full transition-all duration-700 ${
                              mission.done
                                ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                                : 'bg-gradient-to-r from-[#7C3AED] via-[#C026D3] to-[#6D28D9]'
                            }`}
                            style={{ width: `${mission.done ? 100 : pct}%` }}
                          />
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 dark:text-[#F6E4B0] tabular-nums shrink-0 pl-1">
                        <Diamond className="home-twinkle w-3 h-3 fill-purple-500/70 text-purple-700 dark:text-[#F6E4B0]" />
                        +{mission.rewardXp}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t editorial-ruled flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] font-semibold tracking-[0.06em] text-[#6F628B] dark:text-[#A99DC9]">
                  直近7日間の学習スタンプ
                </span>
                <div className="flex items-center gap-1.5" aria-label="7-day activity stamps">
                  {streakInfo.last7Days.map(day => (
                    <div
                      key={day.dateKey}
                      title={`${day.dateKey}${day.active ? ' Done' : ''}`}
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold transition ${
                        day.active
                          ? 'bg-[#2F2157] dark:bg-purple-500/75 text-white'
                          : day.isToday
                          ? 'border border-dashed border-purple-500 text-purple-700 dark:text-[#F6E4B0] bg-purple-50/80 dark:bg-white/5'
                          : 'border editorial-ruled text-[#8E81AB] dark:text-[#7E729E]'
                      }`}
                    >
                      {day.label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 05 Collapsible Academy Library — Editorial Table of Contents */}
          <section
            id="academy-library"
            ref={libraryRef}
            className="home-card-pop border-y editorial-ruled"
            style={{ animationDelay: '440ms' }}
          >
            <button
              type="button"
              onClick={() => setIsMoreLibraryOpen(prev => !prev)}
              aria-expanded={isMoreLibraryOpen}
              className="w-full py-5 px-1 sm:px-2 flex items-center justify-between gap-4 text-left group cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="font-mono-tech text-[11px] font-semibold tracking-[0.14em] text-purple-600 dark:text-purple-300 shrink-0">
                  05
                </span>
                <span className="w-6 h-[1px] bg-purple-400/60 dark:bg-purple-300/40 shrink-0" />
                <div className="min-w-0 flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
                  <RubyLabel
                    jp="教材ライブラリ"
                    en="Academy Library"
                    jpClassName="font-mincho text-lg sm:text-xl font-semibold text-[#1F153B] dark:text-white tracking-[0.04em]"
                    enClassName="text-[10px]"
                  />
                  <span className="text-[11.5px] font-medium text-[#756795] dark:text-[#A99DC9] truncate">
                    英熟語 · 英語構文 · 英文法 · 教科書 · 語源 · 紛らわしい語 · 不規則動詞 · 代名詞
                  </span>
                </div>
              </div>

              <span className="w-8 h-8 rounded-full border editorial-ruled flex items-center justify-center text-[#5A4B80] dark:text-purple-200 group-hover:bg-purple-100/70 dark:group-hover:bg-white/10 transition shrink-0">
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    isMoreLibraryOpen ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </button>

            {isMoreLibraryOpen && (
              <div className="pb-6 pt-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 border-t border-l editorial-ruled bg-white/60 dark:bg-[#1E1639]/55">
                {libraryItems.map(item => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={item.onClick}
                      className="border-r border-b editorial-ruled px-4 py-4 text-left flex items-center justify-between gap-2.5 hover:bg-purple-50/75 dark:hover:bg-white/[0.05] transition cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate">
                            <RubyLabel
                              jp={item.jp}
                              en={item.en}
                              jpClassName="text-[12.5px] font-bold text-[#1E1638] dark:text-white"
                              enClassName="text-[9px]"
                            />
                          </div>
                          <div className="text-[10px] font-medium text-[#7A6C99] dark:text-[#A99DC9] tabular-nums mt-0.5">
                            {item.meta}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-purple-300 group-hover:text-purple-600 dark:group-hover:text-purple-200 group-hover:translate-x-0.5 transition shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Editorial Footer Motto Line (和乃果 + ReeL) */}
          <footer className="pt-4 sm:pt-8 pb-2 flex flex-col items-center text-center gap-3">
            <span className="w-8 h-[1px] bg-purple-400/60 dark:bg-purple-300/40" />
            <p className="font-mincho text-lg sm:text-[22px] tracking-[0.14em] text-[#26184D] dark:text-white/95">
              一歩ずつ、目標のその先へ。
            </p>
            <p className="font-display-serif italic text-[13.5px] tracking-[0.04em] text-purple-600/80 dark:text-purple-200/75">
              Step by step, toward your dreams.
            </p>
            <div className="pt-3 flex items-center gap-2 text-[10px] font-mono-tech tracking-[0.2em] text-[#8475A3] dark:text-purple-200/55 uppercase">
              <span>Leapest</span>
              <span className="w-1 h-1 rounded-full bg-purple-400/70" />
              <span>Study. Grow. Leap.</span>
            </div>
          </footer>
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
