import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  X,
  Home,
  Trophy,
  History,
  Sun,
  Moon
} from 'lucide-react';
import { TimerSettings, WordItem, TimerPhase, getLeapPart, ThemeMode } from '../types';
import { formatWordTimer, formatTotalTime } from '../utils/timer';
import { playAlertSound, speakWord } from '../utils/audio';
import { recordLearningSession } from '../utils/history';
import { RichBoldText } from '../utils/wordFormat';
import { WordEntriesCard } from './WordEntriesCard';

interface TimerScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onExit: () => void;
  onOpenRanking?: () => void;
  onOpenHistory?: () => void;
  onSessionRecorded?: () => void;
  onElapsedTick?: (elapsedSec: number) => void;
  userRank: number;
  totalParticipants: number;
}

export const TimerScreen: React.FC<TimerScreenProps> = ({
  words,
  settings,
  theme,
  onToggleTheme,
  onExit,
  onOpenRanking,
  onOpenHistory,
  onSessionRecorded,
  onElapsedTick,
  userRank,
  totalParticipants,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<TimerPhase>('word');
  const [isPaused, setIsPaused] = useState(false);

  const [wordTimeRemaining, setWordTimeRemaining] = useState<number>(settings.intervalSeconds);
  const [cooldownTimeRemaining, setCooldownTimeRemaining] = useState<number>(settings.cooldownSeconds);
  const [totalElapsedTime, setTotalElapsedTime] = useState<number>(0);

  const [isMuted, setIsMuted] = useState(!settings.soundEnabled);
  const [isManualMeaningRevealed, setIsManualMeaningRevealed] = useState(false);

  useEffect(() => {
    setIsManualMeaningRevealed(false);
  }, [currentIndex]);

  const lastTimeRef = useRef<number>(performance.now());
  const rafRef = useRef<number | null>(null);

  const currentWord = words[currentIndex] || {
    id: settings.rangeStart + currentIndex,
    word: '',
    meaning: '',
  };
  const nextWord = currentIndex + 1 < words.length ? words[currentIndex + 1] : settings.loop ? words[0] : null;

  const triggerPronounce = useCallback(
    (wordToSpeak: string) => {
      if (settings.displayMode === 'word_and_timer' && settings.speechEnabled && wordToSpeak) {
        speakWord(wordToSpeak);
      }
    },
    [settings.displayMode, settings.speechEnabled]
  );

  useEffect(() => {
    if (words.length > 0) {
      triggerPronounce(words[0].word);
    }
  }, [words, triggerPronounce]);

  const advanceToNextWord = useCallback(() => {
    if (currentIndex + 1 < words.length) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      setPhase('word');
      setWordTimeRemaining(settings.intervalSeconds);
      setCooldownTimeRemaining(settings.cooldownSeconds);
      triggerPronounce(words[nextIdx].word);
    } else if (settings.loop) {
      setCurrentIndex(0);
      setPhase('word');
      setWordTimeRemaining(settings.intervalSeconds);
      setCooldownTimeRemaining(settings.cooldownSeconds);
      triggerPronounce(words[0].word);
    } else {
      setPhase('finished');
    }
  }, [currentIndex, words, settings.intervalSeconds, settings.cooldownSeconds, settings.loop, triggerPronounce]);

  const goToPreviousWord = useCallback(() => {
    if (currentIndex > 0) {
      const prevIdx = currentIndex - 1;
      setCurrentIndex(prevIdx);
      setPhase('word');
      setWordTimeRemaining(settings.intervalSeconds);
      setCooldownTimeRemaining(settings.cooldownSeconds);
      triggerPronounce(words[prevIdx].word);
    } else {
      setWordTimeRemaining(settings.intervalSeconds);
    }
  }, [currentIndex, words, settings.intervalSeconds, settings.cooldownSeconds, triggerPronounce]);

  const restartCurrentWord = useCallback(() => {
    setPhase('word');
    setWordTimeRemaining(settings.intervalSeconds);
    setCooldownTimeRemaining(settings.cooldownSeconds);
    triggerPronounce(currentWord.word);
  }, [settings.intervalSeconds, settings.cooldownSeconds, triggerPronounce, currentWord.word]);

  const sessionSavedRef = useRef(false);

  const saveCurrentSession = useCallback(
    (completed: boolean) => {
      if (totalElapsedTime >= 2 && !sessionSavedRef.current) {
        recordLearningSession({
          durationSeconds: totalElapsedTime,
          wordsCount: completed ? words.length : Math.max(1, currentIndex + 1),
          rangeStart: settings.rangeStart,
          rangeEnd: settings.rangeEnd,
          displayMode: settings.displayMode,
          completed,
        });
        sessionSavedRef.current = true;
        onSessionRecorded?.();
      }
    },
    [totalElapsedTime, words.length, currentIndex, settings, onSessionRecorded]
  );

  const handleExitWithSave = useCallback(() => {
    saveCurrentSession(phase === 'finished');
    onElapsedTick?.(0);
    onExit();
  }, [saveCurrentSession, phase, onExit, onElapsedTick]);

  const restartSession = useCallback(() => {
    saveCurrentSession(phase === 'finished');
    sessionSavedRef.current = false;
    setCurrentIndex(0);
    setPhase('word');
    setIsPaused(false);
    setWordTimeRemaining(settings.intervalSeconds);
    setCooldownTimeRemaining(settings.cooldownSeconds);
    setTotalElapsedTime(0);
    if (words.length > 0) {
      triggerPronounce(words[0].word);
    }
  }, [saveCurrentSession, phase, settings.intervalSeconds, settings.cooldownSeconds, words, triggerPronounce]);

  // Notify parent of elapsed study seconds (throttled every ~2s)
  const lastReportedRef = useRef(0);
  useEffect(() => {
    if (Math.floor(totalElapsedTime / 2) !== lastReportedRef.current) {
      lastReportedRef.current = Math.floor(totalElapsedTime / 2);
      onElapsedTick?.(totalElapsedTime);
    }
  }, [totalElapsedTime, onElapsedTick]);

  // Clock loop
  useEffect(() => {
    lastTimeRef.current = performance.now();

    const loop = (now: number) => {
      const speed = settings.speedMultiplier && settings.speedMultiplier > 1 ? settings.speedMultiplier : 1;
      const deltaSec = ((now - lastTimeRef.current) / 1000) * speed;
      lastTimeRef.current = now;

      if (!isPaused && phase !== 'finished') {
        setTotalElapsedTime(prev => prev + deltaSec);

        if (phase === 'word') {
          setWordTimeRemaining(prev => {
            const nextVal = prev - deltaSec;
            if (nextVal <= 0) {
              if (!isMuted) {
                playAlertSound(settings.soundType, settings.soundVolume);
              }
              setPhase('cooldown');
              return 0;
            }
            return nextVal;
          });
        } else if (phase === 'cooldown') {
          setCooldownTimeRemaining(prev => {
            const nextVal = prev - deltaSec;
            if (nextVal <= 0) {
              advanceToNextWord();
              return 0;
            }
            return nextVal;
          });
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [isPaused, phase, isMuted, settings.soundType, settings.soundVolume, settings.speedMultiplier, advanceToNextWord]);

  useEffect(() => {
    if (phase === 'finished') {
      saveCurrentSession(true);
    }
  }, [phase, saveCurrentSession]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (phase === 'finished') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          restartSession();
        } else if (e.code === 'Escape') {
          e.preventDefault();
          handleExitWithSave();
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPaused(p => !p);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        advanceToNextWord();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        goToPreviousWord();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        restartCurrentWord();
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        speakWord(currentWord.word);
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        setIsMuted(m => !m);
      } else if (e.code === 'Escape') {
        e.preventDefault();
        handleExitWithSave();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, advanceToNextWord, goToPreviousWord, restartCurrentWord, restartSession, handleExitWithSave, currentWord.word]);

  const wordTimeFormatted = formatWordTimer(phase === 'cooldown' ? cooldownTimeRemaining : wordTimeRemaining);
  const totalFormatted = formatTotalTime(totalElapsedTime);

  const wordProgressRatio = Math.max(0, Math.min(1, wordTimeRemaining / settings.intervalSeconds));
  const cooldownProgressRatio = Math.max(0, Math.min(1, cooldownTimeRemaining / settings.cooldownSeconds));
  const totalProgressPercent = ((currentIndex + 1) / Math.max(1, words.length)) * 100;

  const isMeaningVisible = useMemo(() => {
    if (settings.displayMode !== 'word_and_timer' || !settings.showMeaning) return false;
    if (isManualMeaningRevealed) return true;

    const mode = settings.meaningTimingMode || 'immediate';
    if (mode === 'immediate') return true;
    if (mode === 'manual') return isManualMeaningRevealed;

    const delay = settings.meaningDelaySeconds ?? 2.0;
    if (mode === 'after_delay') {
      const elapsedInWord = settings.intervalSeconds - wordTimeRemaining;
      return elapsedInWord >= delay;
    }
    if (mode === 'last_seconds') {
      return wordTimeRemaining <= delay;
    }
    return true;
  }, [
    settings.displayMode,
    settings.showMeaning,
    settings.meaningTimingMode,
    settings.meaningDelaySeconds,
    settings.intervalSeconds,
    wordTimeRemaining,
    isManualMeaningRevealed,
  ]);

  // FINISHED STATE
  if (phase === 'finished') {
    return (
      <div className="fixed inset-0 bg-[#F6F5F0] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center p-6 select-none z-50">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl p-8 flex flex-col items-center text-center shadow-2xl space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 dark:from-amber-400 dark:to-amber-600 text-amber-300 dark:text-slate-950 font-bold text-2xl flex items-center justify-center shadow-lg">
            ✓
          </div>
          <div>
            <h2 className="font-editorial text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
              単語トレーニング完走
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              指定範囲（全 {words.length} 単語）を最後まで走り切りました！
            </p>
          </div>

          <div className="w-full space-y-2.5">
            <div className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">今回の学習時間</span>
              <span className="font-7seg text-2xl sm:text-3xl font-bold italic text-slate-950 dark:text-white digital-glow-ink tracking-wider tabular-nums">
                {totalFormatted}
              </span>
            </div>

            <div className="w-full bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-3.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold">
                <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>リアルタイム順位</span>
              </div>
              <div className="flex items-center gap-1.5 font-bold font-mono tabular-nums text-amber-900 dark:text-amber-300">
                <span>{userRank}位</span>
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">/ {totalParticipants}人</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 w-full pt-1">
            <div className="flex gap-2 w-full">
              {onOpenRanking && (
                <button
                  onClick={onOpenRanking}
                  className="flex-1 py-3 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-900 dark:text-white flex items-center justify-center gap-1.5 transition"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>ランキング</span>
                </button>
              )}
              {onOpenHistory && (
                <button
                  onClick={onOpenHistory}
                  className="flex-1 py-3 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-900 dark:text-white flex items-center justify-center gap-1.5 transition"
                >
                  <History className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>履歴を見る</span>
                </button>
              )}
            </div>

            <div className="flex gap-2 w-full">
              <button
                onClick={restartSession}
                className="flex-1 py-3 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>もう一度 (Space)</span>
              </button>
              <button
                onClick={handleExitWithSave}
                className="flex-1 py-3 px-3 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-extrabold text-xs hover:opacity-90 flex items-center justify-center gap-2 transition shadow-md"
              >
                <Home className="w-3.5 h-3.5" />
                <span>ホームへ (Esc)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-[#F6F5F0] dark:bg-[#0B1120] luxury-canvas-bg text-slate-900 dark:text-slate-100 flex flex-col justify-between select-none overflow-hidden transition-colors duration-200">
      {/* Top Header */}
      <header className="px-4 sm:px-6 py-3.5 flex items-center justify-between border-b border-slate-200/90 dark:border-slate-800 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={handleExitWithSave}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span>終了</span>
          </button>
          <span className="text-xs font-mono tabular-nums font-bold text-slate-600 dark:text-slate-300">
            {currentIndex + 1} / {words.length} 語
          </span>
          {onOpenRanking && (
            <button
              onClick={onOpenRanking}
              className="hidden sm:flex items-center gap-1.5 text-xs font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300 hover:opacity-80 transition"
              title="リアルタイムランキングを確認"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{userRank}位</span>
            </button>
          )}
        </div>

        {/* Phase Indicator */}
        <div className="flex items-center gap-2">
          {phase === 'cooldown' ? (
            <span className="px-3 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-300 text-xs font-mono font-bold">
              クールタイム (1.0秒)
            </span>
          ) : isPaused ? (
            <span className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-mono font-bold">
              一時停止中
            </span>
          ) : (
            <span className="px-3 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-mono font-bold">
              測定中
            </span>
          )}
        </div>

        {/* Theme & Audio Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={onToggleTheme}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替'}
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setIsMuted(m => !m)}
            className={`p-2 rounded-xl border transition ${
              isMuted
                ? 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-950'
                : 'border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white bg-white dark:bg-slate-900'
            }`}
            title={isMuted ? 'サウンドを有効化 (M)' : 'サウンドをミュート (M)'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Canvas with Vertical Side Control Panel */}
      <main className="flex-1 flex items-center justify-center p-3 sm:p-6 max-w-5xl mx-auto w-full relative z-10 overflow-y-auto">
        <div className="flex flex-row items-start sm:items-center justify-center gap-3 sm:gap-6 md:gap-8 w-full max-w-4xl my-auto">
          {/* Central Column */}
          <div className="flex-1 flex flex-col items-center justify-center min-w-0 max-w-2xl">
            {/* Progress Bar */}
            <div className="w-full mb-3 sm:mb-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-sm">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <div className="flex items-center gap-2 font-mono tabular-nums">
                  <span className="text-slate-600 dark:text-slate-400 font-sans font-semibold">進捗</span>
                  <span className="font-bold text-slate-950 dark:text-white">
                    {currentIndex + 1} / {words.length}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300 font-bold">
                    ({Math.round(totalProgressPercent)}%)
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  残り <strong className="text-slate-950 dark:text-white">{Math.max(0, words.length - (currentIndex + 1))}</strong> 語
                </div>
              </div>

              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-600 via-amber-500 to-amber-400 rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${Math.max(2, totalProgressPercent)}%` }}
                />
              </div>
            </div>

            {/* 1/100s Chronograph Digital Timer */}
            <div className="flex flex-col items-center mb-3 sm:mb-4">
              <div className="relative inline-flex items-center justify-center font-7seg select-none px-6 py-2.5 sm:px-8 sm:py-3 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 shadow-lg ring-1 ring-amber-500/15">
                <span className="text-slate-200/80 dark:text-slate-800/70 font-bold text-5xl sm:text-6xl md:text-7xl italic tracking-wider select-none pointer-events-none leading-none">
                  88.88
                </span>
                <span
                  className={`absolute inset-0 flex items-center justify-center font-bold text-5xl sm:text-6xl md:text-7xl italic tracking-wider leading-none transition-colors duration-150 ${
                    phase === 'cooldown'
                      ? 'text-amber-600 dark:text-amber-400 digital-glow-amber'
                      : wordTimeRemaining <= 2.0
                      ? 'text-rose-600 dark:text-red-400 digital-glow-red'
                      : 'text-slate-950 dark:text-white digital-glow-ink'
                  }`}
                >
                  {wordTimeFormatted.whole}.{wordTimeFormatted.hundredths}
                </span>
              </div>

              {/* Single Word Progress Bar */}
              <div className="w-48 sm:w-64 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mt-2.5">
                <div
                  className={`h-full transition-all duration-75 ${
                    phase === 'cooldown'
                      ? 'bg-amber-500'
                      : wordTimeRemaining <= 2.0
                      ? 'bg-rose-600'
                      : 'bg-slate-900 dark:bg-amber-400'
                  }`}
                  style={{
                    width: `${
                      phase === 'cooldown'
                        ? (1 - cooldownProgressRatio) * 100
                        : wordProgressRatio * 100
                    }%`,
                  }}
                />
              </div>

              {phase === 'cooldown' && nextWord && (
                <p className="text-xs text-amber-800 dark:text-amber-300 font-mono mt-1.5 font-semibold">
                  次: No. {nextWord.id}
                  {settings.displayMode === 'word_and_timer' && (
                    <span className="ml-1.5 font-sans">({nextWord.word.replace(/\*\*/g, '')})</span>
                  )}
                </p>
              )}
            </div>

            {/* CONTENT CARD */}
            {settings.displayMode === 'timer_only' ? (
              <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl p-6 sm:p-8 flex flex-col items-center text-center shadow-lg">
                <div className="flex items-center gap-2 mb-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span className="uppercase tracking-widest">LEAP WORD NUMBER</span>
                  {getLeapPart(currentWord.id) && (
                    <>
                      <span>·</span>
                      <span className="font-bold text-indigo-700 dark:text-indigo-300">
                        {getLeapPart(currentWord.id)?.shortName}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex items-baseline justify-center gap-2.5">
                  <span className="text-xl sm:text-2xl font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                    No.
                  </span>
                  <div className="relative inline-flex items-center justify-center font-7seg select-none px-2 py-0.5">
                    <span className="text-slate-200/70 dark:text-slate-800/60 font-bold text-5xl sm:text-6xl italic tracking-wider select-none pointer-events-none leading-none">
                      {currentWord.id < 10 ? '8' : currentWord.id < 100 ? '88' : currentWord.id < 1000 ? '888' : '8888'}
                    </span>
                    <span className="absolute inset-0 flex items-center justify-center font-bold text-5xl sm:text-6xl italic tracking-wider text-slate-950 dark:text-white digital-glow-ink leading-none">
                      {currentWord.id}
                    </span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-3">
                  手元のLEAP単語帳 <strong className="text-slate-950 dark:text-white font-mono">No. {currentWord.id}</strong> をチェック
                </p>
              </div>
            ) : (
              <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl p-5 sm:p-6 flex flex-col items-center text-center shadow-lg max-h-[48vh] overflow-y-auto">
                {/* Word Header Metadata (unboxed with separators) */}
                <div className="flex items-center justify-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300 mb-2">
                  <span className="font-bold text-slate-900 dark:text-white">No. {currentWord.id}</span>
                  {getLeapPart(currentWord.id) && (
                    <>
                      <span>·</span>
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {getLeapPart(currentWord.id)?.shortName}
                      </span>
                    </>
                  )}
                  <button
                    onClick={() => speakWord(currentWord.word)}
                    className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    title="発音を聞く (P)"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {/* English Word (with bold support if wrapped in **) */}
                <h2
                  onClick={() => speakWord(currentWord.word)}
                  className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-slate-950 dark:text-white mb-4 cursor-pointer hover:text-indigo-700 dark:hover:text-amber-300 transition break-words max-w-full"
                >
                  <RichBoldText
                    text={currentWord.word}
                    boldClassName="font-black text-amber-700 dark:text-amber-300 underline decoration-amber-500/50 decoration-2 underline-offset-4"
                  />
                </h2>

                {/* Meanings & Paired Examples (split by backslash, circled numbers matched) */}
                {settings.showMeaning && (
                  <div className="w-full">
                    {isMeaningVisible ? (
                      <WordEntriesCard
                        item={currentWord}
                        showMeaning={true}
                        showExamples={settings.showExamples !== false}
                        compact={true}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsManualMeaningRevealed(true)}
                        className="w-full py-3 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                      >
                        {settings.meaningTimingMode === 'after_delay'
                          ? '思い出し中... (タップで意味・例文を即時表示)'
                          : settings.meaningTimingMode === 'last_seconds'
                          ? `残り${Math.max(1, Math.round(wordTimeRemaining - (settings.meaningDelaySeconds || 2)))}秒で答え合わせ (タップで表示)`
                          : 'タップして意味・例文を表示'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Side Vertical Control Panel */}
          <aside
            className="flex flex-col items-stretch gap-2 p-2 sm:p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg shrink-0"
            aria-label="タイマー操作盤"
          >
            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-widest text-center py-0.5 border-b border-slate-200 dark:border-slate-800">
              Control
            </div>

            <button
              onClick={() => setIsPaused(p => !p)}
              className={`w-16 sm:w-20 py-3 px-1 rounded-xl flex flex-col items-center justify-center transition active:scale-95 shadow-sm cursor-pointer ${
                isPaused
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold'
                  : 'bg-slate-900 dark:bg-amber-400 hover:opacity-90 text-white dark:text-slate-950 font-extrabold'
              }`}
              title="一時停止 / 再開 (Space)"
            >
              {isPaused ? <Play className="w-5 h-5 fill-current mb-1" /> : <Pause className="w-5 h-5 fill-current mb-1" />}
              <span className="text-xs leading-tight font-extrabold">{isPaused ? '再開' : '一時停止'}</span>
              <span className="text-[9px] opacity-75 font-mono mt-0.5">Space</span>
            </button>

            <button
              onClick={advanceToNextWord}
              className="w-16 sm:w-20 py-2.5 px-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 flex flex-col items-center justify-center transition active:scale-95 cursor-pointer"
              title="次の単語へ進む (→)"
            >
              <SkipForward className="w-4 h-4 mb-1" />
              <span className="text-xs font-bold">次へ</span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">→</span>
            </button>

            <button
              onClick={goToPreviousWord}
              disabled={currentIndex === 0}
              className="w-16 sm:w-20 py-2.5 px-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 disabled:opacity-30 disabled:pointer-events-none flex flex-col items-center justify-center transition active:scale-95 cursor-pointer"
              title="前の単語に戻る (←)"
            >
              <SkipBack className="w-4 h-4 mb-1" />
              <span className="text-xs font-bold">前へ</span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">←</span>
            </button>

            <button
              onClick={restartCurrentWord}
              className="w-16 sm:w-20 py-2.5 px-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 flex flex-col items-center justify-center transition active:scale-95 cursor-pointer"
              title="現在の単語をやり直す (R)"
            >
              <RotateCcw className="w-4 h-4 mb-1" />
              <span className="text-xs font-bold">やり直し</span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">R</span>
            </button>

            {settings.displayMode === 'word_and_timer' && (
              <button
                onClick={() => speakWord(currentWord.word)}
                className="w-16 sm:w-20 py-2 px-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex flex-col items-center justify-center transition active:scale-95 cursor-pointer"
                title="発音を聞く (P)"
              >
                <Volume2 className="w-3.5 h-3.5 mb-0.5" />
                <span className="text-[11px] font-bold">発音</span>
                <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">P</span>
              </button>
            )}
          </aside>
        </div>
      </main>

      {/* Bottom Persistent Bar */}
      <footer className="w-full border-t border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md px-4 sm:px-6 py-3 z-20">
        <div className="max-w-4xl mx-auto flex items-center justify-between text-xs">
          <div className="flex items-center gap-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
            <span>
              単語進捗: <strong className="text-slate-950 dark:text-white">{currentIndex + 1}</strong> / {words.length}
            </span>
            <span className="hidden sm:inline">({Math.round(totalProgressPercent)}%)</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-600 dark:text-slate-400 text-xs font-semibold">全体の経過時間:</span>
            <span className="font-7seg text-xl sm:text-2xl font-bold italic text-slate-950 dark:text-white digital-glow-ink tracking-widest bg-slate-100 dark:bg-slate-900 px-3.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 tabular-nums">
              {totalFormatted}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
