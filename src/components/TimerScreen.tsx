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
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { WordItem, TimerSettings, TimerPhase, ThemeMode } from '../types';
import { playAlertSound, speakWord } from '../utils/audio';
import { recordLearningSession, formatDurationHuman, awardLearningXp } from '../utils/history';
import {
  getMasteredWords,
  toggleWordMastered,
  getWordBookmarks,
  toggleWordBookmark,
} from '../utils/wordbook';
import { RichBoldText } from '../utils/wordFormat';
import { WordEntriesCard } from './WordEntriesCard';

interface TimerScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onExit: () => void;
  onDisableUnmemorizedFilter: () => void;
  onOpenHistory: () => void;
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
  onSessionRecorded,
  onMasteryChanged,
}) => {
  // Snapshot of session words captured on mount unless empty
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
    },
    [sessionSaved, sessionWordsDone, settings.rangeStart, settings.rangeEnd, settings.displayMode, onSessionRecorded]
  );

  // Empty guard (e.g. onlyUnmemorized enabled when 0 words remain unmemorized)
  if (totalWords === 0 || !currentWord) {
    return (
      <div className="min-h-screen warm-canvas-bg text-[#231709] dark:text-[#FEF7E6] flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#1C130A] border border-amber-200 dark:border-amber-800 rounded-3xl p-8 text-center shadow-xl space-y-5 animate-card-enter">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center mx-auto shadow-md">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="font-editorial text-2xl font-bold text-[#231709] dark:text-white">
              未暗記の単語がありません
            </h2>
            <p className="text-xs sm:text-sm text-[#6E563B] dark:text-amber-200/75 leading-relaxed">
              選択された範囲（No.{settings.rangeStart}〜{settings.rangeEnd}）の単語はすべて「暗記済み」になっています。
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            {settings.onlyUnmemorized && (
              <button
                type="button"
                onClick={onDisableUnmemorizedFilter}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold text-xs cursor-pointer"
              >
                未暗記フィルターを解除してホームに戻る
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className="w-full py-3 rounded-2xl border border-amber-300 dark:border-amber-700 text-[#473114] dark:text-amber-200 font-bold text-xs cursor-pointer"
            >
              ホーム画面へ戻る
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Speech on new word
  useEffect(() => {
    if (phase === 'word' && !isPaused && settings.speechEnabled && settings.displayMode === 'word_and_timer') {
      speakWord(currentWord.word);
    }
    setManualReveal(false);
  }, [currentIndex, phase, currentWord.word, isPaused, settings.speechEnabled, settings.displayMode]);

  // Precision RAF / 25ms ticker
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

        // Phase transition!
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
      setTimeout(() => setMasteryFlashId(null), 500);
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

  // Keyboard shortcuts during timer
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

  // Determine whether meaning should be visible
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

  return (
    <div className="min-h-screen warm-canvas-bg text-[#231709] dark:text-[#FEF7E6] flex flex-col justify-between transition-colors duration-200 relative z-10">
      {/* Top Bar */}
      <header className="border-b border-amber-200/80 dark:border-amber-900/50 bg-[#FFFBF2]/90 dark:bg-[#160F08]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleExitWithSave}
              className="px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#23170B] hover:bg-amber-50 dark:hover:bg-amber-900/40 text-xs font-bold text-[#473114] dark:text-amber-100 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-orange-600 dark:text-amber-400" />
              <span>終了して戻る</span>
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <img
                src="/assets/aistudio/IMG_0087_b7c922d3.png"
                alt="Leapest ロゴ"
                className="w-7 h-7 rounded-full object-cover border border-amber-300/70"
              />
              <span className="text-sm font-extrabold tracking-tight text-[#231709] dark:text-white">
                Leapest
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono font-bold text-[#5C4321] dark:text-amber-200">
            <span>
              {currentIndex + 1} / {totalWords} 語
            </span>
            <span className="text-amber-400 dark:text-amber-700">·</span>
            <span>{formatDurationHuman(sessionElapsedSec)}</span>
            {settings.onlyUnmemorized && (
              <>
                <span className="text-amber-400 dark:text-amber-700 hidden sm:inline">·</span>
                <span className="hidden sm:inline text-orange-600 dark:text-amber-300">未暗記モード</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsSoundMuted(m => !m)}
              className="p-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#23170B] text-orange-700 dark:text-amber-300 transition cursor-pointer"
              title={isSoundMuted ? 'サウンドON' : 'ミュート'}
            >
              {isSoundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="p-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#23170B] text-[#5C4321] dark:text-amber-200 transition cursor-pointer"
              title="学習履歴"
            >
              <History className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#23170B] text-orange-600 dark:text-amber-300 transition cursor-pointer"
              title="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
        {/* Session progress line */}
        <div className="w-full h-1 bg-amber-100 dark:bg-amber-950/70">
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
            style={{ width: `${sessionProgressPct}%` }}
          />
        </div>
      </header>

      {/* Finished Celebration View */}
      {phase === 'finished' ? (
        <main className="flex-1 max-w-xl w-full mx-auto px-4 py-10 flex items-center justify-center">
          <div className="w-full bg-white dark:bg-[#1C130A] border border-amber-200 dark:border-amber-800 rounded-3xl p-8 text-center shadow-2xl space-y-6 animate-pop-spring">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center mx-auto shadow-lg">
              <Sparkles className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-mono font-bold uppercase tracking-widest text-orange-600 dark:text-amber-400">
                SESSION COMPLETE
              </div>
              <h2 className="font-editorial text-3xl font-bold text-[#231709] dark:text-white">
                {totalWords} 語 完走しました
              </h2>
              <p className="text-xs sm:text-sm text-[#6E563B] dark:text-amber-200/75">
                経過時間: {formatDurationHuman(sessionElapsedSec)} · 学習履歴に記録されました
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={handleRestartSession}
                className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>もう1周スタート</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className="flex-1 py-3.5 rounded-2xl border border-amber-300 dark:border-amber-700 text-[#473114] dark:text-amber-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>ホームに戻る</span>
              </button>
            </div>
          </div>
        </main>
      ) : (
        /* Active Study Arena */
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Left: Timer + Word Stage */}
          <section className="lg:col-span-8 bg-white/95 dark:bg-[#1B1209]/95 border border-amber-200/90 dark:border-amber-800/60 rounded-3xl p-5 sm:p-8 shadow-xl space-y-5 animate-card-enter">
            {/* Word No. + Direct Memorized Toggle Header */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-sm sm:text-base font-extrabold text-orange-700 dark:text-amber-300">
                  No. {currentWord.id}
                </span>
                <span
                  className={`text-xs font-mono font-bold uppercase tracking-wider ${
                    phase === 'cooldown'
                      ? 'text-orange-600 dark:text-orange-400'
                      : isPaused
                      ? 'text-amber-600 dark:text-amber-300'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {isPaused ? 'PAUSED' : phase === 'cooldown' ? 'NEXT WORD...' : 'ACTIVE'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {settings.displayMode === 'word_and_timer' && (
                  <button
                    type="button"
                    onClick={() => speakWord(currentWord.word)}
                    className="p-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-[#261A0E] text-orange-700 dark:text-amber-300 hover:bg-amber-100 transition cursor-pointer"
                    title="英語を発音 (R)"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleBookmarkCurrent}
                  className={`p-2 rounded-xl border transition cursor-pointer ${
                    isCurrentBookmarked
                      ? 'bg-amber-100 dark:bg-amber-900/50 border-amber-400 text-orange-600 dark:text-amber-300'
                      : 'border-amber-200 dark:border-amber-800/60 text-amber-400 dark:text-amber-600'
                  }`}
                  title="要復習スター"
                >
                  <Star className={`w-4 h-4 ${isCurrentBookmarked ? 'fill-current' : ''}`} />
                </button>

                {/* Primary Memorized / Unmemorized Toggle */}
                <button
                  type="button"
                  onClick={handleToggleMasteredCurrent}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    masteryFlashId === currentWord.id ? 'animate-pop-spring' : ''
                  } ${
                    isCurrentMastered
                      ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600 text-white shadow-sm'
                      : 'bg-amber-50 dark:bg-[#261A0E] border-amber-300 dark:border-amber-700 text-orange-800 dark:text-amber-300 hover:border-orange-500'
                  }`}
                  title="暗記済み/未暗記を切り替え (Kキー)"
                >
                  {isCurrentMastered ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>暗記済み</span>
                    </>
                  ) : (
                    <>
                      <Circle className="w-4 h-4" />
                      <span>未暗記</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 7-Segment Countdown Timer */}
            <div className="space-y-2.5 text-center py-2">
              <div className="flex items-baseline justify-center gap-2">
                <span
                  className={`font-7seg text-6xl sm:text-7xl font-bold italic select-none transition-colors ${
                    phase === 'cooldown'
                      ? 'text-orange-600 dark:text-orange-400 digital-glow-orange'
                      : 'text-[#231709] dark:text-amber-300 digital-glow-amber'
                  }`}
                >
                  {(Math.max(0, timeLeftMs) / 1000).toFixed(2)}
                </span>
                <span className="text-xs font-mono font-bold text-[#6E563B] dark:text-amber-400/80">
                  SEC
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-amber-100 dark:bg-amber-950/70 overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 rounded-full ${
                    phase === 'cooldown'
                      ? 'bg-orange-500'
                      : 'bg-gradient-to-r from-amber-400 to-orange-500'
                  }`}
                  style={{ width: `${timerProgressPct}%` }}
                />
              </div>
            </div>

            {/* Display Content: Timer Only vs Word & Meaning */}
            {settings.displayMode === 'timer_only' ? (
              <div className="py-6 px-4 rounded-2xl bg-amber-50/70 dark:bg-[#24180C] border border-amber-200/80 dark:border-amber-900/50 text-center space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-700 dark:text-amber-300">
                  <BookOpen className="w-4 h-4" />
                  <span>紙の単語帳で次の番号を見て学習中</span>
                </div>
                <div className="font-editorial text-5xl sm:text-6xl font-extrabold text-[#231709] dark:text-white tracking-tight">
                  No. {currentWord.id}
                </div>
              </div>
            ) : (
              <div key={currentWord.id} className="space-y-4 animate-card-enter">
                <div className="text-center">
                  <h2
                    onClick={() => speakWord(currentWord.word)}
                    className="font-editorial text-4xl sm:text-5xl font-bold text-[#231709] dark:text-white tracking-tight cursor-pointer hover:text-orange-700 dark:hover:text-amber-300 transition"
                  >
                    <RichBoldText
                      text={currentWord.word}
                      boldClassName="font-extrabold underline decoration-amber-400 decoration-2 underline-offset-4"
                    />
                  </h2>
                </div>

                {settings.showMeaning && (
                  <WordEntriesCard
                    item={currentWord}
                    showMeaning={true}
                    showExamples={settings.showExamples !== false}
                    showInsights={true}
                    isHidden={!isMeaningRevealed}
                    onReveal={() => setManualReveal(true)}
                  />
                )}
              </div>
            )}
          </section>

          {/* Right: Ergonomic Controls Sidebar */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-white/95 dark:bg-[#1B1209]/95 border border-amber-200/90 dark:border-amber-800/60 rounded-3xl p-5 shadow-lg space-y-3">
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-orange-700 dark:text-amber-300">
                CONTROLS
              </div>

              <button
                type="button"
                onClick={() => setIsPaused(p => !p)}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {isPaused ? (
                  <>
                    <Play className="w-5 h-5 fill-current" />
                    <span>再開 (Space)</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-5 h-5" />
                    <span>一時停止 (Space)</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handlePrevWord}
                  disabled={currentIndex === 0}
                  className="py-3 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-[#261A0E] hover:bg-amber-100 dark:hover:bg-amber-900/50 disabled:opacity-40 text-xs font-bold text-[#473114] dark:text-amber-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <SkipBack className="w-4 h-4" />
                  <span>前へ</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextWord}
                  className="py-3 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-[#261A0E] hover:bg-amber-100 dark:hover:bg-amber-900/50 text-xs font-bold text-[#473114] dark:text-amber-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>次へ</span>
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              {/* Large Quick Memorize Button */}
              <button
                type="button"
                onClick={handleToggleMasteredCurrent}
                className={`w-full py-3.5 rounded-2xl border-2 text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
                  isCurrentMastered
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white dark:bg-[#261A0E] border-amber-400 dark:border-amber-600 text-orange-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-900/40'
                }`}
              >
                {isCurrentMastered ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>暗記済み（タップで未暗記に戻す）</span>
                  </>
                ) : (
                  <>
                    <Circle className="w-4 h-4" />
                    <span>この単語を「暗記済み」にする (K)</span>
                  </>
                )}
              </button>

              {settings.displayMode === 'word_and_timer' && settings.meaningTimingMode === 'manual' && (
                <button
                  type="button"
                  onClick={() => setManualReveal(r => !r)}
                  className="w-full py-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 text-xs font-bold text-[#5C4321] dark:text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {manualReveal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  <span>{manualReveal ? '意味を隠す (V)' : '意味を表示する (V)'}</span>
                </button>
              )}
            </div>

            <div className="bg-amber-50/85 dark:bg-[#22160A]/90 border border-amber-200/80 dark:border-amber-900/50 rounded-2xl p-4 text-[11px] text-[#6E563B] dark:text-amber-200/75 font-mono space-y-1">
              <div className="font-bold text-orange-700 dark:text-amber-300">SHORTCUT KEYS</div>
              <div>Space: 一時停止/再開 · ←/→: 単語移動</div>
              <div>K: 暗記済み/未暗記 · R: 英語発音 · V: 意味表示</div>
            </div>
          </aside>
        </main>
      )}
    </div>
  );
};
