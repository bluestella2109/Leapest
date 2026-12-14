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
  BarChart3,
  Calendar,
  Swords,
  Crown,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, LEAP_PARTS, ThemeMode } from '../types';
import {
  getUserProfile,
  getStoredSessions,
  getStudyDaysStats,
  getMasteryRateByPart,
  formatDurationShort,
  getLearnerRankInfo,
} from '../utils/history';
import { getSystemNotice } from '../utils/admin';
import { getMasteredWords, toggleWordMastered, getDailyNewMasteredMap } from '../utils/wordbook';
import { parseWordEntries, RichBoldText, stripWordMarkup } from '../utils/wordFormat';
import { getWordInsights } from '../utils/wordInsights';
import { speakWord } from '../utils/audio';
import { RpgFrameCorners, RpgArcaneRing, RpgSigilDivider } from './RpgDecorations';

interface HomeScreenProps {
  settings: TimerSettings;
  words: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onStart: () => void;
  onOpenQuiz: () => void;
  onOpenDashboard: () => void;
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
  onOpenDashboard,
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
  const [xpPop, setXpPop] = useState<boolean>(false);

  useEffect(() => {
    setMasteredIds(getMasteredWords());
  }, [words]);

  const profile = getUserProfile();
  const sessions = useMemo(() => getStoredSessions(), [words, masteredIds.size]);
  const dailyNewMap = useMemo(() => getDailyNewMasteredMap(), [masteredIds.size]);
  const studyDaysStats = useMemo(
    () => getStudyDaysStats(sessions, dailyNewMap),
    [sessions, dailyNewMap]
  );
  const partMasteryStats = useMemo(
    () => getMasteryRateByPart(words, masteredIds),
    [words, masteredIds]
  );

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
    const nowMastered = toggleWordMastered(spotlightWord.id);
    setMasteredIds(new Set(getMasteredWords()));
    if (nowMastered) {
      setXpPop(true);
      setTimeout(() => setXpPop(false), 1000);
    }
    onMasteryChanged();
  };

  const overallMasteryPct =
    words.length > 0 ? Math.round((masteredIds.size / words.length) * 1000) / 10 : 0;

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col justify-between relative z-10 overflow-x-hidden transition-colors duration-300">
      {/* Soft Pale Purple Atmospheric Orbs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="animate-sun-drift absolute -top-28 -left-24 w-[480px] h-[480px] rounded-full bg-purple-300/35 dark:bg-purple-600/15 blur-3xl" />
        <div
          className="animate-sun-drift absolute top-28 -right-28 w-[420px] h-[420px] rounded-full bg-violet-300/30 dark:bg-violet-600/15 blur-3xl"
          style={{ animationDelay: '3s' }}
        />
      </div>

      {/* Single-Row Top Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF]/90 dark:bg-[#120D1D]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-9 h-9 rounded-full object-cover shadow-md border-2 border-purple-300/80 dark:border-purple-600/70"
            />
            <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#241738] dark:text-[#F7F3FF] whitespace-nowrap">
              Leapest
            </span>
          </div>

          {/* Zone 2: Single-line Navigation */}
          <nav className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar">
            <button
              onClick={onOpenDashboard}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-purple-100/80 dark:bg-purple-900/40 hover:bg-purple-200/80 dark:hover:bg-purple-800/50 text-xs font-bold text-purple-800 dark:text-purple-200 flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300" />
              <span>統計ボード</span>
            </button>

            <button
              onClick={onOpenWordbook}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl hover:bg-purple-100/80 dark:hover:bg-purple-900/35 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span>単語帳</span>
            </button>

            <button
              onClick={onOpenQuiz}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl hover:bg-purple-100/80 dark:hover:bg-purple-900/35 text-xs font-bold text-violet-700 dark:text-purple-300 flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-violet-600 dark:text-purple-400" />
              <span>クエスト</span>
            </button>

            <button
              onClick={onOpenHistory}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl hover:bg-purple-100/80 dark:hover:bg-purple-900/35 text-xs font-semibold text-[#5D4B7A] dark:text-purple-200/80 flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">履歴</span>
            </button>

            <button
              onClick={() => onOpenSettings('display')}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl hover:bg-purple-100/80 dark:hover:bg-purple-900/35 text-xs font-semibold text-[#5D4B7A] dark:text-purple-200/80 flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">設定</span>
            </button>

            <button
              onClick={onOpenAdmin}
              className="px-2.5 py-1.5 rounded-xl hover:bg-purple-100/80 dark:hover:bg-purple-900/35 text-xs font-semibold text-[#6D5B8A] dark:text-purple-300/75 flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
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
                className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white/90 dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer"
                title="スプレッドシート最新同期"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white/90 dark:bg-[#1E1533] text-purple-600 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer"
              title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替'}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Optional System Notice Banner */}
      {noticeText && (
        <div className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 pt-3">
          <div className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-purple-100 to-violet-100 dark:from-purple-950/70 dark:to-violet-950/70 border border-purple-300 dark:border-purple-700/70 text-xs font-semibold text-purple-900 dark:text-purple-100 flex items-center justify-center gap-2 shadow-xs">
            <Bell className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0" />
            <span>{noticeText}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-6 flex flex-col gap-5">
        {/* RPG Player Status HUD */}
        <section className="relative animate-card-enter bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/60 rounded-3xl px-4 sm:px-6 py-4 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-400 via-violet-500 to-indigo-500 text-white flex items-center justify-center shadow-md shadow-purple-500/25">
                <Crown className="w-6 h-6" />
              </div>
              <span className="font-mono text-[10px] font-extrabold text-purple-900 dark:text-white bg-purple-200 dark:bg-purple-700 px-1.5 py-0.5 rounded-md absolute -bottom-1.5 -right-1.5 border border-white dark:border-[#1B142B] shadow-xs">
                Lv.{rankInfo.level}
              </span>
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm sm:text-base font-extrabold text-[#241738] dark:text-white">
                  {rankInfo.title}
                </span>
                <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-300">
                  · {(profile.xp || 0).toLocaleString()} XP
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#5D4B7A] dark:text-purple-200/85">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>
                    学習日数 <strong className="font-mono text-[#241738] dark:text-white">{studyDaysStats.totalStudyDays}日</strong>
                  </span>
                </span>
                <span className="text-purple-300 dark:text-purple-700">·</span>
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-violet-500" />
                  <span>
                    連続 <strong className="font-mono text-[#241738] dark:text-white">{profile.streakDays}日</strong>
                  </span>
                </span>
                <span className="text-purple-300 dark:text-purple-700">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />
                  <span>
                    今日 <strong className="font-mono text-[#241738] dark:text-white">{formatDurationShort(profile.todayStudySeconds)}</strong>
                  </span>
                </span>
                <span className="text-purple-300 dark:text-purple-700">·</span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    暗記済み <strong className="font-mono text-[#241738] dark:text-white">{masteredIds.size}</strong> / {words.length}語 ({overallMasteryPct}%)
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 lg:w-80 shrink-0">
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono font-bold text-purple-700 dark:text-purple-300">
                <span>EXP GAUGE</span>
                <span>{rankInfo.progressPct}%</span>
              </div>
              <div className="w-full h-2.5 bg-purple-100 dark:bg-[#271C3F] rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-400 via-violet-500 to-indigo-500 transition-all duration-500 rounded-full"
                  style={{ width: `${Math.max(8, rankInfo.progressPct)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDashboard}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition shrink-0 cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>グラフ統計</span>
            </button>
          </div>
        </section>

        {/* Display Mode Switcher */}
        <section className="flex flex-col items-center gap-1.5">
          <div className="inline-flex p-1.5 rounded-2xl bg-purple-100/80 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/60 shadow-inner gap-1">
            <button
              type="button"
              onClick={() => onDisplayModeChange('timer_only')}
              className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
                settings.displayMode === 'timer_only'
                  ? 'bg-gradient-to-r from-purple-500 to-violet-600 text-white shadow-md shadow-purple-500/20'
                  : 'text-[#5D4B7A] dark:text-purple-200/75 hover:text-[#241738] dark:hover:text-white'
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
                  ? 'bg-gradient-to-r from-purple-500 to-violet-600 text-white shadow-md shadow-purple-500/20'
                  : 'text-[#5D4B7A] dark:text-purple-200/75 hover:text-[#241738] dark:hover:text-white'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>単語＋意味・例文＋タイマー</span>
            </button>
          </div>
          <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/70 font-medium">
            {settings.displayMode === 'timer_only'
              ? '手元の紙のLEAP単語帳を開きながら、ペースメーカーとして学習できます'
              : '画面に英単語・意味①②・例文・覚え方を表示しながら冒険感覚で学習できます'}
          </p>
        </section>

        {/* Main Studio Grid: RPG Arcane Chronometer + Grimoire Spotlight */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left/Main Column: Arcane Chronometer + Quest Setup */}
          <div className="relative lg:col-span-7 animate-card-enter bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/60 rounded-3xl p-5 sm:p-7 shadow-xl shadow-purple-900/5 dark:shadow-black/40 flex flex-col justify-between gap-5 overflow-hidden">
            <RpgFrameCorners />

            {/* Chronograph Display with Rotating Arcane Ring */}
            <div className="relative text-center space-y-2 py-3 border-b border-purple-100 dark:border-purple-900/50 pb-5">
              <div className="absolute inset-0 flex items-center justify-center opacity-70">
                <RpgArcaneRing />
              </div>

              <div className="relative z-10 space-y-2">
                <RpgSigilDivider label="ARCANE CHRONOMETER" />

                <div className="flex items-baseline justify-center gap-2 pt-1">
                  <span className="font-7seg text-6xl sm:text-7xl font-bold italic text-[#241738] dark:text-purple-200 digital-glow-amber select-none">
                    {settings.intervalSeconds.toFixed(2)}
                  </span>
                  <span className="text-sm font-mono font-bold text-[#5D4B7A] dark:text-purple-300/80">
                    SEC
                  </span>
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
                          ? 'bg-gradient-to-r from-purple-500 to-violet-600 text-white border-purple-500 shadow-sm'
                          : 'bg-purple-50/80 dark:bg-[#271C3F] border-purple-200 dark:border-purple-800/60 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                      }`}
                    >
                      {sec}秒
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Range Selection & Unmemorized Filter */}
            <div className="relative z-10 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-[#362552] dark:text-purple-200 flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>攻略ステージ範囲 (No. {settings.rangeStart} 〜 {settings.rangeEnd})</span>
                </span>
                <span className="text-xs font-mono text-[#5D4B7A] dark:text-purple-300/80">
                  対象 <strong className="text-purple-700 dark:text-purple-300">{effectiveTargetCount}語</strong> · 約{estimatedTotalMinutes}分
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
                          ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                          : 'bg-purple-50/70 dark:bg-[#271C3F] border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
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
                      ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                      : 'bg-purple-50/70 dark:bg-[#271C3F] border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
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
                    ? 'bg-gradient-to-r from-purple-50 to-violet-100/70 dark:from-purple-950/70 dark:to-violet-950/70 border-purple-500 text-[#241738] dark:text-white shadow-sm'
                    : 'bg-purple-50/50 dark:bg-[#23193A] border-purple-200/80 dark:border-purple-900/50 text-[#4B386B] dark:text-purple-200/85 hover:border-purple-400'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2 rounded-xl transition ${
                      settings.onlyUnmemorized
                        ? 'bg-purple-600 text-white'
                        : 'bg-white dark:bg-[#171128] text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800/50'
                    }`}
                  >
                    <Filter className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-bold flex items-center gap-2">
                      <span>未暗記の単語のみに絞り込む</span>
                      <span className="font-mono text-[11px] text-purple-700 dark:text-purple-300">
                        (残り {unmemorizedInRangeCount}語)
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/70">
                      暗記済みチェックが付いていない単語だけを出題します
                    </p>
                  </div>
                </div>
                <div
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    settings.onlyUnmemorized ? 'bg-purple-600' : 'bg-purple-200 dark:bg-purple-900/70'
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
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={onStart}
                className="py-4 px-5 rounded-2xl bg-gradient-to-r from-purple-500 via-violet-600 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-purple-500/25 flex items-center justify-center gap-2.5 transition transform hover:-translate-y-0.5 active:scale-98 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>タイマー開始</span>
              </button>

              <button
                type="button"
                onClick={onOpenQuiz}
                className="py-4 px-5 rounded-2xl bg-[#2D1F4B] dark:bg-purple-400 hover:opacity-95 text-purple-50 dark:text-[#170F29] font-extrabold text-sm sm:text-base shadow-lg flex items-center justify-center gap-2.5 transition transform hover:-translate-y-0.5 active:scale-98 cursor-pointer"
              >
                <Gamepad2 className="w-5 h-5" />
                <span>冒険ゲーム & クイズ (9種)</span>
              </button>
            </div>
          </div>

          {/* Right Column: English Grimoire Spotlight */}
          <div
            className="relative lg:col-span-5 animate-card-enter bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/60 rounded-3xl p-5 sm:p-6 shadow-xl shadow-purple-900/5 dark:shadow-black/40 flex flex-col justify-between gap-4 overflow-hidden"
            style={{ animationDelay: '80ms' }}
          >
            <RpgFrameCorners />

            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-300" />
                <span className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-purple-700 dark:text-purple-300">
                  DAILY GRIMOIRE WORD
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSpotlightSeed(s => s + 1)}
                  className="p-1.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#271C3F] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                  title="別の単語を表示"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
                {spotlightWord && (
                  <button
                    type="button"
                    onClick={() => speakWord(spotlightWord.word)}
                    className="p-1.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#271C3F] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                    title="英語発音を聞く"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {spotlightWord ? (
              <div className="relative z-10 space-y-4 flex-1 flex flex-col justify-center">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between relative">
                    <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-400">
                      No. {spotlightWord.id}
                    </span>

                    <div className="relative">
                      {xpPop && (
                        <span className="animate-xp-float absolute -top-6 right-0 text-xs font-mono font-extrabold text-emerald-600 dark:text-emerald-400 pointer-events-none">
                          +EXP!
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleToggleSpotlightMastery}
                        className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          masteredIds.has(spotlightWord.id)
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                            : 'bg-purple-50 dark:bg-[#271C3F] border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 hover:border-purple-400'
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
                  </div>

                  <h2
                    onClick={() => speakWord(spotlightWord.word)}
                    className="text-3xl sm:text-4xl font-extrabold text-[#241738] dark:text-white tracking-tight cursor-pointer hover:text-purple-700 dark:hover:text-purple-300 transition"
                  >
                    <RichBoldText
                      text={spotlightWord.word}
                      boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-4"
                    />
                  </h2>

                  {spotlightEntry && (
                    <p className="text-sm font-semibold text-[#362552] dark:text-purple-100/90 leading-relaxed">
                      {spotlightEntry.posTag && (
                        <span className="font-mono text-xs text-purple-600 dark:text-purple-400 mr-1.5">
                          {spotlightEntry.posTag}
                        </span>
                      )}
                      {stripWordMarkup(spotlightEntry.meaningText)}
                    </p>
                  )}
                </div>

                {spotlightEntry?.exampleEn && (
                  <div className="p-3.5 rounded-2xl bg-purple-50/80 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-900/50 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs sm:text-sm font-medium text-[#241738] dark:text-purple-100 leading-relaxed">
                        <RichBoldText
                          text={spotlightEntry.exampleEn}
                          boldClassName="font-extrabold text-purple-700 dark:text-purple-300 underline decoration-purple-400 decoration-2 underline-offset-2"
                        />
                      </p>
                      <button
                        type="button"
                        onClick={() => speakWord(spotlightEntry.exampleEn || '')}
                        className="p-1.5 rounded-lg text-purple-600 dark:text-purple-400 hover:bg-purple-200/60 dark:hover:bg-purple-900/50 transition shrink-0 cursor-pointer"
                        title="例文を発音"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {spotlightEntry.exampleJp && (
                      <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70">
                        <RichBoldText text={spotlightEntry.exampleJp} />
                      </p>
                    )}
                  </div>
                )}

                {spotlightInsights && (
                  <div className="p-3 rounded-2xl bg-gradient-to-br from-purple-50 to-violet-50/75 dark:from-[#261B3E] dark:to-[#1E1533] border border-purple-200/80 dark:border-purple-800/50 space-y-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 font-bold text-purple-700 dark:text-purple-300">
                      <Tag className="w-3 h-3" />
                      <span>{spotlightInsights.topic}</span>
                    </div>
                    <div className="flex items-start gap-1.5 text-[#362552] dark:text-purple-100/90 leading-snug">
                      <Lightbulb className="w-3.5 h-3.5 text-violet-600 dark:text-purple-300 shrink-0 mt-0.5" />
                      <span>
                        <strong className="mr-1">覚え方:</strong>
                        {spotlightInsights.memoryTip}
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5 text-[#5D4B7A] dark:text-purple-200/75 leading-snug">
                      <FileText className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="mr-1">備考:</strong>
                        {spotlightInsights.grammarNote}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-[#5D4B7A] dark:text-purple-300/70">
                単語データを読み込み中...
              </div>
            )}

            <div className="relative z-10 pt-3 border-t border-purple-100 dark:border-purple-900/50 flex items-center justify-between text-[11px] text-[#5D4B7A] dark:text-purple-300/75">
              <span className="inline-flex items-center gap-1.5">
                {settings.soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>サウンド: {settings.soundEnabled ? settings.soundType : 'OFF'}</span>
              </span>
              <button
                type="button"
                onClick={onOpenWordbook}
                className="font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
              >
                単語帳で全件見る →
              </button>
            </div>
          </div>
        </div>

        {/* RPG World Map Progress Strip: Part 1 ~ +α Mastery Campaign */}
        <section className="relative animate-card-enter bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/60 rounded-3xl p-4 sm:p-5 shadow-md space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-purple-600 dark:text-purple-300" />
              <h3 className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white">
                ワールド攻略進捗（パート別暗記ステータス）
              </h3>
            </div>
            <button
              type="button"
              onClick={onOpenDashboard}
              className="text-xs font-bold text-purple-700 dark:text-purple-300 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>推移グラフ・詳細を見る →</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {partMasteryStats.map(part => {
              const isSelected =
                settings.rangeStart === Number(part.rangeLabel.split('〜')[0]) &&
                settings.rangeEnd === Number(part.rangeLabel.split('〜')[1]);
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => {
                    const [s, e] = part.rangeLabel.split('〜').map(Number);
                    onQuickRangeChange(s, e);
                  }}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'bg-purple-50 dark:bg-[#271C3F] border-purple-500 shadow-xs'
                      : 'bg-purple-50/45 dark:bg-[#211836] border-purple-200/80 dark:border-purple-900/50 hover:border-purple-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-[#241738] dark:text-white">{part.shortName}</span>
                    <span className="font-mono font-bold text-purple-700 dark:text-purple-300">
                      {part.percent}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-purple-200/70 dark:bg-purple-950 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-purple-400 to-emerald-500 rounded-full transition-all duration-500"
                      style={{ width: `${part.percent}%` }}
                    />
                  </div>
                  <div className="text-[10px] font-mono text-[#6D5B8A] dark:text-purple-300/70">
                    {part.mastered} / {part.total}語
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer Shortcut Legend */}
      <footer className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 pb-5 pt-1 text-center text-[11px] text-[#6D5B8A] dark:text-purple-300/65 font-mono">
        <span>Space: タイマー開始 · Q: クエスト · W: 単語帳 · D: 統計グラフ · H: 履歴 · S: 設定 · A: 管理者</span>
      </footer>
    </div>
  );
};
