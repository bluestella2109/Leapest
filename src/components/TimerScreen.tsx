import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Home,
  Volume2,
  VolumeX,
  CheckCircle2,
  Circle,
  Star,
  History,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Sparkles,
  BookOpen,
  BarChart3,
  Swords,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { WordItem, TimerSettings, TimerPhase, ThemeMode } from '../types';
import { playAlertSound, speakWord } from '../utils/audio';
import { recordLearningSession, formatDurationHuman, awardLearningXp } from '../utils/history';
import { autoSyncLeaderboardToSheet } from '../utils/rankingService';
import {
  getMasteredWords,
  toggleWordMastered,
  getWordBookmarks,
  toggleWordBookmark,
} from '../utils/wordbook';
import { RichBoldText } from '../utils/wordFormat';
import { getWordInsights } from '../utils/wordInsights';
import { getWordPhonetic } from '../utils/phonetics';
import { WordEntriesCard } from './WordEntriesCard';
import { RpgFrameCorners, RpgArcaneRing } from './RpgDecorations';

interface TimerScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onExit: () => void;
  onDisableUnmemorizedFilter: () => void;
  onOpenHistory: () => void;
  onOpenDashboard: () => void;
  onSessionRecorded?: () => void;
  onMasteryChanged?: () => void;
}

export const TimerScreen: React.FC<TimerScreenProps> = ({
  words,
  settings,
  theme,
  onToggleTheme,
  onExit,
  onDisableUnmemorizedFilter,
  onOpenHistory,
  onOpenDashboard,
  onSessionRecorded,
  onMasteryChanged,
}) => {
  const [sessionList] = useState<WordItem[]>(() => words);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<TimerPhase>('word');
  const [isPaused, setIsPaused] = useState(false);

  const speedMultiplier = settings.speedMultiplier || 1;
  const [timeLeftMs, setTimeLeftMs] = useState<number>(Math.round(settings.intervalSeconds * 1000));
  const [manualReveal, setManualReveal] = useState(false);

  const [masteredIds, setMasteredIds] = useState<Set<number>>(() => getMasteredWords());
  const [bookmarkIds, setBookmarkIds] = useState<Set<number>>(() => getWordBookmarks());
  const [masteryFlashId, setMasteryFlashId] = useState<number | null>(null);
  const [xpPopupWordId, setXpPopupWordId] = useState<number | null>(null);

  const [isSoundMuted, setIsSoundMuted] = useState(!settings.soundEnabled);
  const [sessionWordsDone, setSessionWordsDone] = useState(0);
  const [sessionElapsedSec, setSessionElapsedSec] = useState(0);
  const [sessionSaved, setSessionSaved] = useState(false);

  const lastTickTimeRef = useRef<number>(Date.now());
  const phaseRef = useRef<TimerPhase>(phase);
  const currentIndexRef = useRef<number>(currentIndex);
  const isPausedRef = useRef<boolean>(isPaused);
  const elapsedAccumulatorRef = useRef<number>(0);

  phaseRef.current = phase;
  currentIndexRef.current = currentIndex;
  isPausedRef.current = isPaused;

  const currentWord = sessionList[currentIndex] || null;
  const totalWords = sessionList.length;

  const isCurrentMastered = currentWord ? masteredIds.has(currentWord.id) : false;
  const isCurrentBookmarked = currentWord ? bookmarkIds.has(currentWord.id) : false;

  const saveCompletedSession = useCallback(
    (completed: boolean, countOverride?: number) => {
      if (sessionSaved) return;
      const count = countOverride ?? Math.max(1, sessionWordsDone + 1);
      const elapsed = Math.max(2, Math.round(elapsedAccumulatorRef.current / 1000));
      recordLearningSession({
        durationSeconds: elapsed,
        wordsCount: count,
        rangeStart: settings.rangeStart,
        rangeEnd: settings.rangeEnd,
        displayMode: settings.displayMode,
        completed,
      });
      setSessionSaved(true);
      onSessionRecorded?.();
      autoSyncLeaderboardToSheet();
    },
    [sessionSaved, sessionWordsDone, settings.rangeStart, settings.rangeEnd, settings.displayMode, onSessionRecorded]
  );

  if (totalWords === 0 || !currentWord) {
    return (
      <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col items-center justify-center p-6 relative z-10">
        <div className="relative max-w-md w-full bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800 rounded-3xl p-8 text-center shadow-xl space-y-5 animate-card-enter overflow-hidden">
          <RpgFrameCorners />
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center mx-auto shadow-md">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-extrabold text-[#241738] dark:text-white">
              未暗記の単語がありません
            </h2>
            <p className="text-xs sm:text-sm text-[#5D4B7A] dark:text-purple-200/75 leading-relaxed">
              選択された範囲（No.{settings.rangeStart}〜{settings.rangeEnd}）の単語はすべて「暗記済み」になっています。
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            {settings.onlyUnmemorized && (
              <button
                type="button"
                onClick={onDisableUnmemorizedFilter}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-purple-500 to-violet-600 text-white font-bold text-xs cursor-pointer"
              >
                未暗記フィルターを解除してホームに戻る
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className="w-full py-3 rounded-2xl border border-purple-300 dark:border-purple-700 text-[#3D2B5A] dark:text-purple-200 font-bold text-xs cursor-pointer"
            >
              ホーム画面へ戻る
            </button>
          </div>
        </div>
      </div>
    );
  }

  useEffect(() => {
    if (phase === 'word' && !isPaused && settings.speechEnabled && settings.displayMode === 'word_and_timer') {
      speakWord(currentWord.word);
    }
    setManualReveal(false);
  }, [currentIndex, phase, currentWord.word, isPaused, settings.speechEnabled, settings.displayMode]);

  useEffect(() => {
    lastTickTimeRef.current = Date.now();
    const intervalId = setInterval(() => {
      const now = Date.now();
      const rawDelta = Math.min(200, now - lastTickTimeRef.current);
      lastTickTimeRef.current = now;

      if (isPausedRef.current || phaseRef.current === 'finished' || phaseRef.current === 'idle') {
        return;
      }

      elapsedAccumulatorRef.current += rawDelta;
      setSessionElapsedSec(Math.floor(elapsedAccumulatorRef.current / 1000));

      const effectiveDelta = rawDelta * speedMultiplier;

      setTimeLeftMs(prev => {
        const next = prev - effectiveDelta;
        if (next > 0) return next;

        if (phaseRef.current === 'word') {
          if (!isSoundMuted) {
            playAlertSound(settings.soundType, settings.soundVolume);
          }
          setPhase('cooldown');
          return Math.round(settings.cooldownSeconds * 1000);
        }

        if (phaseRef.current === 'cooldown') {
          const nextIdx = currentIndexRef.current + 1;
          setSessionWordsDone(d => d + 1);

          if (nextIdx >= totalWords) {
            if (settings.loop) {
              setCurrentIndex(0);
              setPhase('word');
              return Math.round(settings.intervalSeconds * 1000);
            } else {
              setPhase('finished');
              saveCompletedSession(true, totalWords);
              try {
                confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
              } catch {}
              return 0;
            }
          } else {
            setCurrentIndex(nextIdx);
            setPhase('word');
            return Math.round(settings.intervalSeconds * 1000);
          }
        }

        return 0;
      });
    }, 25);

    return () => clearInterval(intervalId);
  }, [
    speedMultiplier,
    isSoundMuted,
    settings.soundType,
    settings.soundVolume,
    settings.cooldownSeconds,
    settings.intervalSeconds,
    settings.loop,
    totalWords,
    saveCompletedSession,
  ]);

  const handleToggleMasteredCurrent = useCallback(() => {
    const newState = toggleWordMastered(currentWord.id);
    setMasteredIds(new Set(getMasteredWords()));
    if (newState) {
      awardLearningXp(5);
      setMasteryFlashId(currentWord.id);
      setXpPopupWordId(currentWord.id);
      setTimeout(() => setMasteryFlashId(null), 500);
      setTimeout(() => setXpPopupWordId(null), 1000);
    }
    onMasteryChanged?.();
  }, [currentWord.id, onMasteryChanged]);

  const handleToggleBookmarkCurrent = useCallback(() => {
    toggleWordBookmark(currentWord.id);
    setBookmarkIds(new Set(getWordBookmarks()));
  }, [currentWord.id]);

  const handlePrevWord = useCallback(() => {
    if (currentIndex <= 0) return;
    setCurrentIndex(i => Math.max(0, i - 1));
    setPhase('word');
    setTimeLeftMs(Math.round(settings.intervalSeconds * 1000));
  }, [currentIndex, settings.intervalSeconds]);

  const handleNextWord = useCallback(() => {
    if (currentIndex + 1 >= totalWords) {
      if (settings.loop) {
        setCurrentIndex(0);
        setPhase('word');
        setTimeLeftMs(Math.round(settings.intervalSeconds * 1000));
      } else {
        setPhase('finished');
        saveCompletedSession(true, totalWords);
      }
      return;
    }
    setCurrentIndex(i => i + 1);
    setSessionWordsDone(d => d + 1);
    setPhase('word');
    setTimeLeftMs(Math.round(settings.intervalSeconds * 1000));
  }, [currentIndex, totalWords, settings.loop, settings.intervalSeconds, saveCompletedSession]);

  const handleRestartSession = () => {
    setCurrentIndex(0);
    setPhase('word');
    setIsPaused(false);
    setTimeLeftMs(Math.round(settings.intervalSeconds * 1000));
    setSessionWordsDone(0);
    setSessionElapsedSec(0);
    elapsedAccumulatorRef.current = 0;
    setSessionSaved(false);
  };

  const handleExitWithSave = useCallback(() => {
    if (phase !== 'finished' && elapsedAccumulatorRef.current >= 2000) {
      saveCompletedSession(false);
    }
    onExit();
  }, [phase, saveCompletedSession, onExit]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'finished') return;
        setIsPaused(p => !p);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleNextWord();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handlePrevWord();
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        handleToggleMasteredCurrent();
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        setManualReveal(r => !r);
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        speakWord(currentWord.word);
      } else if (e.code === 'Escape') {
        e.preventDefault();
        handleExitWithSave();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [
    phase,
    handleNextWord,
    handlePrevWord,
    handleToggleMasteredCurrent,
    currentWord.word,
    handleExitWithSave,
  ]);

  const isMeaningRevealed = useMemo(() => {
    if (!settings.showMeaning) return false;
    if (phase === 'cooldown') return true;
    const elapsedWordSec = settings.intervalSeconds - timeLeftMs / 1000;
    const remainingWordSec = timeLeftMs / 1000;
    switch (settings.meaningTimingMode) {
      case 'immediate':
        return true;
      case 'after_delay':
        return elapsedWordSec >= (settings.meaningDelaySeconds || 2);
      case 'last_seconds':
        return remainingWordSec <= (settings.meaningDelaySeconds || 2);
      case 'manual':
        return manualReveal;
      default:
        return true;
    }
  }, [
    settings.showMeaning,
    settings.meaningTimingMode,
    settings.meaningDelaySeconds,
    settings.intervalSeconds,
    timeLeftMs,
    phase,
    manualReveal,
  ]);

  const phaseTotalMs =
    phase === 'cooldown' ? settings.cooldownSeconds * 1000 : settings.intervalSeconds * 1000;
  const timerProgressPct = Math.max(0, Math.min(100, (timeLeftMs / Math.max(1, phaseTotalMs)) * 100));
  const sessionProgressPct = Math.round(((currentIndex + (phase === 'finished' ? 1 : 0)) / totalWords) * 100);

  const currentInsights = useMemo(
    () => (currentWord ? getWordInsights(currentWord) : null),
    [currentWord]
  );

  return (
    <div className="h-dvh max-h-dvh overflow-hidden warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col transition-colors duration-200 relative z-10">
      {/* Compact Top Bar */}
      <header className="shrink-0 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF]/92 dark:bg-[#120D1D]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-2.5 sm:px-5 h-12 sm:h-14 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExitWithSave}
              className="px-2 sm:px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[11px] sm:text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1 sm:gap-1.5 transition cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span className="hidden sm:inline">終了して戻る</span>
              <span className="sm:hidden">戻る</span>
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest ロゴ"
                className="w-7 h-7 rounded-full object-cover border border-purple-300/70"
              />
              <span className="text-sm font-extrabold tracking-tight text-[#241738] dark:text-white">
                Leapest
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 text-[11px] sm:text-xs font-mono font-bold text-[#4B386B] dark:text-purple-200 tabular-nums min-w-0 truncate">
            <span className="inline-flex items-center gap-1 truncate">
              <Swords className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              <span>
                {currentIndex + 1}/{totalWords}
              </span>
            </span>
            <span className="text-purple-300 dark:text-purple-700">·</span>
            <span className="shrink-0">{formatDurationHuman(sessionElapsedSec)}</span>
            {settings.onlyUnmemorized && (
              <>
                <span className="text-purple-300 dark:text-purple-700 hidden md:inline">·</span>
                <span className="hidden md:inline text-purple-700 dark:text-purple-300">未暗記モード</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsSoundMuted(m => !m)}
              className="p-1.5 sm:p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 transition cursor-pointer"
              title={isSoundMuted ? 'サウンドON' : 'ミュート'}
            >
              {isSoundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenDashboard}
              className="p-1.5 sm:p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 transition cursor-pointer"
              title="統計グラフ"
            >
              <BarChart3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="p-1.5 sm:p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] text-[#4B386B] dark:text-purple-200 transition cursor-pointer"
              title="学習履歴"
            >
              <History className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-1.5 sm:p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] text-purple-600 dark:text-purple-300 transition cursor-pointer"
              title="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
        {/* Session progress line */}
        <div className="w-full h-1 bg-purple-100 dark:bg-purple-950/70">
          <div
            className="h-full bg-gradient-to-r from-purple-400 via-violet-500 to-indigo-500 transition-all duration-300"
            style={{ width: `${sessionProgressPct}%` }}
          />
        </div>
      </header>

      {/* Finished Celebration View */}
      {phase === 'finished' ? (
        <main className="flex-1 min-h-0 max-w-xl w-full mx-auto px-4 py-4 flex items-center justify-center overflow-hidden">
          <div className="relative w-full bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800 rounded-3xl p-6 sm:p-7 text-center shadow-2xl space-y-5 animate-pop-spring overflow-hidden">
            <RpgFrameCorners />
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-violet-600 text-white flex items-center justify-center mx-auto shadow-lg">
              <Sparkles className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-mono font-bold uppercase tracking-widest text-purple-600 dark:text-purple-400">
                STAGE QUEST CLEAR
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#241738] dark:text-white">
                {totalWords} 語 攻略完了！
              </h2>
              <p className="text-xs sm:text-sm text-[#5D4B7A] dark:text-purple-200/75">
                クリアタイム: {formatDurationHuman(sessionElapsedSec)} · EXPと統計グラフが更新されました
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleRestartSession}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-500 to-violet-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>もう1周スタート</span>
              </button>
              <button
                type="button"
                onClick={onOpenDashboard}
                className="flex-1 py-3 rounded-2xl bg-purple-100 dark:bg-[#271C3F] text-purple-800 dark:text-purple-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                <span>統計グラフを見る</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className="flex-1 py-3 rounded-2xl border border-purple-300 dark:border-purple-700 text-[#3D2B5A] dark:text-purple-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>ホームに戻る</span>
              </button>
            </div>
          </div>
        </main>
      ) : (
        /* Active Study Arena — Single-Screen Fit Layout */
        <main className="flex-1 min-h-0 max-w-6xl w-full mx-auto px-3 sm:px-5 py-2.5 sm:py-4 flex flex-col lg:grid lg:grid-cols-12 gap-2.5 sm:gap-4 items-stretch overflow-hidden">
          {/* Left: Timer + Word Stage */}
          <section className="flex-1 min-h-0 relative lg:col-span-8 bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/60 rounded-3xl p-3.5 sm:p-5 shadow-xl flex flex-col justify-between gap-2 sm:gap-3 animate-card-enter overflow-hidden">
            <RpgFrameCorners />

            {/* Word No. + Direct Memorized Toggle Header */}
            <div className="relative z-10 shrink-0 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs sm:text-sm font-extrabold text-purple-700 dark:text-purple-300">
                  No. {currentWord.id}
                </span>
                <span
                  className={`text-[11px] font-mono font-bold uppercase tracking-wider ${
                    phase === 'cooldown'
                      ? 'text-violet-600 dark:text-purple-300'
                      : isPaused
                      ? 'text-purple-500 dark:text-purple-300'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {isPaused ? 'PAUSED' : phase === 'cooldown' ? 'NEXT STAGE...' : 'BATTLE ACTIVE'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 relative">
                {xpPopupWordId === currentWord.id && (
                  <span className="animate-xp-float absolute -top-6 right-0 text-xs font-mono font-extrabold text-emerald-600 dark:text-emerald-400 pointer-events-none">
                    +5 XP!
                  </span>
                )}

                {settings.displayMode === 'word_and_timer' && (
                  <button
                    type="button"
                    onClick={() => speakWord(currentWord.word)}
                    className="p-1.5 sm:p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 transition cursor-pointer"
                    title="英語を発音 (R)"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleBookmarkCurrent}
                  className={`p-1.5 sm:p-2 rounded-xl border transition cursor-pointer ${
                    isCurrentBookmarked
                      ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                      : 'border-purple-200 dark:border-purple-800/60 text-purple-400 dark:text-purple-600'
                  }`}
                  title="要復習スター"
                >
                  <Star className={`w-4 h-4 ${isCurrentBookmarked ? 'fill-current' : ''}`} />
                </button>

                {/* Primary Memorized / Unmemorized Toggle */}
                <button
                  type="button"
                  onClick={handleToggleMasteredCurrent}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    masteryFlashId === currentWord.id ? 'animate-pop-spring' : ''
                  } ${
                    isCurrentMastered
                      ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600 text-white shadow-sm'
                      : 'bg-purple-50 dark:bg-[#251B3D] border-purple-300 dark:border-purple-700 text-purple-800 dark:text-purple-300 hover:border-purple-500'
                  }`}
                  title="暗記済み/未暗記を切り替え (Kキー)"
                >
                  {isCurrentMastered ? (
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

            {/* Compact 7-Segment Countdown Timer */}
            <div className="relative z-10 shrink-0 space-y-1.5 text-center">
              <div className="relative inline-flex items-baseline justify-center gap-2 py-0.5">
                <div className="absolute inset-0 flex items-center justify-center opacity-35 pointer-events-none">
                  <RpgArcaneRing className="scale-55" />
                </div>
                <span
                  className={`relative z-10 font-7seg text-4xl sm:text-5xl lg:text-[3.5rem] font-bold italic select-none leading-none transition-colors ${
                    phase === 'cooldown'
                      ? 'text-violet-600 dark:text-purple-300 digital-glow-orange'
                      : 'text-[#241738] dark:text-purple-200 digital-glow-amber'
                  }`}
                >
                  {(Math.max(0, timeLeftMs) / 1000).toFixed(2)}
                </span>
                <span className="relative z-10 text-[11px] font-mono font-bold text-[#5D4B7A] dark:text-purple-300/80">
                  SEC
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-purple-100 dark:bg-purple-950/70 overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 rounded-full ${
                    phase === 'cooldown'
                      ? 'bg-fuchsia-500'
                      : 'bg-gradient-to-r from-purple-400 via-violet-500 to-indigo-500'
                  }`}
                  style={{ width: `${timerProgressPct}%` }}
                />
              </div>
            </div>

            {/* Display Content: Timer Only vs Word & Meaning */}
            {settings.displayMode === 'timer_only' ? (
              <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center">
                <div className="w-full py-6 sm:py-8 px-4 rounded-2xl bg-purple-50/70 dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-900/50 text-center space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <BookOpen className="w-4 h-4" />
                    <span>紙の単語帳で次の番号を見て学習中</span>
                  </div>
                  <div className="text-5xl sm:text-6xl font-extrabold text-[#241738] dark:text-white tracking-tight">
                    No. {currentWord.id}
                  </div>
                </div>
              </div>
            ) : (
              <div
                key={currentWord.id}
                className="relative z-10 flex-1 min-h-0 flex flex-col justify-start gap-2 animate-card-enter overflow-hidden"
              >
                <div className="shrink-0 text-center">
                  <h2
                    onClick={() => speakWord(currentWord.word)}
                    className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#241738] dark:text-white tracking-tight cursor-pointer hover:text-purple-700 dark:hover:text-purple-300 transition leading-tight"
                  >
                    <RichBoldText
                      text={currentWord.word}
                      boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-4"
                    />
                  </h2>
                  <div className="font-ipa text-xs sm:text-sm font-medium text-purple-700/90 dark:text-purple-300/90 mt-0.5">
                    {getWordPhonetic(currentWord)}
                  </div>
                </div>

                {settings.showMeaning && (
                  <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2">
                    <WordEntriesCard
                      item={currentWord}
                      showMeaning={true}
                      showExamples={settings.showExamples !== false}
                      showInsights={false}
                      compact={true}
                      isHidden={!isMeaningRevealed}
                      onReveal={() => setManualReveal(true)}
                    />
                    {isMeaningRevealed && currentInsights && (
                      <div className="rounded-xl border border-purple-200/75 dark:border-purple-800/50 bg-purple-50/70 dark:bg-[#23193A]/85 px-3 py-2 text-[11px] text-[#4B386B] dark:text-purple-200/85 leading-snug">
                        <span className="font-bold text-purple-700 dark:text-purple-300 mr-1.5">
                          [{currentInsights.topic}]
                        </span>
                        <span>{currentInsights.memoryTip}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Right / Bottom: Ergonomic Single-Screen RPG Command Deck */}
          <aside className="shrink-0 lg:col-span-4 lg:h-full lg:min-h-0 flex flex-col justify-between gap-2.5">
            <div className="relative bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/60 rounded-3xl p-3 sm:p-4 shadow-lg flex flex-col justify-center gap-2 lg:flex-1 overflow-hidden">
              <RpgFrameCorners />
              <div className="hidden lg:block relative z-10 text-xs font-mono font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                COMMAND DECK
              </div>

              {/* Mobile/Portrait compact grid; Desktop full stacked controls */}
              <div className="relative z-10 grid grid-cols-4 lg:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsPaused(p => !p)}
                  className="col-span-2 lg:col-span-2 py-2.5 lg:py-3.5 rounded-2xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-400 hover:to-violet-500 text-white font-extrabold text-xs sm:text-sm shadow-md flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  {isPaused ? (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>再開</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>一時停止</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handlePrevWord}
                  disabled={currentIndex === 0}
                  className="py-2.5 lg:py-3 rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] hover:bg-purple-100 dark:hover:bg-purple-900/50 disabled:opacity-40 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <SkipBack className="w-4 h-4" />
                  <span>前へ</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextWord}
                  className="py-2.5 lg:py-3 rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] hover:bg-purple-100 dark:hover:bg-purple-900/50 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <span>次へ</span>
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Memorize Toggle */}
              <div className="relative z-10 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleMasteredCurrent}
                  className={`flex-1 py-2.5 lg:py-3 rounded-2xl border-2 text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isCurrentMastered
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#251B3D] border-purple-400 dark:border-purple-600 text-purple-800 dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40'
                  }`}
                >
                  {isCurrentMastered ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>暗記済み（解除）</span>
                    </>
                  ) : (
                    <>
                      <Circle className="w-4 h-4 shrink-0" />
                      <span>暗記済みにする</span>
                    </>
                  )}
                </button>

                {settings.displayMode === 'word_and_timer' && settings.meaningTimingMode === 'manual' && (
                  <button
                    type="button"
                    onClick={() => setManualReveal(r => !r)}
                    className="px-3 py-2.5 lg:py-3 rounded-2xl border border-purple-200 dark:border-purple-800/60 text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center justify-center gap-1 cursor-pointer shrink-0"
                  >
                    {manualReveal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span className="hidden sm:inline">{manualReveal ? '隠す' : '表示'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="hidden lg:block shrink-0 bg-purple-50/85 dark:bg-[#1E1533]/90 border border-purple-200/80 dark:border-purple-900/50 rounded-2xl p-3.5 text-[11px] text-[#5D4B7A] dark:text-purple-200/75 font-mono space-y-0.5">
              <div className="font-bold text-purple-700 dark:text-purple-300">SHORTCUT KEYS</div>
              <div>Space: 一時停止/再開 · ←/→: 移動 · K: 暗記切替 · R: 発音 · V: 意味</div>
            </div>
          </aside>
        </main>
      )}
    </div>
  );
};
