import React, { useState, useMemo, useEffect } from 'react';
import {
  Play,
  BookOpen,
  Gamepad2,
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
  Timer,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode, ExamGoal } from '../types';
import { getUserProfile, getLearnerRankInfo, formatDurationShort, getDaysUntilExam } from '../utils/history';
import { getSystemNotice } from '../utils/admin';
import { getMasteredWords, getWeakWords } from '../utils/wordbook';
import { speakWord } from '../utils/audio';
import { PublishedWordTip, WORD_TIP_CATEGORY_LABELS } from '../utils/wordTipsService';
import { HamburgerMenuDrawer } from './HamburgerMenuDrawer';
import academyPainting from '../assets/paintings/school_of_athens.jpg';

type LibraryTab = 'decks' | 'training' | 'reference';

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
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('decks');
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
  const profile = useMemo(() => getUserProfile(), [words, masteredIds.size]);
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

  const deckCards = [
    {
      id: 'words',
      title: '英単語',
      subtitle: `${masteredIds.size.toLocaleString()} / ${words.length.toLocaleString()} 語`,
      meta: `${masteryPct}% 習得`,
      icon: BookOpen,
      onClick: onOpenWordbook,
    },
    ...(onOpenIdioms
      ? [
          {
            id: 'idioms',
            title: '英熟語',
            subtitle: `${idiomMasteredCount.toLocaleString()} / ${idiomsCount.toLocaleString()} 件`,
            meta: `${idiomsCount > 0 ? Math.round((idiomMasteredCount / idiomsCount) * 100) : 0}% 習得`,
            icon: Zap,
            onClick: onOpenIdioms,
          },
        ]
      : []),
    ...(onOpenSyntax
      ? [
          {
            id: 'syntax',
            title: '英語構文',
            subtitle: `${syntaxMasteredCount.toLocaleString()} / ${syntaxCount.toLocaleString()} 件`,
            meta: `${syntaxCount > 0 ? Math.round((syntaxMasteredCount / syntaxCount) * 100) : 0}% 習得`,
            icon: Layers,
            onClick: onOpenSyntax,
          },
        ]
      : []),
    ...(onOpenGrammar
      ? [
          {
            id: 'grammar',
            title: '論表例文',
            subtitle: `${grammarCount.toLocaleString()} 文`,
            meta: '暗記例文',
            icon: BookOpenCheck,
            onClick: onOpenGrammar,
          },
        ]
      : []),
  ];

  const trainingCards = [
    {
      id: 'timer',
      title: 'タイマー学習',
      subtitle: '一定テンポで反復暗記',
      meta: '集中モード',
      icon: Timer,
      onClick: onStart,
    },
    ...(onOpenNotebook
      ? [
          {
            id: 'notebook',
            title: '手書きノート',
            subtitle: '英語4線罫線で書いて定着',
            meta: '書く練習',
            icon: NotebookPen,
            onClick: onOpenNotebook,
          },
        ]
      : []),
    {
      id: 'exam',
      title: '本番模試',
      subtitle: '範囲指定テストで実力確認',
      meta: '実践演習',
      icon: ClipboardCheck,
      onClick: onOpenExam,
    },
    ...(onOpenSpeedReview
      ? [
          {
            id: 'speed',
            title: '10問スピード復習',
            subtitle: 'スキマ時間でサクッと復習',
            meta: '短時間',
            icon: Zap,
            onClick: onOpenSpeedReview,
          },
        ]
      : []),
  ];

  const referenceCards = [
    ...(onOpenEtymology
      ? [
          {
            id: 'etymology',
            title: '語源・接辞一覧',
            subtitle: '接頭辞・語根・接尾辞から推測',
            meta: '図鑑',
            icon: Puzzle,
            onClick: onOpenEtymology,
          },
        ]
      : []),
    ...(onOpenConfusable
      ? [
          {
            id: 'confusable',
            title: '似た単語の比較帳',
            subtitle: 'スペルや意味が紛らわしい語',
            meta: '比較',
            icon: ArrowLeftRight,
            onClick: onOpenConfusable,
          },
        ]
      : []),
    ...(onOpenIrregularVerbs
      ? [
          {
            id: 'verbs',
            title: '不規則動詞 活用表',
            subtitle: '原形・過去・過去分詞を一覧確認',
            meta: '活用表',
            icon: Table2,
            onClick: onOpenIrregularVerbs,
          },
        ]
      : []),
    ...(onOpenPronouns
      ? [
          {
            id: 'pronouns',
            title: '人称代名詞 一覧表',
            subtitle: '主格・所有格・目的格を整理',
            meta: '文法表',
            icon: Users,
            onClick: onOpenPronouns,
          },
        ]
      : []),
  ];

  const activeLibraryCards =
    libraryTab === 'decks'
      ? deckCards
      : libraryTab === 'training'
      ? trainingCards
      : referenceCards;

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#FAF8FE] dark:bg-[#100B1B] text-[#1F1432] dark:text-[#F6F2FF] flex flex-col">
      {/* Zone 1–3 Clean Single-Row Header */}
      <header className="sticky top-0 z-30 h-16 bg-[#FAF8FE]/88 dark:bg-[#100B1B]/88 backdrop-blur-md border-b border-[#E9DFF5] dark:border-purple-900/50">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest"
              className="w-8 h-8 rounded-lg object-cover border border-[#C9A45C]/50"
            />
            <span className="text-lg font-extrabold tracking-tight text-[#1F1432] dark:text-white">
              Leapest
            </span>
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav
            aria-label="メインナビゲーション"
            className="hidden md:flex items-center gap-7"
          >
            <button
              type="button"
              onClick={onOpenWordbook}
              className="text-sm font-semibold text-[#4D3B6C] dark:text-purple-200/85 hover:text-[#1F1432] dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              単語図鑑
            </button>
            {onOpenNotebook && (
              <button
                type="button"
                onClick={onOpenNotebook}
                className="text-sm font-semibold text-[#4D3B6C] dark:text-purple-200/85 hover:text-[#1F1432] dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                手書きノート
              </button>
            )}
            <button
              type="button"
              onClick={onOpenQuiz}
              className="text-sm font-semibold text-[#4D3B6C] dark:text-purple-200/85 hover:text-[#1F1432] dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              クエスト
            </button>
            {onOpenWordTips && (
              <button
                type="button"
                onClick={onOpenWordTips}
                className="text-sm font-semibold text-[#4D3B6C] dark:text-purple-200/85 hover:text-[#1F1432] dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                配信メモ
              </button>
            )}
          </nav>

          {/* Zone 3: Minimal Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenQuickSearch && (
              <button
                type="button"
                onClick={onOpenQuickSearch}
                className="p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition cursor-pointer"
                aria-label="単語を検索"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition cursor-pointer"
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
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DFD2F2] dark:border-purple-800/70 bg-white dark:bg-[#19112A] hover:bg-purple-50 dark:hover:bg-[#23183A] text-xs font-bold text-[#2A1B47] dark:text-purple-100 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
              <span className="hidden sm:inline">メニュー</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-9 space-y-8 sm:space-y-10 pb-24 md:pb-12">
        {/* Optional Admin Notice */}
        {noticeText && (
          <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white dark:bg-[#181128] border border-[#E6DAF5] dark:border-purple-800/60 text-xs sm:text-sm text-[#3E2D5C] dark:text-purple-100">
            <Bell className="w-4 h-4 text-[#A97F2E] dark:text-amber-300 shrink-0" />
            <p className="leading-snug">{noticeText}</p>
          </div>
        )}

        {/* Hero Salon: Clean Split with Painting */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.16] text-[#1F1432] dark:text-white [text-wrap:balance]">
              言葉を磨き、
              <br />
              確かな記憶へ。
            </h1>
            <p className="text-sm sm:text-[15px] text-[#5D4B7A] dark:text-purple-200/80 leading-relaxed max-w-md">
              タイマー反復・手書き演習・覚え方メモをひとつに。
              迷わず今日の学習を始められます。
            </p>

            {/* Primary + Secondary CTAs Only */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStart}
                className="px-6 py-3 rounded-xl bg-[#2B1B47] hover:bg-[#3A255F] dark:bg-purple-600 dark:hover:bg-purple-500 text-white text-sm font-bold flex items-center gap-2 shadow-sm transition cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>タイマー学習</span>
              </button>
              <button
                type="button"
                onClick={onOpenQuiz}
                className="px-5 py-3 rounded-xl border border-[#D8C9EE] dark:border-purple-700 bg-white dark:bg-[#19112A] hover:bg-purple-50 dark:hover:bg-[#23183A] text-[#2B1B47] dark:text-purple-100 text-sm font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>クエストに挑戦</span>
              </button>
            </div>

            {/* Quiet Inline Links */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-[#6E5B8C] dark:text-purple-300/80 pt-1">
              {onOpenNotebook && (
                <button
                  type="button"
                  onClick={onOpenNotebook}
                  className="hover:text-[#1F1432] dark:hover:text-white transition cursor-pointer"
                >
                  手書きノート
                </button>
              )}
              {onOpenSpeedReview && (
                <>
                  <span aria-hidden="true" className="opacity-35">·</span>
                  <button
                    type="button"
                    onClick={onOpenSpeedReview}
                    className="hover:text-[#1F1432] dark:hover:text-white transition cursor-pointer"
                  >
                    10問スピード復習
                  </button>
                </>
              )}
              <span aria-hidden="true" className="opacity-35">·</span>
              <button
                type="button"
                onClick={onOpenExamCountdown}
                className="hover:text-[#1F1432] dark:hover:text-white transition cursor-pointer tabular-nums"
              >
                {examGoal && examDaysLeft !== null
                  ? `${examGoal.title} あと${examDaysLeft}日`
                  : '試験日を設定'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-[#E2D5F0] dark:border-purple-800/60 shadow-lg bg-[#231936]">
              <img
                src={academyPainting}
                alt="アテナイの学堂"
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#19102B]/35 via-transparent to-transparent"
              />
            </div>
          </div>
        </section>

        {/* Balanced 2-Column Row: Chronicle + Latest Admin Word Tips */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Learning Chronicle */}
          <div className="lg:col-span-5 rounded-2xl border border-[#E8DDF5] dark:border-purple-800/60 bg-white dark:bg-[#181128] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-[#7A6699] dark:text-purple-300/75 tracking-wider">
                    学習の記録
                  </div>
                  <div className="text-lg font-extrabold text-[#1F1432] dark:text-white mt-0.5 tabular-nums">
                    Lv.{rankInfo.level} {rankInfo.title}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="text-xs font-semibold text-[#6E5B8C] dark:text-purple-300 hover:text-[#1F1432] dark:hover:text-white flex items-center gap-0.5 cursor-pointer shrink-0"
                >
                  <span>統計</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                <div className="h-1.5 rounded-full bg-[#EFE7FA] dark:bg-purple-950 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#5D3D99] to-[#C9A45C] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(4, rankInfo.progressPct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#7A6699] dark:text-purple-300/75 tabular-nums">
                  <span>{(profile.xp || 0).toLocaleString()} XP</span>
                  <span>次のLvまで {xpToNext.toLocaleString()} XP</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-4 pt-4 border-t border-[#F0E8F9] dark:border-purple-900/50">
              <div>
                <div className="text-[11px] text-[#7A6699] dark:text-purple-300/75">暗記達成</div>
                <div className="text-xl font-extrabold text-[#1F1432] dark:text-white tabular-nums mt-0.5">
                  {masteryPct}
                  <span className="text-xs font-semibold text-[#7A6699] dark:text-purple-300/75 ml-0.5">%</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#7A6699] dark:text-purple-300/75">連続学習</div>
                <div className="text-xl font-extrabold text-[#1F1432] dark:text-white tabular-nums mt-0.5">
                  {profile.streakDays || 0}
                  <span className="text-xs font-semibold text-[#7A6699] dark:text-purple-300/75 ml-0.5">日</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#7A6699] dark:text-purple-300/75">累計時間</div>
                <div className="text-xl font-extrabold text-[#1F1432] dark:text-white tabular-nums mt-0.5">
                  {formatDurationShort(profile.totalStudySeconds || 0)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#7A6699] dark:text-purple-300/75">要復習</div>
                <div className="text-xl font-extrabold text-[#1F1432] dark:text-white tabular-nums mt-0.5">
                  {weakWordsCount.toLocaleString()}
                  <span className="text-xs font-semibold text-[#7A6699] dark:text-purple-300/75 ml-0.5">語</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Latest Published Word Tips */}
          <div className="lg:col-span-7 rounded-2xl border border-[#E8DDF5] dark:border-purple-800/60 bg-white dark:bg-[#181128] p-5 sm:p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F0E8F9] dark:border-purple-900/50">
              <div className="flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-[#6B46C1] dark:text-purple-300" />
                <h2 className="text-sm font-extrabold text-[#1F1432] dark:text-white">
                  最新の配信メモ・覚え方
                </h2>
              </div>
              {onOpenWordTips && (
                <button
                  type="button"
                  onClick={onOpenWordTips}
                  className="text-xs font-semibold text-[#6E5B8C] dark:text-purple-300 hover:text-[#1F1432] dark:hover:text-white flex items-center gap-0.5 cursor-pointer shrink-0"
                >
                  <span>すべて見る</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {latestTips.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                <p className="text-sm text-[#6E5B8C] dark:text-purple-300/80">
                  まだ配信された覚え方はありません。
                </p>
                <p className="text-xs text-[#907EAD] dark:text-purple-400/70 mt-1">
                  管理画面の「覚え方配信」から届けると、ここに即時表示されます。
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#F0E8F9] dark:divide-purple-900/50 flex-1">
                {latestTips.map(item => (
                  <div key={item.id} className="py-3.5 flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenWordTips?.()}
                      className="min-w-0 flex-1 text-left space-y-1 cursor-pointer group"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {item.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}
                        <span className="text-sm font-extrabold text-[#1F1432] dark:text-white group-hover:text-purple-700 dark:group-hover:text-purple-300 transition">
                          {item.word}
                        </span>
                        <span className="text-xs font-semibold text-[#5D4B7A] dark:text-purple-200/85">
                          {item.meaning}
                        </span>
                        <span className="text-[11px] text-[#8E7BAA] dark:text-purple-400/75">
                          {WORD_TIP_CATEGORY_LABELS[item.category]}
                        </span>
                      </div>
                      <p className="text-xs text-[#554272] dark:text-purple-200/80 line-clamp-2 leading-relaxed">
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
          </div>
        </section>

        {/* Consolidated Learning Library with 3 Clean Segmented Tabs */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-[#1F1432] dark:text-white">
              学習ライブラリ
            </h2>
            <div
              role="tablist"
              aria-label="学習カテゴリ"
              className="inline-flex p-1 rounded-xl bg-[#EFE8F8] dark:bg-[#1E1533] border border-[#E3D6F2] dark:border-purple-800/60"
            >
              {([
                { id: 'decks', label: '主要デッキ' },
                { id: 'training', label: 'トレーニング' },
                { id: 'reference', label: 'リファレンス' },
              ] as const).map(tab => {
                const active = libraryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setLibraryTab(tab.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-purple-600 text-[#1F1432] dark:text-white shadow-xs'
                        : 'text-[#5D4B7A] dark:text-purple-200/75 hover:text-[#1F1432] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {activeLibraryCards.map(card => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={card.onClick}
                  className="group rounded-2xl border border-[#E8DDF5] dark:border-purple-800/60 bg-white dark:bg-[#181128] hover:border-[#C5AEE6] dark:hover:border-purple-600 p-5 text-left flex flex-col justify-between gap-4 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#F3ECFC] dark:bg-purple-900/40 text-[#5A3996] dark:text-purple-300 flex items-center justify-center">
                      <Icon className="w-[18px] h-[18px]" />
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#A492C0] dark:text-purple-400/70 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-extrabold text-[#1F1432] dark:text-white">
                      {card.title}
                    </div>
                    <div className="text-xs text-[#6E5B8C] dark:text-purple-300/80 tabular-nums">
                      {card.subtitle}
                    </div>
                    <div className="text-[11px] font-semibold text-[#917DAE] dark:text-purple-400/75 pt-0.5 tabular-nums">
                      {card.meta}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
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
