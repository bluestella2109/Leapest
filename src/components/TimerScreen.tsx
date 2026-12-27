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
  ArrowLeftRight,
  SlidersHorizontal,
  AlertTriangle,
  X,
  Circle,
  ArrowRight,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  WordItem,
  TimerSettings,
  TimerPhase,
  ThemeMode,
  WordStatus,
  WordPriority,
  StudyDirection,
  JpSpeechMode,
  TimerDisplayPrefs,
  DEFAULT_TIMER_DISPLAY_PREFS,
  SavedTimerSnapshot,
} from '../types';
import { playAlertSound, speakWord, speakJapanese, stopSpeech, playRedSheetSlideSound } from '../utils/audio';
import { ListeningSpeedToggle } from './ListeningSpeedToggle';
import { recordLearningSession, formatDurationHuman, awardLearningXp } from '../utils/history';
import { persistSavedTimerSnapshot, clearSavedTimerSnapshot } from '../utils/timer';
import { autoSyncLeaderboardToSheet } from '../utils/rankingService';
import {
  getMasteredWords,
  getVagueWords,
  getWordMissCounts,
  getWordCorrectCounts,
  isRepeatedlyMissed,
  setWordStatus,
  getWordBookmarks,
  toggleWordBookmark,
  getWordPriorities,
  setWordPriority,
} from '../utils/wordbook';
import { RichBoldText } from '../utils/wordFormat';
import { getWordInsights } from '../utils/wordInsights';
import { getIdiomInsights } from '../utils/idiomInsights';
import { getSyntaxInsights } from '../utils/syntaxInsights';
import { getWordPhonetic } from '../utils/phonetics';
import { WordEntriesCard } from './WordEntriesCard';
import { WordStatusButtons } from './WordStatusButtons';
import { WordPriorityControl } from './WordPriorityControl';
import { RpgArcaneRing } from './RpgDecorations';
import { MicSpeechCheckButton } from './MicSpeechCheckButton';
import type { SpeechEvaluationResult } from '../utils/speechRecognition';
import { stripWordMarkup } from '../utils/wordFormat';
import { playQuizSound } from '../utils/audio';

function shuffleWordArray(arr: WordItem[]): WordItem[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface TimerScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onExit: () => void;
  onDisableUnmemorizedFilter: () => void;
  onOpenHistory: () => void;
  onOpenDashboard: () => void;
  onUpdateDisplayPrefs?: (prefs: TimerDisplayPrefs) => void;
  onSessionRecorded?: () => void;
  onMasteryChanged?: () => void;
  resumeSnapshot?: SavedTimerSnapshot | null;
  onSavedSnapshotChange?: (snapshot: SavedTimerSnapshot | null) => void;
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
  onUpdateDisplayPrefs,
  onSessionRecorded,
  onMasteryChanged,
  resumeSnapshot,
  onSavedSnapshotChange,
}) => {
  const [sessionList, setSessionList] = useState<WordItem[]>(() => words);

  useEffect(() => {
    setSessionList(words);
  }, [words]);

  const initialIdx =
    resumeSnapshot && words.length > 0
      ? Math.max(0, Math.min(words.length - 1, resumeSnapshot.currentIndex))
      : 0;
  const [currentIndex, setCurrentIndex] = useState(initialIdx);
  const [phase, setPhase] = useState<TimerPhase>(resumeSnapshot ? resumeSnapshot.phase : 'word');
  const [isPaused, setIsPaused] = useState(false);

  const [studyDirection, setStudyDirection] = useState<StudyDirection>(
    resumeSnapshot?.studyDirection || settings.studyDirection || 'en_to_jp'
  );
  const [jpSpeechMode, setJpSpeechMode] = useState<JpSpeechMode>(
    resumeSnapshot?.jpSpeechMode || settings.jpSpeechMode || 'off'
  );

  const [displayPrefs, setDisplayPrefs] = useState<TimerDisplayPrefs>(() => ({
    ...DEFAULT_TIMER_DISPLAY_PREFS,
    ...(settings.displayPrefs || {}),
  }));
  const displayPrefsRef = useRef<TimerDisplayPrefs>(displayPrefs);
  displayPrefsRef.current = displayPrefs;
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);

  useEffect(() => {
    const synced = {
      ...DEFAULT_TIMER_DISPLAY_PREFS,
      ...(settings.displayPrefs || {}),
    };
    displayPrefsRef.current = synced;
    setDisplayPrefs(synced);
  }, [settings.displayPrefs]);

  const updatePref = <K extends keyof TimerDisplayPrefs>(key: K, value: TimerDisplayPrefs[K]) => {
    const next = { ...displayPrefsRef.current, [key]: value };
    displayPrefsRef.current = next;
    setDisplayPrefs(next);
    onUpdateDisplayPrefs?.(next);
  };

  const speedMultiplier = settings.speedMultiplier || 1;
  const [timeLeftMs, setTimeLeftMs] = useState<number>(
    resumeSnapshot && resumeSnapshot.timeLeftMs > 0
      ? resumeSnapshot.timeLeftMs
      : Math.round(settings.intervalSeconds * 1000)
  );
  const [manualReveal, setManualReveal] = useState(false);

  const dataset = settings.dataset || 'words';
  const isIdiom = dataset === 'idioms';
  const isSyntax = dataset === 'syntax';
  const unitLabel = isSyntax ? '構文' : isIdiom ? '熟語' : '語';
  const itemLabel = isSyntax ? '英語構文' : isIdiom ? '英熟語' : '単語';
  const [masteredIds, setMasteredIds] = useState<Set<number>>(() => getMasteredWords(dataset));
  const [vagueIds, setVagueIds] = useState<Set<number>>(() => getVagueWords(dataset));
  const [missCounts, setMissCounts] = useState<Record<number, number>>(() => getWordMissCounts(dataset));
  const [correctCounts, setCorrectCounts] = useState<Record<number, number>>(() => getWordCorrectCounts(dataset));
  const [bookmarkIds, setBookmarkIds] = useState<Set<number>>(() => getWordBookmarks(dataset));
  const [priorities, setPriorities] = useState<Record<number, WordPriority>>(() => getWordPriorities(dataset));
  const [masteryFlashId, setMasteryFlashId] = useState<number | null>(null);
  const [xpPopupWordId, setXpPopupWordId] = useState<number | null>(null);
  const [exitingCard, setExitingCard] = useState<{ key: string; word: string; meaning: string } | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const [speechFeedback, setSpeechFeedback] = useState<{
    matched: boolean;
    score: number;
    transcript: string;
  } | null>(null);

  const triggerDeckSlideOut = useCallback((wordItem: WordItem | null | undefined, idx: number) => {
    if (!wordItem) return;
    if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    setExitingCard({
      key: `${wordItem.id}_${idx}_${Date.now()}`,
      word: stripWordMarkup(wordItem.word),
      meaning: stripWordMarkup(wordItem.meaning),
    });
    exitTimerRef.current = window.setTimeout(() => {
      setExitingCard(null);
    }, 940);
  }, []);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  const [isSoundMuted, setIsSoundMuted] = useState(!settings.soundEnabled);
  const [sessionWordsDone, setSessionWordsDone] = useState(
    resumeSnapshot ? resumeSnapshot.sessionWordsDone : 0
  );
  const [sessionElapsedSec, setSessionElapsedSec] = useState(
    resumeSnapshot ? Math.floor(resumeSnapshot.elapsedMsTotal / 1000) : 0
  );
  const [sessionSaved, setSessionSaved] = useState(false);
  const sessionSavedRef = useRef<boolean>(false);
  sessionSavedRef.current = sessionSaved;

  const lastTickTimeRef = useRef<number>(Date.now());
  const phaseRef = useRef<TimerPhase>(phase);
  const currentIndexRef = useRef<number>(currentIndex);
  const isPausedRef = useRef<boolean>(isPaused);
  const timeLeftMsRef = useRef<number>(timeLeftMs);
  const sessionListRef = useRef<WordItem[]>(sessionList);
  const sessionWordsDoneRef = useRef<number>(sessionWordsDone);
  const studyDirectionRef = useRef<StudyDirection>(studyDirection);
  const jpSpeechModeRef = useRef<JpSpeechMode>(jpSpeechMode);
  const manualRevealRef = useRef<boolean>(manualReveal);
  const elapsedAccumulatorRef = useRef<number>(resumeSnapshot ? resumeSnapshot.elapsedMsTotal : 0);
  const flushedSecondsRef = useRef<number>(resumeSnapshot ? resumeSnapshot.flushedSeconds : 0);
  const spokenEnKeyRef = useRef<string>('');
  const spokenJpKeyRef = useRef<string>('');

  phaseRef.current = phase;
  currentIndexRef.current = currentIndex;
  isPausedRef.current = isPaused;
  timeLeftMsRef.current = timeLeftMs;
  sessionListRef.current = sessionList;
  sessionWordsDoneRef.current = sessionWordsDone;
  studyDirectionRef.current = studyDirection;
  jpSpeechModeRef.current = jpSpeechMode;
  manualRevealRef.current = manualReveal;

  const currentWord = sessionList[currentIndex] || null;
  const totalWords = sessionList.length;

  const currentStatus: WordStatus = currentWord
    ? masteredIds.has(currentWord.id)
      ? 'mastered'
      : vagueIds.has(currentWord.id)
      ? 'vague'
      : 'unmemorized'
    : 'unmemorized';
  const currentMissCount = currentWord ? Number(missCounts[currentWord.id] || 0) : 0;
  const currentCorrectCount = currentWord ? Number(correctCounts[currentWord.id] || 0) : 0;
  const isCurrentRepeatedMiss = currentWord ? isRepeatedlyMissed(currentWord.id, missCounts) : false;
  const isCurrentBookmarked = currentWord ? bookmarkIds.has(currentWord.id) : false;

  const buildCurrentSnapshot = useCallback((): SavedTimerSnapshot | null => {
    if (sessionListRef.current.length === 0 || phaseRef.current === 'finished') return null;
    const snapPhase: 'word' | 'cooldown' = phaseRef.current === 'cooldown' ? 'cooldown' : 'word';
    return {
      wordIds: sessionListRef.current.map(w => w.id),
      currentIndex: Math.max(0, Math.min(sessionListRef.current.length - 1, currentIndexRef.current)),
      phase: snapPhase,
      timeLeftMs: Math.max(100, timeLeftMsRef.current),
      sessionWordsDone: sessionWordsDoneRef.current,
      elapsedMsTotal: elapsedAccumulatorRef.current,
      flushedSeconds: flushedSecondsRef.current,
      settings,
      studyDirection: studyDirectionRef.current,
      jpSpeechMode: jpSpeechModeRef.current,
      savedAt: Date.now(),
    };
  }, [settings]);

  const flushUnrecordedTime = useCallback(
    (completed: boolean, countOverride?: number) => {
      const totalSec = Math.round(elapsedAccumulatorRef.current / 1000);
      const delta = Math.max(0, totalSec - flushedSecondsRef.current);
      if (completed) {
        clearSavedTimerSnapshot();
        onSavedSnapshotChange?.(null);
      }
      if (sessionSavedRef.current) return;
      if (delta < 2 && !completed) return;

      const recordSec = Math.max(completed ? 2 : 0, delta);
      if (recordSec > 0) {
        const count = countOverride ?? Math.max(1, sessionWordsDoneRef.current + (completed ? 1 : 0));
        recordLearningSession({
          durationSeconds: recordSec,
          wordsCount: count,
          rangeStart: settings.rangeStart,
          rangeEnd: settings.rangeEnd,
          displayMode: settings.displayMode,
          completed,
        });
        flushedSecondsRef.current = totalSec;
        onSessionRecorded?.();
        autoSyncLeaderboardToSheet();
      }
      if (completed) {
        sessionSavedRef.current = true;
        setSessionSaved(true);
      }
    },
    [
      settings.rangeStart,
      settings.rangeEnd,
      settings.displayMode,
      onSessionRecorded,
      onSavedSnapshotChange,
    ]
  );

  const saveCompletedSession = useCallback(
    (completed: boolean, countOverride?: number) => {
      flushUnrecordedTime(completed, countOverride);
    },
    [flushUnrecordedTime]
  );

  const isTargetRevealed = useMemo(() => {
    if (phase === 'cooldown') return true;
    if (studyDirection === 'en_to_jp' && !settings.showMeaning) return false;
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
    studyDirection,
    settings.showMeaning,
    settings.meaningTimingMode,
    settings.meaningDelaySeconds,
    settings.intervalSeconds,
    timeLeftMs,
    phase,
    manualReveal,
  ]);

  useEffect(() => {
    manualRevealRef.current = false;
    setManualReveal(false);
    setSpeechFeedback(null);
    spokenEnKeyRef.current = '';
    spokenJpKeyRef.current = '';
  }, [currentIndex, currentWord?.id, studyDirection]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (phase === 'finished' || sessionList.length === 0) return;
    const snap = buildCurrentSnapshot();
    if (snap) {
      persistSavedTimerSnapshot(snap);
      onSavedSnapshotChange?.(snap);
    }
  }, [currentIndex, isPaused, studyDirection, jpSpeechMode, phase, sessionList.length, buildCurrentSnapshot, onSavedSnapshotChange]);

  useEffect(() => {
    if (phase === 'finished') return;
    const id = setInterval(() => {
      if (isPausedRef.current || phaseRef.current === 'finished') return;
      const snap = buildCurrentSnapshot();
      if (snap) {
        persistSavedTimerSnapshot(snap);
      }
    }, 5000);
    return () => clearInterval(id);
  }, [phase, buildCurrentSnapshot]);

  useEffect(() => {
    if (isPaused) {
      stopSpeech();
    }
  }, [isPaused]);

  useEffect(() => {
    if (!currentWord || phase !== 'word' || isPaused || settings.displayMode !== 'word_and_timer') return;

    const speechKey = `${currentIndex}:${currentWord.id}:${studyDirection}`;
    const needEn =
      settings.speechEnabled &&
      spokenEnKeyRef.current !== speechKey &&
      (studyDirection === 'en_to_jp' || isTargetRevealed);
    const needJp =
      jpSpeechMode === 'auto' &&
      spokenJpKeyRef.current !== speechKey &&
      (studyDirection === 'jp_to_en' || isTargetRevealed);

    if (!needEn && !needJp) return;

    if (needEn && needJp) {
      spokenEnKeyRef.current = speechKey;
      spokenJpKeyRef.current = speechKey;
      if (studyDirection === 'en_to_jp') {
        speakWord(currentWord.word, () => {
          if (!isPausedRef.current) {
            speakJapanese(currentWord.meaning, undefined, false);
          }
        });
      } else {
        speakJapanese(currentWord.meaning, () => {
          if (!isPausedRef.current) {
            speakWord(currentWord.word);
          }
        });
      }
    } else if (needEn) {
      spokenEnKeyRef.current = speechKey;
      speakWord(currentWord.word);
    } else if (needJp) {
      spokenJpKeyRef.current = speechKey;
      speakJapanese(currentWord.meaning);
    }
  }, [
    currentIndex,
    currentWord,
    phase,
    isPaused,
    isTargetRevealed,
    studyDirection,
    jpSpeechMode,
    settings.speechEnabled,
    settings.displayMode,
  ]);

  useEffect(() => {
    if (totalWords === 0) return;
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
      const next = timeLeftMsRef.current - effectiveDelta;
      if (next > 0) {
        timeLeftMsRef.current = next;
        setTimeLeftMs(next);
        return;
      }

      if (phaseRef.current === 'word') {
        if (!isSoundMuted) {
          playAlertSound(settings.soundType, settings.soundVolume);
        }
        const cooldownMs = Math.round(settings.cooldownSeconds * 1000);
        phaseRef.current = 'cooldown';
        timeLeftMsRef.current = cooldownMs;
        setPhase('cooldown');
        setTimeLeftMs(cooldownMs);
        return;
      }

      if (phaseRef.current === 'cooldown') {
        const nextIdx = currentIndexRef.current + 1;
        setSessionWordsDone(d => d + 1);

        if (nextIdx >= totalWords) {
          if (settings.loop) {
            if (settings.shuffle) {
              setSessionList(prev => shuffleWordArray(prev));
            }
            spokenEnKeyRef.current = '';
            spokenJpKeyRef.current = '';
            const wordMs = Math.round(settings.intervalSeconds * 1000);
            currentIndexRef.current = 0;
            phaseRef.current = 'word';
            timeLeftMsRef.current = wordMs;
            setCurrentIndex(0);
            setPhase('word');
            setTimeLeftMs(wordMs);
          } else {
            phaseRef.current = 'finished';
            timeLeftMsRef.current = 0;
            setPhase('finished');
            setTimeLeftMs(0);
            saveCompletedSession(true, totalWords);
            try {
              confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
            } catch {}
          }
        } else {
          triggerDeckSlideOut(sessionListRef.current[currentIndexRef.current], currentIndexRef.current);
          const wordMs = Math.round(settings.intervalSeconds * 1000);
          currentIndexRef.current = nextIdx;
          phaseRef.current = 'word';
          timeLeftMsRef.current = wordMs;
          setCurrentIndex(nextIdx);
          setPhase('word');
          setTimeLeftMs(wordMs);
        }
      }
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
    settings.shuffle,
    totalWords,
    saveCompletedSession,
    triggerDeckSlideOut,
  ]);

  const handleSelectWordStatus = useCallback(
    (wordId: number, status: WordStatus) => {
      const wasMastered = masteredIds.has(wordId);
      setWordStatus(wordId, status, { incrementMissIfUnmemorized: true }, dataset);
      setMasteredIds(new Set(getMasteredWords(dataset)));
      setVagueIds(new Set(getVagueWords(dataset)));
      setMissCounts({ ...getWordMissCounts(dataset) });
      setCorrectCounts({ ...getWordCorrectCounts(dataset) });

      if (status === 'mastered' && !wasMastered) {
        awardLearningXp(5);
        setMasteryFlashId(wordId);
        setXpPopupWordId(wordId);
        setTimeout(() => setMasteryFlashId(null), 500);
        setTimeout(() => setXpPopupWordId(null), 1000);
      }
      onMasteryChanged?.();
    },
    [masteredIds, onMasteryChanged, dataset]
  );

  const handleToggleBookmarkCurrent = useCallback(() => {
    if (!currentWord) return;
    toggleWordBookmark(currentWord.id, dataset);
    setBookmarkIds(new Set(getWordBookmarks(dataset)));
  }, [currentWord, dataset]);

  const handleChangePriority = useCallback((wordId: number, priority: WordPriority) => {
    const next = setWordPriority(wordId, priority, dataset);
    setPriorities({ ...next });
  }, [dataset]);

  const handlePrevWord = useCallback(() => {
    if (currentIndex <= 0) return;
    const nextIdx = Math.max(0, currentIndex - 1);
    const wordMs = Math.round(settings.intervalSeconds * 1000);
    currentIndexRef.current = nextIdx;
    phaseRef.current = 'word';
    timeLeftMsRef.current = wordMs;
    setCurrentIndex(nextIdx);
    setPhase('word');
    setTimeLeftMs(wordMs);
  }, [currentIndex, settings.intervalSeconds]);

  const handleNextWord = useCallback(() => {
    if (currentIndex + 1 >= totalWords) {
      if (settings.loop) {
        if (settings.shuffle) {
          setSessionList(prev => shuffleWordArray(prev));
        }
        spokenEnKeyRef.current = '';
        spokenJpKeyRef.current = '';
        const wordMs = Math.round(settings.intervalSeconds * 1000);
        currentIndexRef.current = 0;
        phaseRef.current = 'word';
        timeLeftMsRef.current = wordMs;
        setCurrentIndex(0);
        setPhase('word');
        setTimeLeftMs(wordMs);
      } else {
        phaseRef.current = 'finished';
        timeLeftMsRef.current = 0;
        setPhase('finished');
        setTimeLeftMs(0);
        saveCompletedSession(true, totalWords);
      }
      return;
    }
    triggerDeckSlideOut(sessionList[currentIndex], currentIndex);
    const nextIdx = currentIndex + 1;
    const wordMs = Math.round(settings.intervalSeconds * 1000);
    currentIndexRef.current = nextIdx;
    phaseRef.current = 'word';
    timeLeftMsRef.current = wordMs;
    setCurrentIndex(nextIdx);
    setSessionWordsDone(d => d + 1);
    setPhase('word');
    setTimeLeftMs(wordMs);
  }, [currentIndex, totalWords, settings.loop, settings.shuffle, settings.intervalSeconds, saveCompletedSession, sessionList, triggerDeckSlideOut]);

  const handleRestartSession = () => {
    clearSavedTimerSnapshot();
    onSavedSnapshotChange?.(null);
    if (settings.shuffle) {
      setSessionList(prev => shuffleWordArray(prev));
    }
    spokenEnKeyRef.current = '';
    spokenJpKeyRef.current = '';
    const wordMs = Math.round(settings.intervalSeconds * 1000);
    currentIndexRef.current = 0;
    phaseRef.current = 'word';
    timeLeftMsRef.current = wordMs;
    sessionSavedRef.current = false;
    setCurrentIndex(0);
    setPhase('word');
    setIsPaused(false);
    setTimeLeftMs(wordMs);
    setSessionWordsDone(0);
    setSessionElapsedSec(0);
    elapsedAccumulatorRef.current = 0;
    flushedSecondsRef.current = 0;
    setSessionSaved(false);
  };

  const handleExitWithSave = useCallback(() => {
    stopSpeech();
    if (phaseRef.current !== 'finished') {
      saveCompletedSession(false);
      const snap = buildCurrentSnapshot();
      if (snap) {
        persistSavedTimerSnapshot(snap);
        onSavedSnapshotChange?.(snap);
      }
    }
    onExit();
  }, [saveCompletedSession, buildCurrentSnapshot, onSavedSnapshotChange, onExit]);

  const handleToggleManualReveal = useCallback(() => {
    const next = !manualRevealRef.current;
    manualRevealRef.current = next;
    setManualReveal(next);
    playRedSheetSlideSound(next, settings.soundVolume);
  }, [settings.soundVolume]);

  useEffect(() => {
    if (!currentWord) return;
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
        handleSelectWordStatus(currentWord.id, currentStatus === 'mastered' ? 'unmemorized' : 'mastered');
      } else if (e.code === 'KeyX') {
        e.preventDefault();
        handleSelectWordStatus(currentWord.id, 'unmemorized');
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        handleSelectWordStatus(currentWord.id, 'vague');
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        handleToggleManualReveal();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        speakWord(currentWord.word);
      } else if (e.code === 'KeyJ') {
        e.preventDefault();
        speakJapanese(currentWord.meaning);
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
    handleSelectWordStatus,
    handleToggleManualReveal,
    currentWord,
    currentStatus,
    handleExitWithSave,
  ]);

  const phaseTotalMs =
    phase === 'cooldown' ? settings.cooldownSeconds * 1000 : settings.intervalSeconds * 1000;
  const timerProgressPct = Math.max(0, Math.min(100, (timeLeftMs / Math.max(1, phaseTotalMs)) * 100));
  const sessionProgressPct =
    totalWords > 0
      ? Math.round(((currentIndex + (phase === 'finished' ? 1 : 0)) / totalWords) * 100)
      : 0;

  const currentInsights = useMemo(
    () => {
      if (!currentWord) return null;
      if (isSyntax) {
        const ins = getSyntaxInsights(currentWord);
        const synNote = ins.synonyms.length > 0 ? ` ／ 類似: ${ins.synonyms[0].phrase}` : '';
        const antNote = ins.antonyms.length > 0 ? ` ／ 対比: ${ins.antonyms[0].phrase}` : '';
        return { topic: ins.patternLabel, memoryTip: `${ins.memoryTip}${synNote}${antNote}` };
      }
      if (isIdiom) {
        const ins = getIdiomInsights(currentWord);
        const synNote = ins.synonyms.length > 0 ? ` ／ 類義: ${ins.synonyms[0].phrase}` : '';
        const antNote = ins.antonyms.length > 0 ? ` ／ 対義: ${ins.antonyms[0].phrase}` : '';
        return { topic: ins.patternLabel, memoryTip: `${ins.memoryTip}${synNote}${antNote}` };
      }
      return getWordInsights(currentWord);
    },
    [currentWord, isIdiom, isSyntax]
  );

  if (totalWords === 0 || !currentWord) {
    return (
      <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] flex flex-col items-center justify-center p-6 relative z-10">
        <div className="relative max-w-md w-full bg-white dark:bg-[#1F183B] border border-purple-200 dark:border-purple-800 rounded-3xl p-8 text-center shadow-xl space-y-5 animate-card-enter overflow-hidden">
          <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-md">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-extrabold text-[#1E1638] dark:text-white">
              対象の{itemLabel}がありません
            </h2>
            <p className="text-xs sm:text-sm text-[#594E78] dark:text-purple-200/75 leading-relaxed">
              選択された範囲（No.{settings.rangeStart}〜{settings.rangeEnd}）に条件へ一致する{itemLabel}が見つかりませんでした。
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            {(settings.onlyUnmemorized || settings.weakWordsOnly) && (
              <button
                type="button"
                onClick={onDisableUnmemorizedFilter}
                className="w-full py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer"
              >
                抽出フィルターを解除してホームに戻る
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

  return (
    <div className="h-dvh max-h-dvh overflow-hidden warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] flex flex-col transition-colors duration-200 relative z-10">
      {/* Compact Top Bar */}
      <header className="shrink-0 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-2.5 sm:px-5 h-12 sm:h-14 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExitWithSave}
              className="px-2 sm:px-3 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[11px] sm:text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1 sm:gap-1.5 transition cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span className="hidden sm:inline">保存して中断</span>
              <span className="sm:hidden">中断保存</span>
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest ロゴ"
                className="w-7 h-7 rounded-full object-cover border border-purple-300/70"
              />
              <span className="text-sm font-extrabold tracking-tight text-[#1E1638] dark:text-white">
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
              onClick={() => setIsCustomizeOpen(o => !o)}
              className={`px-2 sm:px-2.5 py-1.5 sm:p-2 rounded-xl border text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                isCustomizeOpen
                  ? 'bg-purple-600 border-purple-600 text-white'
                  : 'border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300'
              }`}
              title="画面カスタマイズ"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden md:inline">見た目</span>
            </button>
            <button
              type="button"
              onClick={() => setIsSoundMuted(m => !m)}
              className="p-1.5 sm:p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 transition cursor-pointer"
              title={isSoundMuted ? 'サウンドON' : 'ミュート'}
            >
              {isSoundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenDashboard}
              className="p-1.5 sm:p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 transition cursor-pointer"
              title="統計グラフ"
            >
              <BarChart3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="p-1.5 sm:p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-[#4B386B] dark:text-purple-200 transition cursor-pointer"
              title="学習履歴"
            >
              <History className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-1.5 sm:p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-600 dark:text-purple-300 transition cursor-pointer"
              title="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
        {/* Session progress line */}
        {displayPrefs.showProgressBar && (
          <div className="w-full h-1 bg-purple-100 dark:bg-purple-950/70">
            <div
              className="h-full bg-gradient-to-r from-purple-400 via-violet-500 to-indigo-500 transition-all duration-300"
              style={{ width: `${sessionProgressPct}%` }}
            />
          </div>
        )}
      </header>

      {/* Quick Timer Screen Customize Drawer */}
      {isCustomizeOpen && (
        <div className="shrink-0 border-b border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md backdrop-blur-md px-3 sm:px-6 py-3 animate-card-enter">
          <div className="max-w-6xl mx-auto space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-extrabold text-[#1E1638] dark:text-white flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>タイマー画面の見た目カスタマイズ</span>
              </div>
              <button
                type="button"
                onClick={() => setIsCustomizeOpen(false)}
                className="p-1 rounded-lg text-[#594E78] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer"
                aria-label="閉じる"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <div className="flex items-center gap-1">
                <span className="font-bold text-[#594E78] dark:text-purple-300 mr-1">文字サイズ:</span>
                {([
                  { id: 'compact', label: '小' },
                  { id: 'standard', label: '標準' },
                  { id: 'large', label: '大' },
                ] as const).map(sz => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => updatePref('fontScale', sz.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                      displayPrefs.fontScale === sz.id
                        ? 'bg-purple-600 border-purple-600 text-white'
                        : 'bg-purple-50 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <span className="font-bold text-[#594E78] dark:text-purple-300 mr-1">時計:</span>
                {([
                  { id: 'digital', label: '7セグ' },
                  { id: 'minimal', label: 'シンプル' },
                  { id: 'hidden', label: '非表示' },
                ] as const).map(cs => (
                  <button
                    key={cs.id}
                    type="button"
                    onClick={() => updatePref('clockStyle', cs.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                      displayPrefs.clockStyle === cs.id
                        ? 'bg-purple-600 border-purple-600 text-white'
                        : 'bg-purple-50 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200'
                    }`}
                  >
                    {cs.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { key: 'showPhonetic', label: '発音記号' },
                  { key: 'showMemoryTip', label: '覚え方' },
                  { key: 'showWordStats', label: '正解・誤答統計' },
                  { key: 'showProgressBar', label: '進捗バー' },
                ] as const).map(t => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => updatePref(t.key, !displayPrefs[t.key])}
                    className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                      displayPrefs[t.key]
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-purple-50 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800 text-[#594E78] dark:text-purple-300'
                    }`}
                  >
                    {t.label}: {displayPrefs[t.key] ? 'ON' : 'OFF'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Finished Celebration View */}
      {phase === 'finished' ? (
        <main className="flex-1 min-h-0 max-w-xl w-full mx-auto px-4 py-4 flex items-center justify-center overflow-hidden">
          <div className="relative w-full bg-white dark:bg-[#1F183B] border border-purple-200 dark:border-purple-800 rounded-3xl p-6 sm:p-7 text-center shadow-2xl space-y-5 animate-pop-spring overflow-hidden">
            <div className="w-14 h-14 rounded-2xl bg-purple-600 text-white flex items-center justify-center mx-auto shadow-lg">
              <Sparkles className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-mono font-bold uppercase tracking-widest text-purple-600 dark:text-purple-400">
                STAGE QUEST CLEAR
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1E1638] dark:text-white">
                {totalWords} {unitLabel} 攻略完了！
              </h2>
              <p className="text-xs sm:text-sm text-[#594E78] dark:text-purple-200/75">
                クリアタイム: {formatDurationHuman(sessionElapsedSec)} · EXPと統計グラフが更新されました
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleRestartSession}
                className="flex-1 py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer"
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
          {/* Left: Stacked Timer + Word Stage (matches video right-slide deck advance) */}
          <div
            className="quest-deck-stack flex-1 min-h-0 lg:col-span-8 flex flex-col pt-3"
            data-deck-depth={Math.max(0, Math.min(2, totalWords - currentIndex - 1))}
            data-deck-advancing={exitingCard ? 'true' : undefined}
          >
            {exitingCard && (
              <div
                key={exitingCard.key}
                aria-hidden="true"
                className="quest-deck-exit-right absolute inset-x-0 top-3 bottom-0 z-20 pointer-events-none rounded-3xl bg-white/95 dark:bg-[#1F183B]/95 border border-purple-200/80 dark:border-purple-400/25 shadow-xl p-6 flex flex-col items-center justify-center text-center gap-2"
              >
                <div className="text-2xl sm:text-3xl font-extrabold text-[#1E1638] dark:text-white">
                  {exitingCard.word}
                </div>
                <div className="text-xs sm:text-sm font-bold text-[#645785] dark:text-purple-200/80 line-clamp-2">
                  {exitingCard.meaning}
                </div>
              </div>
            )}
            <section
              key={`timer-card-${currentWord.id}-${currentIndex}`}
              className={`relative z-10 flex-1 min-h-0 rounded-3xl p-3.5 sm:p-5 shadow-xl flex flex-col justify-between gap-2 sm:gap-3 overflow-hidden border ${
                exitingCard ? 'quest-deck-promote' : ''
              } ${
                masteryFlashId === currentWord.id ? 'quest-correct-sheen ' : ''
              }${
                isCurrentRepeatedMiss
                  ? 'bg-rose-50/45 dark:bg-[#231420]/95 border-rose-300 dark:border-rose-700/80'
                  : 'bg-white/92 dark:bg-[#1F183B]/92 backdrop-blur-md border-purple-200/65 dark:border-purple-400/18'
              }`}
            >
              {/* Word No. + Direct Memorized Toggle Header */}
              <div className="relative z-10 shrink-0 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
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
                  {isPaused ? 'PAUSED' : phase === 'cooldown' ? 'NEXT STAGE...' : 'ACTIVE'}
                </span>
                {displayPrefs.showWordStats && (currentCorrectCount > 0 || currentMissCount > 0) && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tabular-nums text-[#4B386B] dark:text-purple-200">
                    <span className="text-purple-300 dark:text-purple-700">·</span>
                    <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                      <Circle className="w-3 h-3" />
                      <span>{currentCorrectCount}</span>
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                      <X className="w-3 h-3" />
                      <span>{currentMissCount}</span>
                    </span>
                  </span>
                )}
                {isCurrentRepeatedMiss && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>要注意</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 relative flex-wrap justify-end">
                {xpPopupWordId === currentWord.id && (
                  <span className="animate-xp-float absolute -top-6 right-0 text-xs font-mono font-extrabold text-emerald-600 dark:text-emerald-400 pointer-events-none">
                    +5 XP!
                  </span>
                )}

                {settings.displayMode === 'word_and_timer' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setStudyDirection(d => (d === 'en_to_jp' ? 'jp_to_en' : 'en_to_jp'))
                      }
                      className="px-2 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50/70 dark:bg-[#251B3D] text-[11px] font-bold text-purple-700 dark:text-purple-200 hover:bg-purple-100 inline-flex items-center gap-1 transition cursor-pointer"
                      title="出題方向を切り替え (英から日 / 日から英)"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      {studyDirection === 'en_to_jp' ? (
                        <span className="inline-flex items-center gap-0.5">
                          <span>英</span>
                          <ArrowRight className="w-3 h-3" />
                          <span>日</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5">
                          <span>日</span>
                          <ArrowRight className="w-3 h-3" />
                          <span>英</span>
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => speakWord(currentWord.word)}
                      className="px-2 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 inline-flex items-center gap-1 text-[11px] font-bold transition cursor-pointer"
                      title="英語を発音 (R)"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">英</span>
                    </button>

                    <MicSpeechCheckButton
                      targetText={stripWordMarkup(currentWord.word)}
                      size="sm"
                      label="英語を発音チェック"
                      onResult={(res: SpeechEvaluationResult) => {
                        setSpeechFeedback({
                          matched: res.matched,
                          score: res.score,
                          transcript: res.transcript,
                        });
                        if (res.matched) {
                          playQuizSound('correct', settings.soundVolume);
                        }
                      }}
                    />

                    {jpSpeechMode !== 'off' && (
                      <button
                        type="button"
                        onClick={() => speakJapanese(currentWord.meaning)}
                        className="px-2 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 inline-flex items-center gap-1 text-[11px] font-bold transition cursor-pointer"
                        title="日本語訳を読み上げ (J)"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>日</span>
                      </button>
                    )}

                    <ListeningSpeedToggle compact includeNormal={false} />

                    <button
                      type="button"
                      onClick={() =>
                        setJpSpeechMode(m => (m === 'off' ? 'auto' : m === 'auto' ? 'manual' : 'off'))
                      }
                      className={`px-2 py-1.5 rounded-xl border text-[10px] font-bold transition cursor-pointer ${
                        jpSpeechMode !== 'off'
                          ? 'border-purple-400 bg-purple-600 text-white'
                          : 'border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-[#645785] dark:text-purple-300'
                      }`}
                      title="日本語読み上げモード切替 (OFF / 自動 / 手動)"
                    >
                      日音声:{jpSpeechMode === 'auto' ? '自動' : jpSpeechMode === 'manual' ? '手動' : 'OFF'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleToggleBookmarkCurrent}
                  className={`p-1.5 sm:p-2 rounded-xl border transition cursor-pointer ${
                    isCurrentBookmarked
                      ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                      : 'border-purple-200/65 dark:border-purple-400/18 text-purple-400 dark:text-purple-600'
                  }`}
                  title="要復習スター"
                >
                  <Star className={`w-4 h-4 ${isCurrentBookmarked ? 'fill-current' : ''}`} />
                </button>

                {/* 3-State Word Status Buttons (✕ / △ / ◯) */}
                <div className={masteryFlashId === currentWord.id ? 'animate-pop-spring' : ''}>
                  <WordStatusButtons
                    wordId={currentWord.id}
                    status={currentStatus}
                    missCount={currentMissCount}
                    correctCount={currentCorrectCount}
                    onSelectStatus={handleSelectWordStatus}
                    size="xs"
                    showLabels={false}
                  />
                </div>
              </div>
            </div>

            {/* Speech Pronunciation Feedback Strip */}
            {speechFeedback && (
              <div
                className={`relative z-10 shrink-0 text-center text-xs font-bold py-1.5 px-3 rounded-xl border ${
                  speechFeedback.matched
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-200'
                    : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-200'
                }`}
              >
                {speechFeedback.matched ? '発音OK！' : 'もう一度発音してみよう'} ({speechFeedback.score}%) 「{speechFeedback.transcript}」
              </div>
            )}

            {/* Countdown Timer (respects displayPrefs.clockStyle) */}
            {displayPrefs.clockStyle !== 'hidden' && (
              <div className="relative z-10 shrink-0 space-y-1.5 text-center">
                {displayPrefs.clockStyle === 'digital' ? (
                  <div className="relative inline-flex items-baseline justify-center gap-2 py-0.5">
                    <div className="absolute inset-0 flex items-center justify-center opacity-35 pointer-events-none">
                      <RpgArcaneRing className="scale-55" />
                    </div>
                    <span
                      className={`relative z-10 font-7seg text-4xl sm:text-5xl lg:text-[3.5rem] font-bold italic select-none leading-none transition-colors ${
                        phase === 'cooldown'
                          ? 'text-violet-600 dark:text-purple-300 digital-glow-orange'
                          : 'text-[#1E1638] dark:text-purple-200 digital-glow-amber'
                      }`}
                    >
                      {(Math.max(0, timeLeftMs) / 1000).toFixed(2)}
                    </span>
                    <span className="relative z-10 text-[11px] font-mono font-bold text-[#594E78] dark:text-purple-300/80">
                      SEC
                    </span>
                  </div>
                ) : (
                  <div className="font-mono font-black text-2xl sm:text-3xl text-[#1E1638] dark:text-purple-200 tabular-nums">
                    {(Math.max(0, timeLeftMs) / 1000).toFixed(1)}s
                  </div>
                )}

                {displayPrefs.showProgressBar && (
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
                )}
              </div>
            )}

            {/* Display Content: Timer Only vs Word & Meaning */}
            {settings.displayMode === 'timer_only' ? (
              <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center">
                <div className="w-full py-6 sm:py-8 px-4 rounded-2xl bg-purple-50/70 dark:bg-[#261F47] border border-purple-200/55 dark:border-purple-400/15 text-center space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <BookOpen className="w-4 h-4" />
                    <span>紙の単語帳で次の番号を見て学習中</span>
                  </div>
                  <div className="text-5xl sm:text-6xl font-extrabold text-[#1E1638] dark:text-white tracking-tight">
                    No. {currentWord.id}
                  </div>
                </div>
              </div>
            ) : (
              <div
                key={currentWord.id}
                className="relative z-10 flex-1 min-h-0 flex flex-col justify-start gap-2 animate-card-enter overflow-hidden"
              >
                {studyDirection === 'en_to_jp' ? (
                  <>
                    <div className="shrink-0 text-center">
                      <h2
                        onClick={() => speakWord(currentWord.word)}
                        className={`font-extrabold text-[#1E1638] dark:text-white tracking-tight cursor-pointer hover:text-purple-700 dark:hover:text-purple-300 transition leading-tight ${
                          displayPrefs.fontScale === 'compact'
                            ? 'text-xl sm:text-2xl lg:text-3xl'
                            : displayPrefs.fontScale === 'large'
                            ? 'text-3xl sm:text-4xl lg:text-5xl'
                            : 'text-2xl sm:text-3xl lg:text-4xl'
                        }`}
                      >
                        <RichBoldText
                          text={currentWord.word}
                          boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-4"
                        />
                      </h2>
                      {displayPrefs.showPhonetic && !isIdiom && !isSyntax && (
                        <div className="font-ipa text-xs sm:text-sm font-medium text-purple-700/90 dark:text-purple-300/90 mt-0.5">
                          {getWordPhonetic(currentWord)}
                        </div>
                      )}
                    </div>

                    {settings.showMeaning && (
                      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2">
                        <WordEntriesCard
                          item={currentWord}
                          dataset={dataset}
                          showMeaning={true}
                          showExamples={settings.showExamples !== false}
                          showInsights={false}
                          compact={true}
                          isHidden={!isTargetRevealed}
                          onReveal={() => {
                            setManualReveal(true);
                            playRedSheetSlideSound(true, settings.soundVolume);
                          }}
                        />
                        {displayPrefs.showMemoryTip && isTargetRevealed && currentInsights && (
                          <div className="rounded-xl border border-purple-200/75 dark:border-purple-400/15 bg-purple-50/70 dark:bg-[#261F47]/85 px-3 py-2 text-[11px] text-[#4B386B] dark:text-purple-200/85 leading-snug">
                            <span className="font-bold text-purple-700 dark:text-purple-300 mr-1.5">
                              [{currentInsights.topic}]
                            </span>
                            <span>{currentInsights.memoryTip}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  /* 日 → 英 モード: 日本語訳を常に先に見せて、英単語＋発音記号を赤シートで隠す */
                  <>
                    <div className="shrink-0 text-center">
                      {!isTargetRevealed ? (
                        <button
                          type="button"
                          onClick={() => {
                            setManualReveal(true);
                            playRedSheetSlideSound(true, settings.soundVolume);
                          }}
                          onPointerDown={() => {
                            setManualReveal(true);
                            playRedSheetSlideSound(true, settings.soundVolume);
                          }}
                          className="relative w-full py-4 px-4 rounded-2xl red-sheet-film text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 overflow-hidden transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] cursor-pointer shadow-md group animate-red-sheet-enter"
                          title="タップして赤シートをスライドして英単語を表示"
                        >
                          <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                          <div className="relative z-10 flex items-center gap-2">
                            <Eye className="w-4 h-4 transition-transform group-hover:scale-110" />
                            <span>赤シートで英単語を隠蔽中 — タップしてスライド (Vキー)</span>
                          </div>
                        </button>
                      ) : (
                        <div className="animate-card-enter">
                          <h2
                            onClick={() => speakWord(currentWord.word)}
                            className={`font-extrabold text-[#1E1638] dark:text-white tracking-tight cursor-pointer hover:text-purple-700 dark:hover:text-purple-300 transition leading-tight ${
                              displayPrefs.fontScale === 'compact'
                                ? 'text-xl sm:text-2xl lg:text-3xl'
                                : displayPrefs.fontScale === 'large'
                                ? 'text-3xl sm:text-4xl lg:text-5xl'
                                : 'text-2xl sm:text-3xl lg:text-4xl'
                            }`}
                          >
                            <RichBoldText
                              text={currentWord.word}
                              boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-4"
                            />
                          </h2>
                          {displayPrefs.showPhonetic && !isIdiom && !isSyntax && (
                            <div className="font-ipa text-xs sm:text-sm font-medium text-purple-700/90 dark:text-purple-300/90 mt-0.5">
                              {getWordPhonetic(currentWord)}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2">
                      <WordEntriesCard
                        item={currentWord}
                        dataset={dataset}
                        showMeaning={true}
                        showExamples={isTargetRevealed && settings.showExamples !== false}
                        showInsights={false}
                        compact={true}
                        isHidden={false}
                      />
                      {displayPrefs.showMemoryTip && isTargetRevealed && currentInsights && (
                        <div className="rounded-xl border border-purple-200/75 dark:border-purple-400/15 bg-purple-50/70 dark:bg-[#261F47]/85 px-3 py-2 text-[11px] text-[#4B386B] dark:text-purple-200/85 leading-snug">
                          <span className="font-bold text-purple-700 dark:text-purple-300 mr-1.5">
                            [{currentInsights.topic}]
                          </span>
                          <span>{currentInsights.memoryTip}</span>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
            </section>
          </div>

          {/* Right / Bottom: Ergonomic Single-Screen RPG Command Deck */}
          <aside className="shrink-0 lg:col-span-4 lg:h-full lg:min-h-0 flex flex-col justify-between gap-2.5">
            <div className="relative bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-3 sm:p-4 shadow-lg flex flex-col justify-center gap-2 lg:flex-1 overflow-hidden">
              <div className="hidden lg:block relative z-10 text-xs font-mono font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                COMMAND DECK
              </div>

              {/* Mobile/Portrait compact grid; Desktop full stacked controls */}
              <div className="relative z-10 grid grid-cols-4 lg:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsPaused(p => !p)}
                  className="col-span-2 lg:col-span-2 py-2.5 lg:py-3.5 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs sm:text-sm shadow-md flex items-center justify-center gap-1.5 transition cursor-pointer"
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
                  className="py-2.5 lg:py-3 rounded-2xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50/70 dark:bg-[#251B3D] hover:bg-purple-100 dark:hover:bg-purple-900/50 disabled:opacity-40 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <SkipBack className="w-4 h-4" />
                  <span>前へ</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextWord}
                  className="py-2.5 lg:py-3 rounded-2xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50/70 dark:bg-[#251B3D] hover:bg-purple-100 dark:hover:bg-purple-900/50 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <span>次へ</span>
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              {/* 3-State Mastery & Priority Controls */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <WordStatusButtons
                  wordId={currentWord.id}
                  status={currentStatus}
                  missCount={currentMissCount}
                  correctCount={currentCorrectCount}
                  onSelectStatus={handleSelectWordStatus}
                  size="md"
                  showLabels={true}
                  className="flex-1 justify-between"
                />

                {settings.displayMode === 'word_and_timer' && settings.meaningTimingMode === 'manual' && (
                  <button
                    type="button"
                    onClick={handleToggleManualReveal}
                    className="px-3 py-2.5 lg:py-3 rounded-2xl border border-purple-200/65 dark:border-purple-400/18 text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center justify-center gap-1 cursor-pointer shrink-0"
                  >
                    {manualReveal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span className="hidden sm:inline">{manualReveal ? '隠す' : '表示'}</span>
                  </button>
                )}
              </div>

              <div className="relative z-10 flex items-center justify-between gap-2 pt-1 border-t border-purple-100 dark:border-purple-900/40">
                <WordPriorityControl
                  wordId={currentWord.id}
                  priority={priorities[currentWord.id] || 'none'}
                  onChangePriority={handleChangePriority}
                  size="xs"
                />
              </div>
            </div>

            <div className="hidden lg:block shrink-0 bg-purple-50/85 dark:bg-[#1E1533]/90 border border-purple-200/55 dark:border-purple-400/15 rounded-2xl p-3.5 text-[11px] text-[#594E78] dark:text-purple-200/75 font-mono space-y-0.5">
              <div className="font-bold text-purple-700 dark:text-purple-300">SHORTCUT KEYS</div>
              <div>Space: 一時停止 · 左右矢印: 移動 · K: 習得 · C: 微妙 · X: 未暗記(+1) · R: 英 · J: 日 · V: シート</div>
            </div>
          </aside>
        </main>
      )}
    </div>
  );
};
