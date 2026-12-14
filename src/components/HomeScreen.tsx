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
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode } from '../types';
import { getUserProfile, getLearnerRankInfo } from '../utils/history';
import { getSystemNotice } from '../utils/admin';
import { getMasteredWords } from '../utils/wordbook';
import { RpgFrameCorners } from './RpgDecorations';
import { HamburgerMenuDrawer } from './HamburgerMenuDrawer';
import academyPainting from '../assets/paintings/school_of_athens.jpg';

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
  isSyncingSheet = false,
  onSyncSheet,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Set<number>>(() => getMasteredWords());

  useEffect(() => {
    setMasteredIds(getMasteredWords());
  }, [words]);

  const profile = useMemo(() => getUserProfile(), [words, masteredIds.size]);
  const rankInfo = getLearnerRankInfo(profile.xp || 0);
  const noticeText = getSystemNotice();

  const quickIcons = [
    {
      label: 'タイマー',
      icon: Play,
      onClick: onStart,
      accent: true,
    },
    {
      label: '単語図鑑',
      icon: BookOpen,
      onClick: onOpenWordbook,
    },
    {
      label: 'クエスト',
      icon: Gamepad2,
      onClick: onOpenQuiz,
    },
    {
      label: '統計',
      icon: BarChart3,
      onClick: onOpenDashboard,
    },
    {
      label: '履歴',
      icon: History,
      onClick: onOpenHistory,
    },
    {
      label: '設定',
      icon: Settings,
      onClick: () => onOpenSettings('time'),
    },
  ];

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col justify-between relative z-10 overflow-x-hidden transition-colors duration-300">
      {/* Subtle Pale Amethyst & Champagne Glow Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="animate-sun-drift absolute -top-28 -left-24 w-[420px] sm:w-[520px] h-[420px] sm:h-[520px] rounded-full bg-purple-300/30 dark:bg-purple-600/15 blur-3xl" />
        <div
          className="animate-sun-drift absolute top-40 -right-28 w-[360px] sm:w-[460px] h-[360px] sm:h-[460px] rounded-full bg-[#E4C988]/20 dark:bg-[#C9A45C]/10 blur-3xl"
          style={{ animationDelay: '3s' }}
        />
      </div>

      {/* Minimal Royal Top Bar: Brand + Theme + Hamburger Menu Button */}
      <header className="sticky top-0 z-30 border-b border-[#C9A45C]/40 dark:border-[#C9A45C]/25 bg-[#FAF7FF]/92 dark:bg-[#120D1D]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover shadow-md border-2 border-[#C9A45C]/75"
            />
            <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#241738] dark:text-[#F7F3FF] whitespace-nowrap">
              Leapest
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 sm:p-2.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white/90 dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 hover:border-[#C9A45C] transition cursor-pointer"
              title={theme === 'light' ? '濃紫テーマに切替' : '淡紫テーマに切替'}
              aria-label="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              className="p-2.5 sm:px-3.5 sm:py-2 rounded-xl border border-[#C9A45C]/70 bg-gradient-to-r from-[#2D1F4B] to-[#3B2863] dark:from-[#271B42] dark:to-[#352459] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm hover:opacity-95 transition cursor-pointer"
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
        <div className="relative z-10 max-w-7xl mx-auto w-full px-3.5 sm:px-6 pt-3 sm:pt-4">
          <div className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-purple-100 to-violet-100 dark:from-purple-950/70 dark:to-violet-950/70 border border-[#C9A45C]/50 text-xs font-semibold text-purple-950 dark:text-purple-100 flex items-center justify-center gap-2 shadow-xs">
            <Bell className="w-3.5 h-3.5 text-[#A88438] dark:text-[#E4C988] shrink-0" />
            <span className="truncate">{noticeText}</span>
          </div>
        </div>
      )}

      {/* Main Western Palace Guide & Cover Artwork */}
      <main className="relative z-10 flex-1 max-w-7xl mx-auto w-full px-3.5 sm:px-6 py-4 sm:py-8 space-y-5 sm:space-y-7">
        {/* Hero Salon Card with School of Athens Cover Image */}
        <section className="relative animate-card-enter rounded-3xl sm:rounded-[2rem] border-2 border-[#C9A45C]/65 dark:border-[#C9A45C]/40 bg-white/95 dark:bg-[#181128]/95 shadow-2xl shadow-purple-950/10 dark:shadow-black/60 overflow-hidden">
          <RpgFrameCorners />

          {/* Cover Image: Raphael's School of Athens (Only Painting Asset) */}
          <figure className="relative w-full h-56 sm:h-80 lg:h-[380px] bg-gradient-to-br from-[#2A1F3D] via-[#1F1532] to-[#120C1F] overflow-hidden border-b-2 border-[#C9A45C]/60">
            <img
              src={academyPainting}
              alt="ラファエロ・サンティ『アテネの学堂』（1509–1511）"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#160D28]/90 via-[#160D28]/35 to-transparent" />
            <figcaption className="absolute inset-x-0 bottom-0 p-4 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-white">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-mono font-bold uppercase tracking-[0.18em] text-[#E4C988]">
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  <span>Leapest Grand Salon · 必修英単語 2300</span>
                </div>
                <h1 className="text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-snug text-balance">
                  西洋の宮殿と名画に抱かれる、優雅なる語彙の旅。
                </h1>
              </div>
              <div className="text-[11px] sm:text-xs font-medium text-[#F4E6C8]/90 shrink-0">
                『アテネの学堂』ラファエロ（1509–1511）
              </div>
            </figcaption>
          </figure>

          {/* Salon Guide, Quiet Metadata & Primary Action Buttons */}
          <div className="relative z-10 p-4 sm:p-7 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <p className="text-xs sm:text-base text-[#4B386B] dark:text-purple-100/85 leading-relaxed">
                <strong>Leapest（リーペスト）</strong>は、高校必修英単語2,300語を精密タイマー、単語図鑑、多彩なクエスト、統計グラフで効率よく習得する英語学習サロンです。
              </p>

              {/* Quiet unboxed status metadata */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-medium text-[#5D4B7A] dark:text-purple-200/80">
                <span className="font-mono font-bold text-[#8C6D32] dark:text-[#E4C988]">
                  Lv.{rankInfo.level} {rankInfo.title}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  全 <strong className="font-mono tabular-nums text-[#241738] dark:text-white">{words.length.toLocaleString()}語</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  暗記済 <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{masteredIds.size}語</strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:w-[400px] shrink-0">
              <button
                type="button"
                onClick={onStart}
                className="py-3.5 sm:py-4 px-3 sm:px-5 rounded-2xl bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-purple-600/25 border border-[#E4C988]/40 flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current shrink-0" />
                <span>タイマー学習</span>
              </button>

              <button
                type="button"
                onClick={onOpenQuiz}
                className="py-3.5 sm:py-4 px-3 sm:px-5 rounded-2xl bg-[#2D1F4B] dark:bg-purple-400 hover:opacity-95 text-purple-50 dark:text-[#160F24] font-extrabold text-xs sm:text-sm shadow-lg border border-[#C9A45C]/55 flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
              >
                <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>クエスト</span>
              </button>
            </div>
          </div>
        </section>

        {/* Icon-Centric Quick Launcher Dock */}
        <section className="relative rounded-2xl sm:rounded-3xl border border-[#C9A45C]/45 dark:border-[#C9A45C]/30 bg-white/92 dark:bg-[#1B142B]/92 p-3.5 sm:p-5 shadow-md space-y-3 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#A88438] dark:text-[#E4C988]" />
              <h2 className="text-xs sm:text-sm font-extrabold text-[#241738] dark:text-white">
                クイックアクセス
              </h2>
            </div>
            <span className="text-[10px] sm:text-xs text-[#5D4B7A] dark:text-purple-200/70">
              アイコンから各機能へ移動
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3">
            {quickIcons.map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className={`group p-3 sm:p-3.5 rounded-2xl border flex flex-col items-center justify-center gap-2 transition cursor-pointer ${
                    item.accent
                      ? 'bg-gradient-to-br from-purple-600 to-violet-600 border-[#E4C988]/50 text-white shadow-sm hover:opacity-95'
                      : 'bg-purple-50/75 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 hover:border-[#C9A45C] text-[#241738] dark:text-white'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 ${
                      item.accent
                        ? 'bg-white/18 text-white'
                        : 'bg-white dark:bg-[#181128] text-purple-700 dark:text-purple-300 border border-[#C9A45C]/35 shadow-2xs'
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
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 pb-5 pt-2 flex flex-col sm:flex-row items-center justify-between gap-1.5 text-[11px] text-[#6D5B8A] dark:text-purple-300/65 text-center sm:text-left">
        <span>Leapest — 必修英単語2300 西洋学習サロン</span>
        <span className="inline-flex items-center gap-1.5 font-mono">
          <Clock className="w-3.5 h-3.5 text-[#A88438] dark:text-[#E4C988]" />
          <span>右上のメニューから全機能を開けます</span>
        </span>
      </footer>

      {/* Hamburger Menu Drawer */}
      <HamburgerMenuDrawer
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onStartTimer={onStart}
        onOpenWordbook={onOpenWordbook}
        onOpenQuiz={onOpenQuiz}
        onOpenDashboard={onOpenDashboard}
        onOpenHistory={onOpenHistory}
        onOpenSettings={onOpenSettings}
        onOpenAdmin={onOpenAdmin}
        onSyncSheet={onSyncSheet}
        isSyncingSheet={isSyncingSheet}
        rankTitle={rankInfo.title}
        level={rankInfo.level}
        xp={profile.xp || 0}
        masteredCount={masteredIds.size}
        totalWordsCount={words.length}
      />
    </div>
  );
};
