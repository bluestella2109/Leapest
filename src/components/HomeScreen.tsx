import React, { useState, useMemo, useEffect } from 'react';
import {
  Play,
  Settings,
  Volume2,
  VolumeX,
  History,
  BookOpen,
  Shield,
  Clock,
  Eye,
  Flame,
  RefreshCw,
  Sun,
  Moon,
  Gamepad2,
  CheckCircle2,
  Circle,
  Shuffle,
  Sparkles,
  Filter,
  Award,
  Bell,
  Lightbulb,
  Tag,
  FileText,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, LEAP_PARTS, ThemeMode } from '../types';
import { getUserProfile, formatDurationShort, getLearnerRankInfo } from '../utils/history';
import { getSystemNotice } from '../utils/admin';
import { getMasteredWords, toggleWordMastered } from '../utils/wordbook';
import { parseWordEntries, RichBoldText, stripWordMarkup } from '../utils/wordFormat';
import { getWordInsights } from '../utils/wordInsights';
import { speakWord } from '../utils/audio';

interface HomeScreenProps {
  settings: TimerSettings;
  words: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onStart: () => void;
  onOpenQuiz: () => void;
  onOpenSettings: (tab?: 'display' | 'time' | 'range' | 'audio') => void;
  onOpenHistory: () => void;
  onOpenWordbook: () => void;
  onOpenAdmin: () => void;
  onQuickIntervalChange: (sec: number) => void;
  onQuickRangeChange: (start: number, end: number) => void;
  onDisplayModeChange: (mode: ScreenDisplayMode) => void;
  onToggleOnlyUnmemorized: () => void;
  onMasteryChanged: () => void;
  isSyncingSheet?: boolean;
  lastSyncedTime?: number | null;
  onSyncSheet?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  settings,
  words,
  theme,
  onToggleTheme,
  onStart,
  onOpenQuiz,
  onOpenSettings,
  onOpenHistory,
  onOpenWordbook,
  onOpenAdmin,
  onQuickIntervalChange,
  onQuickRangeChange,
  onDisplayModeChange,
  onToggleOnlyUnmemorized,
  onMasteryChanged,
  isSyncingSheet = false,
  onSyncSheet,
}) => {
  const [masteredIds, setMasteredIds] = useState<Set<number>>(() => getMasteredWords());
  const [spotlightSeed, setSpotlightSeed] = useState<number>(() => Math.floor(Math.random() * 10000));

  useEffect(() => {
    setMasteredIds(getMasteredWords());
  }, [words]);

  const profile = getUserProfile();
  const rankInfo = getLearnerRankInfo(profile.xp || 0);
  const noticeText = getSystemNotice();

  const wordsInRange = useMemo(
    () => words.filter(w => w.id >= settings.rangeStart && w.id <= settings.rangeEnd),
    [words, settings.rangeStart, settings.rangeEnd]
  );

  const unmemorizedInRangeCount = useMemo(
    () => wordsInRange.filter(w => !masteredIds.has(w.id)).length,
    [wordsInRange, masteredIds]
  );

  const effectiveTargetCount = settings.onlyUnmemorized ? unmemorizedInRangeCount : wordsInRange.length;

  const estimatedTotalMinutes = Math.max(
    1,
    Math.round((effectiveTargetCount * (settings.intervalSeconds + settings.cooldownSeconds)) / 60)
  );

  const spotlightWord = useMemo(() => {
    const pool = wordsInRange.length > 0 ? wordsInRange : words;
    if (pool.length === 0) return null;
    const unmem = pool.filter(w => !masteredIds.has(w.id));
    const source = unmem.length > 0 ? unmem : pool;
    return source[spotlightSeed % source.length];
  }, [wordsInRange, words, masteredIds, spotlightSeed]);

  const spotlightEntry = useMemo(() => {
    if (!spotlightWord) return null;
    const entries = parseWordEntries(spotlightWord);
    return entries.find(e => e.exampleEn) || entries[0] || null;
  }, [spotlightWord]);

  const spotlightInsights = useMemo(
    () => (spotlightWord ? getWordInsights(spotlightWord) : null),
    [spotlightWord]
  );

  const handleToggleSpotlightMastery = () => {
    if (!spotlightWord) return;
    toggleWordMastered(spotlightWord.id);
    setMasteredIds(new Set(getMasteredWords()));
    onMasteryChanged();
  };

  return (
    <div className="min-h-screen warm-canvas-bg text-[#231709] dark:text-[#FEF7E6] flex flex-col justify-between relative z-10 overflow-x-hidden transition-colors duration-300">
      {/* Warm atmospheric sunlit accents */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="animate-sun-drift absolute -top-28 -left-24 w-[480px] h-[480px] rounded-full bg-amber-300/25 dark:bg-amber-500/10 blur-3xl" />
        <div className="animate-sun-drift absolute top-28 -right-28 w-[420px] h-[420px] rounded-full bg-orange-300/20 dark:bg-orange-600/10 blur-3xl" style={{ animationDelay: '3s' }} />
      </div>

      {/* Single-Row Top Header */}
      <header className="sticky top-0 z-30 border-b border-amber-200/80 dark:border-amber-900/40 bg-[#FFFBF2]/90 dark:bg-[#160F08]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/aistudio/IMG_0087_b7c922d3.png"
              alt="Leapest ロゴ"
              className="w-9 h-9 rounded-full object-cover shadow-md border border-amber-300/70"
            />
            <div className="flex items-baseline gap-2 whitespace-nowrap">
              <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#231709] dark:text-[#FEF7E6]">
                Leapest
              </span>
              <span className="hidden md:inline text-[11px] font-semibold tracking-wider uppercase text-orange-600/85 dark:text-amber-400/85">
                LEAP English Studio
              </span>
            </div>
          </div>

          {/* Zone 2: Single-line Navigation */}
          <nav className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar">
            <button
              onClick={onOpenWordbook}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl hover:bg-amber-100/80 dark:hover:bg-amber-900/30 text-xs font-bold text-[#473114] dark:text-amber-100 flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-orange-600 dark:text-amber-400" />
              <span>単語帳</span>
            </button>

            <button
              onClick={onOpenQuiz}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl hover:bg-amber-100/80 dark:hover:bg-amber-900/30 text-xs font-bold text-orange-700 dark:text-amber-300 flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-orange-500 dark:text-amber-400" />
              <span>ゲーム・クイズ</span>
            </button>

            <button
              onClick={onOpenHistory}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl hover:bg-amber-100/80 dark:hover:bg-amber-900/30 text-xs font-semibold text-[#5C4321] dark:text-amber-200/80 flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">学習履歴</span>
            </button>

            <button
              onClick={() => onOpenSettings('display')}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl hover:bg-amber-100/80 dark:hover:bg-amber-900/30 text-xs font-semibold text-[#5C4321] dark:text-amber-200/80 flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">設定</span>
            </button>

            <button
              onClick={onOpenAdmin}
              className="px-2.5 py-1.5 rounded-xl hover:bg-amber-100/80 dark:hover:bg-amber-900/30 text-xs font-semibold text-[#6E563B] dark:text-amber-300/70 flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
              title="管理者メニュー"
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">管理</span>
            </button>
          </nav>

          {/* Zone 3: Quick Utilities */}
          <div className="flex items-center gap-1.5 shrink-0">
            {onSyncSheet && (
              <button
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="p-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white/90 dark:bg-[#23170B] text-orange-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/40 transition cursor-pointer"
                title="スプレッドシート最新同期"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white/90 dark:bg-[#23170B] text-orange-600 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/40 transition cursor-pointer"
              title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替'}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Optional System Notice Banner */}
      {noticeText && (
        <div className="relative z-10 max-w-5xl mx-auto w-full px-4 sm:px-6 pt-3">
          <div className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-100 to-orange-100 dark:from-amber-950/70 dark:to-orange-950/70 border border-amber-300 dark:border-amber-700/70 text-xs font-semibold text-orange-900 dark:text-amber-100 flex items-center justify-center gap-2 shadow-xs">
            <Bell className="w-3.5 h-3.5 text-orange-600 dark:text-amber-400 shrink-0" />
            <span>{noticeText}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-7 flex flex-col gap-5">
        {/* Clean Unboxed Status Bar + XP Progression */}
        <section className="animate-card-enter bg-white/90 dark:bg-[#1D130A]/90 border border-amber-200/90 dark:border-amber-900/50 rounded-2xl px-4 sm:px-5 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#5C4321] dark:text-amber-100/85">
            <span className="inline-flex items-center gap-1.5 font-bold text-orange-700 dark:text-amber-300">
              <Award className="w-4 h-4 text-orange-500" />
              <span>Lv.{rankInfo.level} {rankInfo.title}</span>
            </span>
            <span className="text-amber-400 dark:text-amber-700">·</span>
            <span className="inline-flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-orange-500" />
              <span>連続 <strong className="font-mono text-[#231709] dark:text-white">{profile.streakDays}日</strong></span>
            </span>
            <span className="text-amber-400 dark:text-amber-700">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>今日 <strong className="font-mono text-[#231709] dark:text-white">{formatDurationShort(profile.todayStudySeconds)}</strong></span>
            </span>
            <span className="text-amber-400 dark:text-amber-700">·</span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                暗記済み <strong className="font-mono text-[#231709] dark:text-white">{masteredIds.size}</strong> / {words.length}語
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:w-52 shrink-0">
            <span className="text-[11px] font-mono font-bold text-orange-700 dark:text-amber-300 whitespace-nowrap">
              {profile.xp || 0} XP
            </span>
            <div className="flex-1 h-2 bg-amber-100 dark:bg-amber-950/70 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500 rounded-full"
                style={{ width: `${Math.max(8, rankInfo.progressPct)}%` }}
              />
            </div>
          </div>
        </section>

        {/* Display Mode Switcher (Interactive Button Pair) */}
        <section className="flex flex-col items-center gap-1.5">
          <div className="inline-flex p-1.5 rounded-2xl bg-amber-100/80 dark:bg-[#23170B] border border-amber-200 dark:border-amber-800/60 shadow-inner gap-1">
            <button
              type="button"
              onClick={() => onDisplayModeChange('timer_only')}
              className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
                settings.displayMode === 'timer_only'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-orange-500/20'
                  : 'text-[#6E563B] dark:text-amber-200/75 hover:text-[#231709] dark:hover:text-white'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>タイマーのみ（単語番号）</span>
            </button>

            <button
              type="button"
              onClick={() => onDisplayModeChange('word_and_timer')}
              className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
                settings.displayMode === 'word_and_timer'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-orange-500/20'
                  : 'text-[#6E563B] dark:text-amber-200/75 hover:text-[#231709] dark:hover:text-white'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>単語＋意味・例文＋タイマー</span>
            </button>
          </div>
          <p className="text-[11px] text-[#6E563B] dark:text-amber-200/70 font-medium">
            {settings.displayMode === 'timer_only'
              ? '手元の紙のLEAP単語帳を開きながら、ペースメーカーとして学習できます'
              : '画面に英単語・意味①②・対応例文・日本語訳を表示しながらテンポ良く学習できます'}
          </p>
        </section>

        {/* Main Studio Grid: Chronograph + Quick Setup & English Spotlight */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left/Main Column: Chronograph + Start Deck */}
          <div className="lg:col-span-7 animate-card-enter bg-white/95 dark:bg-[#1B1209]/95 border border-amber-200/90 dark:border-amber-800/50 rounded-3xl p-5 sm:p-7 shadow-xl shadow-amber-900/5 dark:shadow-black/40 flex flex-col justify-between gap-5">
            {/* Chronograph Display */}
            <div className="text-center space-y-2 py-2 border-b border-amber-100 dark:border-amber-900/40 pb-5">
              <div className="text-[11px] font-mono font-bold uppercase tracking-[0.28em] text-orange-600 dark:text-amber-400">
                WORD INTERVAL CHRONOGRAPH
              </div>
              <div className="flex items-baseline justify-center gap-2">
                <span className="font-7seg text-6xl sm:text-7xl font-bold italic text-[#231709] dark:text-amber-300 digital-glow-amber select-none">
                  {settings.intervalSeconds.toFixed(2)}
                </span>
                <span className="text-sm font-mono font-bold text-[#6E563B] dark:text-amber-400/80">SEC</span>
              </div>

              {/* Quick Duration Buttons */}
              <div className="flex items-center justify-center flex-wrap gap-1.5 pt-2">
                {[5, 7, 10, 12, 15, 20].map(sec => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onQuickIntervalChange(sec)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${
                      settings.intervalSeconds === sec
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white border-orange-500 shadow-sm'
                        : 'bg-amber-50/80 dark:bg-[#261A0E] border-amber-200 dark:border-amber-800/60 text-[#5C4321] dark:text-amber-200 hover:border-amber-400'
                    }`}
                  >
                    {sec}秒
                  </button>
                ))}
              </div>
            </div>

            {/* Range Selection & Unmemorized Filter */}
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-[#473114] dark:text-amber-200">
                  学習範囲 (No. {settings.rangeStart} 〜 {settings.rangeEnd})
                </span>
                <span className="text-xs font-mono text-[#6E563B] dark:text-amber-300/80">
                  対象 <strong className="text-orange-700 dark:text-amber-300">{effectiveTargetCount}語</strong> · 約{estimatedTotalMinutes}分
                </span>
              </div>

              {/* Part Quick Selectors */}
              <div className="flex flex-wrap gap-1.5">
                {LEAP_PARTS.map(part => {
                  const isActive = settings.rangeStart === part.start && settings.rangeEnd === part.end;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onQuickRangeChange(part.start, part.end)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        isActive
                          ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                          : 'bg-amber-50/70 dark:bg-[#261A0E] border-amber-200 dark:border-amber-800/50 text-[#5C4321] dark:text-amber-200 hover:border-amber-400'
                      }`}
                    >
                      {part.shortName}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => onQuickRangeChange(1, words.length)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    settings.rangeStart === 1 && settings.rangeEnd === words.length
                      ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                      : 'bg-amber-50/70 dark:bg-[#261A0E] border-amber-200 dark:border-amber-800/50 text-[#5C4321] dark:text-amber-200 hover:border-amber-400'
                  }`}
                >
                  全単語
                </button>
              </div>

              {/* Unmemorized-Only Filter Toggle */}
              <button
                type="button"
                onClick={onToggleOnlyUnmemorized}
                className={`w-full p-3.5 rounded-2xl border-2 text-left flex items-center justify-between transition cursor-pointer ${
                  settings.onlyUnmemorized
                    ? 'bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/70 dark:to-orange-950/70 border-orange-500 text-[#231709] dark:text-white shadow-sm'
                    : 'bg-amber-50/50 dark:bg-[#24180C] border-amber-200/80 dark:border-amber-900/50 text-[#5C4321] dark:text-amber-200/85 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2 rounded-xl transition ${
                      settings.onlyUnmemorized
                        ? 'bg-orange-500 text-white'
                        : 'bg-white dark:bg-[#181008] text-orange-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50'
                    }`}
                  >
                    <Filter className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-bold flex items-center gap-2">
                      <span>未暗記の単語のみに絞り込む</span>
                      <span className="font-mono text-[11px] text-orange-700 dark:text-amber-300">
                        (残り {unmemorizedInRangeCount}語)
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6E563B] dark:text-amber-200/70">
                      暗記済みチェックが付いていない単語だけを出題します
                    </p>
                  </div>
                </div>
                <div
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    settings.onlyUnmemorized ? 'bg-orange-500' : 'bg-amber-200 dark:bg-amber-900/70'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      settings.onlyUnmemorized ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </button>
            </div>

            {/* Primary Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={onStart}
                className="py-4 px-5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2.5 transition transform hover:-translate-y-0.5 active:scale-98 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>タイマー開始</span>
              </button>

              <button
                type="button"
                onClick={onOpenQuiz}
                className="py-4 px-5 rounded-2xl bg-[#2B1C0B] dark:bg-amber-400 hover:opacity-95 text-amber-100 dark:text-[#1D1206] font-extrabold text-sm sm:text-base shadow-lg flex items-center justify-center gap-2.5 transition transform hover:-translate-y-0.5 active:scale-98 cursor-pointer"
              >
                <Gamepad2 className="w-5 h-5" />
                <span>英語ゲーム & クイズ (8種)</span>
              </button>
            </div>
          </div>

          {/* Right Column: English Word Spotlight (Immersion Card) */}
          <div className="lg:col-span-5 animate-card-enter bg-white/95 dark:bg-[#1B1209]/95 border border-amber-200/90 dark:border-amber-800/50 rounded-3xl p-5 sm:p-6 shadow-xl shadow-amber-900/5 dark:shadow-black/40 flex flex-col justify-between gap-4" style={{ animationDelay: '80ms' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-orange-500 dark:text-amber-400" />
                <span className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-orange-700 dark:text-amber-300">
                  ENGLISH SPOTLIGHT
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSpotlightSeed(s => s + 1)}
                  className="p-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-[#261A0E] text-orange-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition cursor-pointer"
                  title="別の単語を表示"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
                {spotlightWord && (
                  <button
                    type="button"
                    onClick={() => speakWord(spotlightWord.word)}
                    className="p-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-[#261A0E] text-orange-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition cursor-pointer"
                    title="英語発音を聞く"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {spotlightWord ? (
              <div className="space-y-4 flex-1 flex flex-col justify-center">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-orange-600 dark:text-amber-400">
                      No. {spotlightWord.id}
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleSpotlightMastery}
                      className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                        masteredIds.has(spotlightWord.id)
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-[#261A0E] border-amber-300 dark:border-amber-700 text-orange-700 dark:text-amber-300 hover:border-orange-400'
                      }`}
                    >
                      {masteredIds.has(spotlightWord.id) ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>暗記済み</span>
                        </>
                      ) : (
                        <>
                          <Circle className="w-3.5 h-3.5" />
                          <span>未暗記</span>
                        </>
                      )}
                    </button>
                  </div>

                  <h2
                    onClick={() => speakWord(spotlightWord.word)}
                    className="font-editorial text-3xl sm:text-4xl font-bold text-[#231709] dark:text-white tracking-tight cursor-pointer hover:text-orange-700 dark:hover:text-amber-300 transition"
                  >
                    <RichBoldText
                      text={spotlightWord.word}
                      boldClassName="font-extrabold underline decoration-amber-400 decoration-2 underline-offset-4"
                    />
                  </h2>

                  {spotlightEntry && (
                    <p className="text-sm font-semibold text-[#473114] dark:text-amber-100/90 leading-relaxed">
                      {spotlightEntry.posTag && (
                        <span className="font-mono text-xs text-orange-600 dark:text-amber-400 mr-1.5">
                          {spotlightEntry.posTag}
                        </span>
                      )}
                      {stripWordMarkup(spotlightEntry.meaningText)}
                    </p>
                  )}
                </div>

                {spotlightEntry?.exampleEn && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-[#24180C] border border-amber-200/80 dark:border-amber-900/50 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs sm:text-sm font-medium text-[#2D1D0A] dark:text-amber-100 leading-relaxed">
                        <RichBoldText
                          text={spotlightEntry.exampleEn}
                          boldClassName="font-extrabold text-orange-700 dark:text-amber-300 underline decoration-amber-400 decoration-2 underline-offset-2"
                        />
                      </p>
                      <button
                        type="button"
                        onClick={() => speakWord(spotlightEntry.exampleEn || '')}
                        className="p-1.5 rounded-lg text-orange-600 dark:text-amber-400 hover:bg-amber-200/60 dark:hover:bg-amber-900/50 transition shrink-0 cursor-pointer"
                        title="例文を発音"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {spotlightEntry.exampleJp && (
                      <p className="text-xs text-[#6E563B] dark:text-amber-200/70">
                        <RichBoldText text={spotlightEntry.exampleJp} />
                      </p>
                    )}
                  </div>
                )}

                {spotlightInsights && (
                  <div className="p-3 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50/70 dark:from-[#261A0D] dark:to-[#1F140A] border border-amber-200/80 dark:border-amber-800/50 space-y-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 font-bold text-orange-700 dark:text-amber-300">
                      <Tag className="w-3 h-3" />
                      <span>{spotlightInsights.topic}</span>
                    </div>
                    <div className="flex items-start gap-1.5 text-[#3B2810] dark:text-amber-100/90 leading-snug">
                      <Lightbulb className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-0.5" />
                      <span>
                        <strong className="mr-1">覚え方:</strong>
                        {spotlightInsights.memoryTip}
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5 text-[#6E563B] dark:text-amber-200/75 leading-snug">
                      <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="mr-1">備考:</strong>
                        {spotlightInsights.grammarNote}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-[#6E563B] dark:text-amber-300/70">
                単語データを読み込み中...
              </div>
            )}

            <div className="pt-3 border-t border-amber-100 dark:border-amber-900/40 flex items-center justify-between text-[11px] text-[#6E563B] dark:text-amber-300/75">
              <span className="inline-flex items-center gap-1.5">
                {settings.soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-orange-600 dark:text-amber-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>サウンド: {settings.soundEnabled ? settings.soundType : 'OFF'}</span>
              </span>
              <button
                type="button"
                onClick={onOpenWordbook}
                className="font-bold text-orange-700 dark:text-amber-300 hover:underline cursor-pointer"
              >
                単語帳で全件見る →
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Footer Shortcut Legend (Clean, Zero Emojis, No Ranking Shortcuts) */}
      <footer className="relative z-10 max-w-5xl mx-auto w-full px-4 sm:px-6 pb-5 pt-1 text-center text-[11px] text-[#7A6144] dark:text-amber-300/60 font-mono">
        <span>Space: タイマー開始 · Q: ゲーム&クイズ · W: 単語帳 · H: 履歴 · S: 設定 · A: 管理者</span>
      </footer>
    </div>
  );
};
