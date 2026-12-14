import React, { useMemo } from 'react';
import {
  Play,
  Settings,
  Clock,
  Eye,
  Sparkles,
  BookOpen,
  Trophy,
  History,
  User,
  Flame,
  Shield,
  BookMarked,
  RotateCw,
  Sun,
  Moon,
  Brain,
  Award,
  CheckCircle2
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode } from '../types';
import { getUserProfile, formatDurationShort } from '../utils/history';
import { isAdminAuthenticated } from '../utils/admin';

interface HomeScreenProps {
  settings: TimerSettings;
  words: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onStart: () => void;
  onOpenQuiz: () => void;
  onOpenSettings: (tab?: 'display' | 'time' | 'range' | 'audio') => void;
  onOpenHistory: () => void;
  onOpenRanking: () => void;
  onOpenNickname: () => void;
  onOpenWordbook: () => void;
  onOpenAdmin: () => void;
  onQuickIntervalChange: (sec: number) => void;
  onQuickRangeChange: (start: number, end: number) => void;
  onDisplayModeChange: (mode: ScreenDisplayMode) => void;
  isSyncingSheet?: boolean;
  lastSyncedTime?: number | null;
  onSyncSheet?: () => void;
  userRank: number;
  totalParticipants: number;
  isCloudSynced: boolean;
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
  onOpenRanking,
  onOpenNickname,
  onOpenWordbook,
  onOpenAdmin,
  onQuickIntervalChange,
  onQuickRangeChange,
  onDisplayModeChange,
  isSyncingSheet,
  onSyncSheet,
  userRank,
  totalParticipants,
  isCloudSynced,
}) => {
  const activeCount = Math.max(1, settings.rangeEnd - settings.rangeStart + 1);
  const totalSec = activeCount * (settings.intervalSeconds + settings.cooldownSeconds);
  const estMin = Math.floor(totalSec / 60);
  const estSec = Math.round(totalSec % 60);

  const profile = useMemo(() => getUserProfile(), []);

  return (
    <div className="min-h-screen luxury-canvas-bg text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors duration-200">
      {/* Top 3-Zone Navigation Bar (Single-line contract, zero wrapping) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 dark:border-slate-800/90 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark (single line, never wraps) */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 dark:from-amber-400 dark:to-amber-600 text-amber-300 dark:text-slate-950 font-editorial font-bold flex items-center justify-center text-base tracking-tight shadow-md ring-1 ring-amber-500/30">
              LP
            </div>
            <span className="font-editorial text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              LEAP タイマー
            </span>
          </div>

          {/* Zone 2: Primary Navigation Links (clean single-line typography) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <button
              onClick={onOpenWordbook}
              className="flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              title="単語帳一覧 (W)"
            >
              <BookMarked className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>単語帳一覧</span>
            </button>
            <button
              onClick={onOpenQuiz}
              className="flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              title="英単語クイズ道場 (Q)"
            >
              <Brain className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>クイズ道場</span>
            </button>
            <button
              onClick={onOpenRanking}
              className="flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              title="リアルタイムランキング (L)"
            >
              <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>ランキング</span>
            </button>
            <button
              onClick={onOpenHistory}
              className="flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              title="学習履歴 (H)"
            >
              <History className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>履歴</span>
            </button>
            <button
              onClick={() => onOpenSettings('display')}
              className="flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              title="設定 (S)"
            >
              <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>設定</span>
            </button>
          </nav>

          {/* Zone 3: Actions (Theme Switch, Nickname, Admin) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-amber-300 transition whitespace-nowrap shrink-0"
              title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替（高視認性）'}
              aria-label="テーマ切り替え"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              onClick={onOpenNickname}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition whitespace-nowrap shrink-0 ${
                profile.nickname
                  ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-amber-500/60'
                  : 'border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70'
              }`}
              title="ニックネーム・クラウド同期設定"
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="max-w-[90px] truncate">{profile.nickname || '名前登録'}</span>
            </button>

            <button
              onClick={onOpenAdmin}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition whitespace-nowrap shrink-0 ${
                isAdminAuthenticated()
                  ? 'border-rose-500/70 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
              title="管理者コンソール (A)"
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">管理者</span>
            </button>
          </div>
        </div>

        {/* Mobile Quick Nav Row */}
        <div className="md:hidden border-t border-slate-200/70 dark:border-slate-800/70 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto text-xs font-semibold text-slate-700 dark:text-slate-300">
          <button onClick={onOpenWordbook} className="flex items-center gap-1 whitespace-nowrap shrink-0 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <BookMarked className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>単語帳</span>
          </button>
          <button onClick={onOpenQuiz} className="flex items-center gap-1 whitespace-nowrap shrink-0 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <Brain className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>クイズ道場</span>
          </button>
          <button onClick={onOpenRanking} className="flex items-center gap-1 whitespace-nowrap shrink-0 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>ランキング</span>
          </button>
          <button onClick={onOpenHistory} className="flex items-center gap-1 whitespace-nowrap shrink-0 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <History className="w-3.5 h-3.5" />
            <span>履歴</span>
          </button>
          <button onClick={() => onOpenSettings('display')} className="flex items-center gap-1 whitespace-nowrap shrink-0 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <Settings className="w-3.5 h-3.5" />
            <span>設定</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <div className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 flex flex-col justify-center space-y-6">
        {/* System Notice Banner (if set by admin) */}
        {settings.systemNotice && (
          <div className="w-full bg-gradient-to-r from-amber-50 via-white to-amber-50 dark:from-amber-950/40 dark:via-slate-900 dark:to-amber-950/40 border border-amber-300/80 dark:border-amber-700/50 rounded-2xl px-4 py-3 flex items-center justify-center gap-2 text-xs sm:text-sm text-amber-950 dark:text-amber-200 shadow-sm">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-semibold">{settings.systemNotice}</span>
          </div>
        )}

        {/* Clean Unboxed Typographic Metadata Strip (Zero-pill discipline) */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 border-b border-slate-200/80 dark:border-slate-800/80 pb-4">
          <button onClick={onOpenHistory} className="inline-flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition">
            <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>連続 <strong className="font-mono tabular-nums text-slate-950 dark:text-white">{profile.streakDays}</strong>日</span>
          </button>

          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>

          <button onClick={onOpenHistory} className="inline-flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition">
            <Clock className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>今日 <strong className="font-mono tabular-nums text-slate-950 dark:text-white">{formatDurationShort(profile.todayStudySeconds)}</strong></span>
          </button>

          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>

          <button onClick={onOpenRanking} className="inline-flex items-center gap-1.5 hover:text-amber-700 dark:hover:text-amber-300 transition">
            <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>
              ランキング <strong className="font-mono tabular-nums text-slate-950 dark:text-white">{userRank}位</strong>
              <span className="text-slate-500 dark:text-slate-400 ml-1">({totalParticipants}人中)</span>
            </span>
          </button>

          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>

          <button onClick={onOpenQuiz} className="inline-flex items-center gap-1.5 hover:text-indigo-700 dark:hover:text-indigo-300 transition">
            <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>クイズ最高 <strong className="font-mono tabular-nums text-slate-950 dark:text-white">{profile.quizBestScore || 0}pt</strong></span>
          </button>

          {onSyncSheet && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">·</span>
              <button
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 hover:opacity-80 transition font-medium"
                title="Googleスプレッドシートの最新データを再同期"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                <span>{isSyncingSheet ? 'シート同期中...' : `収録 ${words.length}語`}</span>
              </button>
            </>
          )}

          {isCloudSynced && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>クラウド同期中</span>
              </span>
            </>
          )}
        </div>

        {/* Hero Section: Title + Segmented Display Switch + Chronograph Dial */}
        <main className="flex flex-col items-center text-center space-y-7">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold tracking-widest uppercase text-amber-700 dark:text-amber-400">
              LEAP 必修英単語 2300語 スタジオ
            </p>
            <h1 className="font-editorial text-2xl sm:text-4xl font-bold text-slate-950 dark:text-white tracking-tight text-balance">
              1/100秒のリズムと例文で、英単語を最速定着。
            </h1>
          </div>

          {/* FIXED DISPLAY MODE SEGMENTED CONTROL (Clean unified pill, zero inner box artifact) */}
          <div className="flex flex-col items-center gap-2 w-full">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">表示モードの切り替え</span>
            <div
              role="group"
              aria-label="表示モードの切り替え"
              className="inline-flex flex-wrap sm:flex-nowrap items-center justify-center p-1.5 rounded-2xl bg-slate-200/80 dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700/80 shadow-inner gap-1"
            >
              <button
                type="button"
                onClick={() => onDisplayModeChange('timer_only')}
                className={`flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.displayMode === 'timer_only'
                    ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 shadow-md'
                    : 'bg-transparent text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800/70'
                }`}
              >
                <Clock className="w-4 h-4 shrink-0" />
                <span>タイマーのみ（単語番号のみ）</span>
              </button>
              <button
                type="button"
                onClick={() => onDisplayModeChange('word_and_timer')}
                className={`flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.displayMode === 'word_and_timer'
                    ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 shadow-md'
                    : 'bg-transparent text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800/70'
                }`}
              >
                <Eye className="w-4 h-4 shrink-0" />
                <span>単語付き表示（単語＋意味・例文）</span>
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {settings.displayMode === 'timer_only'
                ? '画面にはタイマーと単語番号（No.○○）のみを表示します（紙の単語帳との併用向け）'
                : '画面に英単語・番号別の意味（太字強調）・対応する例文と日本語訳を表示します'}
            </p>
          </div>

          {/* Luxury Chronograph Digital Timer Preview */}
          <div className="relative w-full max-w-lg">
            <div className="absolute -inset-1 bg-gradient-to-r from-amber-500/25 via-indigo-500/15 to-amber-500/25 rounded-[28px] blur-lg opacity-70 pointer-events-none" />
            <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl p-6 sm:p-8 flex flex-col items-center shadow-xl ring-1 ring-amber-500/15">
              <div className="flex items-center gap-2 text-[11px] font-mono tracking-widest uppercase text-amber-700 dark:text-amber-400 font-bold mb-2">
                <span>Chronograph Interval</span>
                <span>·</span>
                <span>1/100s</span>
              </div>

              <div className="relative inline-flex items-center justify-center font-7seg select-none my-1 px-6 py-3 rounded-2xl bg-slate-100/90 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-inner">
                {/* Unlit ghost segments */}
                <span className="text-slate-300/70 dark:text-slate-800/70 font-bold text-5xl sm:text-7xl italic tracking-wider select-none pointer-events-none">
                  88.88
                </span>
                {/* Lit segments */}
                <span className="absolute inset-0 flex items-center justify-center font-bold text-5xl sm:text-7xl italic tracking-wider text-slate-900 dark:text-white digital-glow-ink">
                  {settings.intervalSeconds < 10 ? `0${settings.intervalSeconds}` : settings.intervalSeconds}.00
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 mt-4 font-mono tabular-nums">
                <span>クールタイム {settings.cooldownSeconds.toFixed(1)}s</span>
                <span aria-hidden="true">·</span>
                <span>自動送り</span>
                <span aria-hidden="true">·</span>
                <span>{settings.soundType}</span>
              </div>
            </div>
          </div>

          {/* Quick Interval Selection */}
          <div className="flex flex-col items-center gap-2 w-full">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">1単語あたりの秒数 (5秒〜20秒)</span>
            <div className="flex flex-wrap justify-center gap-2">
              {[5, 7, 10, 12, 15, 20].map(sec => (
                <button
                  key={sec}
                  onClick={() => onQuickIntervalChange(sec)}
                  className={`px-4 py-2 rounded-xl text-xs font-mono tabular-nums font-bold transition border cursor-pointer ${
                    settings.intervalSeconds === sec
                      ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500'
                  }`}
                >
                  {sec}.0s
                </button>
              ))}
            </div>
          </div>

          {/* Range Summary & Part Jumpers */}
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 text-left space-y-4 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 text-xs font-semibold">
                  <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>LEAP 出題・タイマー範囲</span>
                </div>
                <div className="text-lg sm:text-xl font-bold text-slate-950 dark:text-white font-mono tabular-nums mt-0.5">
                  No. {settings.rangeStart} 〜 {settings.rangeEnd}{' '}
                  <span className="text-xs text-slate-600 dark:text-slate-400 font-sans font-medium">
                    （{activeCount}単語 · 目安 {estMin}分{estSec}秒）
                  </span>
                </div>
              </div>
              <button
                onClick={() => onOpenSettings('range')}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition whitespace-nowrap"
              >
                範囲を細かく設定
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">パート別:</span>
                {[
                  { label: 'Part 1 (1〜400)', s: 1, e: 400 },
                  { label: 'Part 2 (401〜1000)', s: 401, e: 1000 },
                  { label: 'Part 3 (1001〜1400)', s: 1001, e: 1400 },
                  { label: 'Part 4 (1401〜2000)', s: 1401, e: 2000 },
                  { label: '+α (2001〜2300)', s: 2001, e: 2300 },
                ].map(part => {
                  const isSelected = settings.rangeStart === part.s && settings.rangeEnd === part.e;
                  return (
                    <button
                      key={part.label}
                      onClick={() => onQuickRangeChange(part.s, part.e)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums transition border cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-700 dark:bg-indigo-500 text-white border-indigo-700 dark:border-indigo-400 font-bold shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                    >
                      {part.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">クイック:</span>
                {[
                  { label: '1〜50', s: 1, e: 50 },
                  { label: '1〜100', s: 1, e: 100 },
                  { label: '101〜200', s: 101, e: 200 },
                  { label: '201〜300', s: 201, e: 300 },
                  { label: '全2300語', s: 1, e: 2300 },
                ].map(sec => {
                  const isSelected = settings.rangeStart === sec.s && settings.rangeEnd === sec.e;
                  return (
                    <button
                      key={sec.label}
                      onClick={() => onQuickRangeChange(sec.s, sec.e)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums transition border cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400 font-bold'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {sec.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Primary Action Buttons: Start Timer + Quiz Challenge + Wordbook */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full max-w-2xl pt-1">
            <button
              onClick={onStart}
              className="w-full sm:flex-1 px-8 py-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 dark:from-amber-400 dark:via-amber-300 dark:to-amber-400 hover:opacity-95 text-white dark:text-slate-950 font-extrabold text-base md:text-lg flex items-center justify-center gap-3 transition shadow-xl active:scale-98 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current shrink-0" />
              <span className="whitespace-nowrap">タイマー開始</span>
              <kbd className="hidden sm:inline-block text-[11px] bg-white/15 dark:bg-slate-950/15 px-2 py-0.5 rounded font-mono font-semibold">
                Space
              </kbd>
            </button>

            <button
              onClick={onOpenQuiz}
              className="w-full sm:flex-1 px-7 py-4 rounded-2xl bg-gradient-to-r from-indigo-700 to-blue-700 hover:from-indigo-600 hover:to-blue-600 text-white font-extrabold text-base flex items-center justify-center gap-2.5 transition shadow-lg active:scale-98 cursor-pointer"
            >
              <Brain className="w-5 h-5 shrink-0" />
              <span className="whitespace-nowrap">4択・穴埋めクイズ</span>
              <kbd className="hidden sm:inline-block text-[11px] bg-white/20 px-2 py-0.5 rounded font-mono font-semibold">
                Q
              </kbd>
            </button>

            <button
              onClick={onOpenWordbook}
              className="w-full sm:w-auto px-6 py-4 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-sm whitespace-nowrap cursor-pointer"
            >
              <BookMarked className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>単語帳</span>
            </button>
          </div>
        </main>
      </div>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-slate-950/60 px-4 sm:px-8 py-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between text-xs text-slate-600 dark:text-slate-400 gap-3">
          <div className="flex items-center flex-wrap justify-center gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-mono">Space</kbd>
              <span>開始</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-mono">Q</kbd>
              <span>クイズ</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-mono">W</kbd>
              <span>単語帳</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-mono">L</kbd>
              <span>ランキング</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-mono">H</kbd>
              <span>履歴</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-mono">S</kbd>
              <span>設定</span>
            </span>
          </div>
          <div>
            <span>1/100秒精密タイマー &amp; 1秒クールタイム自動送り</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
