import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  Award,
  Flame,
  Heart,
  Volume2,
  CheckCircle2,
  XCircle,
  Circle,
  Sparkles,
  RotateCcw,
  Star,
  Sun,
  Moon,
  ChevronRight,
  Keyboard,
  Target,
  Zap,
  BookOpen,
  Layers,
  Grid2X2,
  Shuffle,
  Headphones,
  Filter,
  Delete,
  BarChart3,
  ListOrdered,
  Undo2,
  SlidersHorizontal,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { WordItem, TimerSettings, LEAP_PARTS, ThemeMode } from '../types';
import {
  parseWordEntries,
  stripWordMarkup,
  RichBoldText,
  buildBlankedExample,
} from '../utils/wordFormat';
import { playQuizSound, speakWord } from '../utils/audio';
import { recordQuizResult, getUserProfile, awardLearningXp } from '../utils/history';
import { autoSyncLeaderboardToSheet } from '../utils/rankingService';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  toggleWordMastered,
  setWordMastered,
} from '../utils/wordbook';
import { WordEntriesCard } from './WordEntriesCard';
import { getWordPhonetic } from '../utils/phonetics';
import { RpgFrameCorners, RpgArcaneRing, RpgSigilDivider } from './RpgDecorations';

export type QuizMode =
  | 'flashcard'
  | 'match'
  | 'scramble'
  | 'sentence_order'
  | 'listening'
  | 'en_to_jp'
  | 'jp_to_en'
  | 'example_fill'
  | 'spelling'
  | 'survival';

const CHOICE_BASED_MODES: QuizMode[] = [
  'en_to_jp',
  'jp_to_en',
  'example_fill',
  'listening',
  'survival',
];

interface QuizQuestion {
  target: WordItem;
  options: WordItem[];
  isNoneCorrect: boolean;
  blankedSentence?: string;
  exampleSentenceEn?: string;
  jpHint?: string;
  primaryMeaning: string;
  orderedWords?: string[];
  sentencePunctuation?: string;
}

interface MatchPairRound {
  items: WordItem[];
  leftWords: WordItem[];
  rightMeanings: WordItem[];
}

interface QuizScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onOpenDashboard?: () => void;
  onQuizComplete: () => void;
  onMasteryChanged: () => void;
  initialRangeStart?: number;
  initialRangeEnd?: number;
  initialOnlyUnmemorized?: boolean;
}

function pickPrimaryMeaningDisplay(item: WordItem): string {
  const entries = parseWordEntries(item);
  if (entries.length === 0) return stripWordMarkup(item.meaning);
  const first = entries[0];
  return stripWordMarkup(`${first.posTag ? `${first.posTag} ` : ''}${first.meaningText}`);
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function extractExampleSentencePuzzle(
  rawExampleEn?: string | null
): { tokens: string[]; punctuation: string; cleanSentence: string } | null {
  if (!rawExampleEn) return null;
  let cleaned = stripWordMarkup(rawExampleEn)
    .replace(/◇.*$/, '')
    .replace(/\(≒[^)]*\)/g, '')
    .replace(/\(=[^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/〈[^〉]*〉/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;

  const punctMatch = cleaned.match(/([.?!]+)$/);
  const punctuation = punctMatch ? punctMatch[1] : '';
  const body = punctuation ? cleaned.slice(0, -punctuation.length).trim() : cleaned;

  const tokens = body
    .split(/\s+/)
    .map(t => t.trim())
    .filter(Boolean);

  if (tokens.length < 3) return null;
  return { tokens, punctuation, cleanSentence: cleaned };
}

function buildQuestionList(
  pool: WordItem[],
  allWords: WordItem[],
  mode: QuizMode,
  count: number
): QuizQuestion[] {
  const shuffledPool = shuffleArray(pool);

  let candidates = shuffledPool;
  if (mode === 'example_fill') {
    const withEx = shuffledPool.filter(w => {
      const entries = parseWordEntries(w);
      return entries.some(e => e.exampleEn && e.exampleEn.trim().length > 4);
    });
    if (withEx.length >= 4) {
      candidates = withEx;
    }
  } else if (mode === 'sentence_order') {
    const withLongEx = shuffledPool.filter(w => {
      const entries = parseWordEntries(w);
      return entries.some(e => {
        const parsed = extractExampleSentencePuzzle(e.exampleEn);
        return parsed && parsed.tokens.length >= 4;
      });
    });
    if (withLongEx.length >= 1) {
      candidates = withLongEx;
    } else {
      const withAnyEx = shuffledPool.filter(w =>
        parseWordEntries(w).some(e => extractExampleSentencePuzzle(e.exampleEn) !== null)
      );
      if (withAnyEx.length >= 1) {
        candidates = withAnyEx;
      } else {
        const fallbackAll = shuffleArray(allWords).filter(w =>
          parseWordEntries(w).some(e => {
            const parsed = extractExampleSentencePuzzle(e.exampleEn);
            return parsed && parsed.tokens.length >= 4;
          })
        );
        if (fallbackAll.length >= 1) {
          candidates = fallbackAll;
        }
      }
    }
  } else if (mode === 'scramble') {
    const singleWords = shuffledPool.filter(w => {
      const clean = stripWordMarkup(w.word).trim();
      return clean.length >= 3 && clean.length <= 16 && /^[a-zA-Z\s-]+$/.test(clean);
    });
    if (singleWords.length >= 3) {
      candidates = singleWords;
    }
  }

  const limit =
    mode === 'survival' ? Math.min(candidates.length, 60) : Math.min(candidates.length, count);
  const selected = candidates.slice(0, limit);

  const isChoiceMode = CHOICE_BASED_MODES.includes(mode);
  const noneIndices = new Set<number>();
  if (isChoiceMode && selected.length > 0) {
    const targetNoneCount =
      selected.length >= 3
        ? Math.max(1, Math.round(selected.length * 0.28))
        : selected.length === 2
        ? 1
        : Math.random() < 0.3
        ? 1
        : 0;
    const shuffledIndices = shuffleArray(selected.map((_, idx) => idx));
    for (let i = 0; i < Math.min(targetNoneCount, shuffledIndices.length); i++) {
      noneIndices.add(shuffledIndices[i]);
    }
  }

  const getOptionDisplayKey = (item: WordItem) =>
    mode === 'en_to_jp' || mode === 'listening' || mode === 'survival'
      ? pickPrimaryMeaningDisplay(item)
      : stripWordMarkup(item.word).toLowerCase();

  return selected.map((target, qIdx) => {
    const isNoneCorrect = isChoiceMode && noneIndices.has(qIdx);
    const neededDistractors = isNoneCorrect ? 4 : 3;
    const distractors: WordItem[] = [];
    const usedIds = new Set<number>([target.id]);
    const usedLabels = new Set<string>([getOptionDisplayKey(target)]);
    const distractorSource = allWords.length >= 10 ? allWords : pool;

    let guard = 0;
    while (distractors.length < neededDistractors && guard < 400) {
      guard++;
      const candidate = distractorSource[Math.floor(Math.random() * distractorSource.length)];
      if (!candidate || usedIds.has(candidate.id)) continue;
      const labelKey = getOptionDisplayKey(candidate);
      if (usedLabels.has(labelKey)) continue;
      usedIds.add(candidate.id);
      usedLabels.add(labelKey);
      distractors.push(candidate);
    }

    // Fallback pass if strict label uniqueness left fewer than neededDistractors
    guard = 0;
    while (distractors.length < neededDistractors && guard < 200) {
      guard++;
      const candidate = distractorSource[Math.floor(Math.random() * distractorSource.length)];
      if (candidate && !usedIds.has(candidate.id)) {
        usedIds.add(candidate.id);
        distractors.push(candidate);
      }
    }

    const options = isNoneCorrect
      ? shuffleArray(distractors)
      : shuffleArray([target, ...distractors]);

    const entries = parseWordEntries(target);
    let entryWithEx = entries.find(e => e.exampleEn) || entries[0];
    let orderedWords: string[] | undefined;
    let sentencePunctuation: string | undefined;

    if (mode === 'sentence_order') {
      const orderableEntries = entries
        .map(entry => ({ entry, puzzle: extractExampleSentencePuzzle(entry.exampleEn) }))
        .filter((x): x is { entry: (typeof entries)[number]; puzzle: NonNullable<ReturnType<typeof extractExampleSentencePuzzle>> } => x.puzzle !== null);

      const bestOrderable =
        orderableEntries.find(x => x.puzzle.tokens.length >= 4) || orderableEntries[0];

      if (bestOrderable) {
        entryWithEx = bestOrderable.entry;
        orderedWords = bestOrderable.puzzle.tokens;
        sentencePunctuation = bestOrderable.puzzle.punctuation;
      }
    }

    const blankedSentence = entryWithEx?.exampleEn
      ? buildBlankedExample(entryWithEx.exampleEn, target.word)
      : undefined;
    const exampleSentenceEn = entryWithEx?.exampleEn
      ? stripWordMarkup(entryWithEx.exampleEn)
      : undefined;
    const jpHint = entryWithEx?.exampleJp ? stripWordMarkup(entryWithEx.exampleJp) : undefined;

    return {
      target,
      options,
      isNoneCorrect,
      blankedSentence,
      exampleSentenceEn,
      jpHint,
      primaryMeaning: pickPrimaryMeaningDisplay(target),
      orderedWords,
      sentencePunctuation,
    };
  });
}

function buildMatchRounds(pool: WordItem[], targetCount: number): MatchPairRound[] {
  const usable = shuffleArray(pool).slice(0, Math.min(pool.length, Math.max(6, targetCount)));
  const rounds: MatchPairRound[] = [];
  for (let i = 0; i < usable.length; i += 6) {
    const chunk = usable.slice(i, i + 6);
    if (chunk.length >= 2) {
      rounds.push({
        items: chunk,
        leftWords: shuffleArray(chunk),
        rightMeanings: shuffleArray(chunk),
      });
    }
  }
  return rounds;
}

interface ScrambleTile {
  uid: number;
  char: string;
}

interface SentenceWordTile {
  uid: number;
  word: string;
}

export const QuizScreen: React.FC<QuizScreenProps> = ({
  words,
  settings,
  theme,
  onToggleTheme,
  onBackToHome,
  onOpenDashboard,
  onQuizComplete,
  onMasteryChanged,
  initialRangeStart,
  initialRangeEnd,
  initialOnlyUnmemorized,
}) => {
  const [stage, setStage] = useState<'setup' | 'playing' | 'result'>('setup');
  const [mode, setMode] = useState<QuizMode>('flashcard');
  const [rangePreset, setRangePreset] = useState<
    'current' | 'custom' | 'part1' | 'part2' | 'part3' | 'part4' | 'plusAlpha' | 'all' | 'bookmarked'
  >('current');
  const [customStartInput, setCustomStartInput] = useState<string>(
    String(initialRangeStart ?? settings.rangeStart)
  );
  const [customEndInput, setCustomEndInput] = useState<string>(
    String(initialRangeEnd ?? settings.rangeEnd)
  );
  const [onlyUnmemorized, setOnlyUnmemorized] = useState<boolean>(
    initialOnlyUnmemorized ?? settings.onlyUnmemorized ?? false
  );
  const [questionCount, setQuestionCount] = useState<number>(10);

  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks());
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords());
  const [bestScore, setBestScore] = useState<number>(() => getUserProfile().quizBestScore || 0);

  // Common active gameplay states
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [correctCount, setCorrectCount] = useState(0);
  const [missedWords, setMissedWords] = useState<WordItem[]>([]);

  // 5-choice ('NONE' or option id string) / Spelling states
  const [selectedChoiceKey, setSelectedChoiceKey] = useState<string | null>(null);
  const [spellingInput, setSpellingInput] = useState('');
  const [spellingSubmitted, setSpellingSubmitted] = useState<boolean>(false);
  const [isCorrectAnswer, setIsCorrectAnswer] = useState<boolean | null>(null);

  // 3D Flashcard state
  const [isCardFlipped, setIsCardFlipped] = useState(false);

  // Word Scramble states
  const [scrambleBank, setScrambleBank] = useState<ScrambleTile[]>([]);
  const [scrambleChosen, setScrambleChosen] = useState<ScrambleTile[]>([]);
  const [scrambleSubmitted, setScrambleSubmitted] = useState(false);

  // Example Sentence Word-Ordering states
  const [sentenceBank, setSentenceBank] = useState<SentenceWordTile[]>([]);
  const [sentenceChosen, setSentenceChosen] = useState<SentenceWordTile[]>([]);
  const [sentenceSubmitted, setSentenceSubmitted] = useState(false);

  // Speed Pair Match states
  const [matchRounds, setMatchRounds] = useState<MatchPairRound[]>([]);
  const [matchRoundIdx, setMatchRoundIdx] = useState(0);
  const [selectedLeftId, setSelectedLeftId] = useState<number | null>(null);
  const [selectedRightId, setSelectedRightId] = useState<number | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<number>>(new Set());
  const [wrongFlashPair, setWrongFlashPair] = useState<{ left: number; right: number } | null>(null);
  const [matchTotalPairs, setMatchTotalPairs] = useState(0);

  const quizStartTimeRef = useRef<number>(Date.now());
  const spellingInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveStart = initialRangeStart ?? settings.rangeStart;
  const effectiveEnd = initialRangeEnd ?? settings.rangeEnd;

  const parsedCustomRange = useMemo(() => {
    const maxId = Math.max(words.length, 1);
    const rawS = Number(customStartInput);
    const rawE = Number(customEndInput);
    const clampedS = Number.isFinite(rawS) && rawS >= 1 ? Math.min(Math.floor(rawS), maxId) : 1;
    const clampedE = Number.isFinite(rawE) && rawE >= 1 ? Math.min(Math.floor(rawE), maxId) : maxId;
    return {
      start: Math.min(clampedS, clampedE),
      end: Math.max(clampedS, clampedE),
    };
  }, [customStartInput, customEndInput, words.length]);

  const applyPresetRange = (
    presetId: 'current' | 'custom' | 'part1' | 'part2' | 'part3' | 'part4' | 'plusAlpha' | 'all' | 'bookmarked'
  ) => {
    setRangePreset(presetId);
    if (presetId === 'current') {
      setCustomStartInput(String(effectiveStart));
      setCustomEndInput(String(effectiveEnd));
    } else if (presetId === 'all') {
      setCustomStartInput('1');
      setCustomEndInput(String(words.length));
    } else {
      const part = LEAP_PARTS.find(p => p.id === presetId);
      if (part) {
        setCustomStartInput(String(part.start));
        setCustomEndInput(String(Math.min(part.end, words.length)));
      }
    }
  };

  const applyCustomBounds = (nextStart: number, nextEnd: number) => {
    const maxId = Math.max(words.length, 1);
    const s = Math.max(1, Math.min(nextStart, maxId));
    const e = Math.max(s, Math.min(nextEnd, maxId));
    setRangePreset('custom');
    setCustomStartInput(String(s));
    setCustomEndInput(String(e));
  };

  const shiftCustomRange = (delta: number) => {
    const maxId = Math.max(words.length, 1);
    const span = Math.max(0, parsedCustomRange.end - parsedCustomRange.start);
    let nextStart = parsedCustomRange.start + delta;
    if (nextStart < 1) nextStart = 1;
    if (nextStart + span > maxId) nextStart = Math.max(1, maxId - span);
    const nextEnd = Math.min(maxId, nextStart + span);
    applyCustomBounds(nextStart, nextEnd);
  };

  const baseRangePool = useMemo(() => {
    switch (rangePreset) {
      case 'current':
        return words.filter(w => w.id >= effectiveStart && w.id <= effectiveEnd);
      case 'custom':
        return words.filter(w => w.id >= parsedCustomRange.start && w.id <= parsedCustomRange.end);
      case 'part1':
        return words.filter(w => w.id >= 1 && w.id <= 400);
      case 'part2':
        return words.filter(w => w.id >= 401 && w.id <= 1000);
      case 'part3':
        return words.filter(w => w.id >= 1001 && w.id <= 1400);
      case 'part4':
        return words.filter(w => w.id >= 1401 && w.id <= 2000);
      case 'plusAlpha':
        return words.filter(w => w.id >= 2001 && w.id <= 2300);
      case 'bookmarked':
        return words.filter(w => bookmarks.has(w.id));
      case 'all':
      default:
        return words;
    }
  }, [words, rangePreset, effectiveStart, effectiveEnd, parsedCustomRange, bookmarks]);

  const unmemorizedCountInPool = useMemo(
    () => baseRangePool.filter(w => !mastered.has(w.id)).length,
    [baseRangePool, mastered]
  );

  const activePool = useMemo(() => {
    if (onlyUnmemorized) {
      return baseRangePool.filter(w => !mastered.has(w.id));
    }
    return baseRangePool;
  }, [baseRangePool, onlyUnmemorized, mastered]);

  const setupScrambleForWord = useCallback((wordText: string) => {
    const lettersOnly = stripWordMarkup(wordText)
      .replace(/[\s-]/g, '')
      .split('');
    const tiles: ScrambleTile[] = lettersOnly.map((ch, idx) => ({
      uid: idx,
      char: ch.toLowerCase(),
    }));
    setScrambleBank(shuffleArray(tiles));
    setScrambleChosen([]);
    setScrambleSubmitted(false);
    setIsCorrectAnswer(null);
  }, []);

  const setupSentenceOrderForQuestion = useCallback((orderedTokens?: string[]) => {
    const tokens = orderedTokens && orderedTokens.length > 0 ? orderedTokens : [];
    const tiles: SentenceWordTile[] = tokens.map((word, idx) => ({
      uid: idx,
      word,
    }));
    let shuffled = shuffleArray(tiles);
    if (tiles.length > 1) {
      const targetStr = tokens.join(' ');
      for (let attempt = 0; attempt < 8; attempt++) {
        if (shuffled.map(t => t.word).join(' ') !== targetStr) break;
        shuffled = shuffleArray(tiles);
      }
    }
    setSentenceBank(shuffled);
    setSentenceChosen([]);
    setSentenceSubmitted(false);
    setIsCorrectAnswer(null);
  }, []);

  const startQuiz = (customPool?: WordItem[]) => {
    const pool = customPool && customPool.length > 0 ? customPool : activePool;
    if (pool.length === 0) return;

    setCurrentIdx(0);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setLives(3);
    setCorrectCount(0);
    setMissedWords([]);
    setSelectedChoiceKey(null);
    setSpellingInput('');
    setSpellingSubmitted(false);
    setSentenceChosen([]);
    setSentenceBank([]);
    setSentenceSubmitted(false);
    setIsCorrectAnswer(null);
    setIsCardFlipped(false);
    quizStartTimeRef.current = Date.now();

    if (mode === 'match') {
      const rounds = buildMatchRounds(pool, questionCount);
      setMatchRounds(rounds);
      setMatchRoundIdx(0);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setMatchedIds(new Set());
      setWrongFlashPair(null);
      setMatchTotalPairs(rounds.reduce((acc, r) => acc + r.items.length, 0));
      setStage('playing');
      return;
    }

    const list = buildQuestionList(pool, words, mode, questionCount);
    setQuestions(list);
    setStage('playing');

    if (list[0]) {
      if (mode === 'scramble') {
        setupScrambleForWord(list[0].target.word);
      } else if (mode === 'sentence_order') {
        setupSentenceOrderForQuestion(list[0].orderedWords);
      } else if (mode === 'en_to_jp' || mode === 'survival' || mode === 'listening' || mode === 'flashcard') {
        speakWord(list[0].target.word);
      }
    }
  };

  const currentQuestion = questions[currentIdx];

  useEffect(() => {
    if (stage === 'playing' && mode === 'spelling' && !spellingSubmitted) {
      spellingInputRef.current?.focus();
    }
  }, [stage, mode, currentIdx, spellingSubmitted]);

  const finishQuiz = useCallback(
    (finalScore: number, practicedCount: number) => {
      const elapsedSeconds = Math.max(5, Math.round((Date.now() - quizStartTimeRef.current) / 1000));
      const updated = recordQuizResult({
        score: finalScore,
        wordsPracticed: practicedCount,
        durationSeconds: elapsedSeconds,
      });
      setBestScore(updated.quizBestScore || 0);
      onQuizComplete();
      autoSyncLeaderboardToSheet();
      setStage('result');

      playQuizSound('fanfare', settings.soundVolume);
      try {
        confetti({
          particleCount: 85,
          spread: 72,
          origin: { y: 0.6 },
        });
      } catch {}
    },
    [onQuizComplete, settings.soundVolume]
  );

  // Handlers for 5-choice modes ('NONE' or option.id)
  const handleAnswerMultipleChoice = (choiceKey: string) => {
    if (!currentQuestion || selectedChoiceKey !== null) return;
    setSelectedChoiceKey(choiceKey);

    const isRight = currentQuestion.isNoneCorrect
      ? choiceKey === 'NONE'
      : choiceKey === String(currentQuestion.target.id);
    setIsCorrectAnswer(isRight);

    if (isRight) {
      const nextCombo = combo + 1;
      const earned = 100 + nextCombo * 20;
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
    } else {
      setCombo(0);
      setMissedWords(prev => [...prev, currentQuestion.target]);
      if (mode === 'survival') {
        setLives(prev => Math.max(0, prev - 1));
      }
      playQuizSound('wrong', settings.soundVolume);
    }
  };

  // Spelling submit
  const handleSpellingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentQuestion || spellingSubmitted) return;
    setSpellingSubmitted(true);

    const expected = stripWordMarkup(currentQuestion.target.word).toLowerCase().trim();
    const actual = spellingInput.toLowerCase().trim();
    const isRight = actual === expected;
    setIsCorrectAnswer(isRight);

    if (isRight) {
      const nextCombo = combo + 1;
      const earned = 150 + nextCombo * 25;
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
      speakWord(currentQuestion.target.word);
    } else {
      setCombo(0);
      setMissedWords(prev => [...prev, currentQuestion.target]);
      playQuizSound('wrong', settings.soundVolume);
    }
  };

  // Scramble tile actions
  const handlePickScrambleTile = (tile: ScrambleTile) => {
    if (scrambleSubmitted) return;
    setScrambleBank(prev => prev.filter(t => t.uid !== tile.uid));
    setScrambleChosen(prev => [...prev, tile]);
  };

  const handleUnpickScrambleTile = (tile: ScrambleTile) => {
    if (scrambleSubmitted) return;
    setScrambleChosen(prev => prev.filter(t => t.uid !== tile.uid));
    setScrambleBank(prev => [...prev, tile]);
  };

  const handleCheckScramble = () => {
    if (!currentQuestion || scrambleSubmitted) return;
    setScrambleSubmitted(true);

    const expected = stripWordMarkup(currentQuestion.target.word)
      .replace(/[\s-]/g, '')
      .toLowerCase();
    const actual = scrambleChosen.map(t => t.char).join('').toLowerCase();
    const isRight = actual === expected;
    setIsCorrectAnswer(isRight);

    if (isRight) {
      const nextCombo = combo + 1;
      const earned = 140 + nextCombo * 20;
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
      speakWord(currentQuestion.target.word);
    } else {
      setCombo(0);
      setMissedWords(prev => [...prev, currentQuestion.target]);
      playQuizSound('wrong', settings.soundVolume);
    }
  };

  // Example Sentence Word-Ordering actions
  const handlePickSentenceTile = (tile: SentenceWordTile) => {
    if (sentenceSubmitted) return;
    setSentenceBank(prev => prev.filter(t => t.uid !== tile.uid));
    setSentenceChosen(prev => [...prev, tile]);
  };

  const handleUnpickSentenceTile = (tile: SentenceWordTile) => {
    if (sentenceSubmitted) return;
    setSentenceChosen(prev => prev.filter(t => t.uid !== tile.uid));
    setSentenceBank(prev => [...prev, tile]);
  };

  const handleUndoSentenceTile = () => {
    if (sentenceSubmitted || sentenceChosen.length === 0) return;
    const last = sentenceChosen[sentenceChosen.length - 1];
    setSentenceChosen(prev => prev.slice(0, -1));
    setSentenceBank(prev => [...prev, last]);
  };

  const handleCheckSentenceOrder = () => {
    if (!currentQuestion || sentenceSubmitted) return;
    setSentenceSubmitted(true);

    const expectedWords = currentQuestion.orderedWords || [];
    const expected = expectedWords.join(' ');
    const actual = sentenceChosen.map(t => t.word).join(' ');
    const isRight = actual === expected && expectedWords.length > 0;
    setIsCorrectAnswer(isRight);

    const fullSentence = `${expected}${currentQuestion.sentencePunctuation || ''}`;

    if (isRight) {
      const nextCombo = combo + 1;
      const earned = 160 + nextCombo * 25;
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
      if (fullSentence) speakWord(fullSentence);
    } else {
      setCombo(0);
      setMissedWords(prev => [...prev, currentQuestion.target]);
      playQuizSound('wrong', settings.soundVolume);
      if (fullSentence) speakWord(fullSentence);
    }
  };

  // Flashcard verdict
  const handleFlashcardVerdict = useCallback(
    (memorizedVerdict: boolean) => {
      if (!currentQuestion) return;
      setWordMastered(currentQuestion.target.id, memorizedVerdict);
      setMastered(new Set(getMasteredWords()));
      onMasteryChanged();

      if (memorizedVerdict) {
        const nextCombo = combo + 1;
        const nextScore = score + 80 + nextCombo * 15;
        setCombo(nextCombo);
        setMaxCombo(prev => Math.max(prev, nextCombo));
        setScore(nextScore);
        setCorrectCount(prev => prev + 1);
        awardLearningXp(8);
        playQuizSound('correct', settings.soundVolume);

        if (currentIdx + 1 >= questions.length) {
          finishQuiz(nextScore, questions.length);
          return;
        }
      } else {
        setCombo(0);
        setMissedWords(prev => [...prev, currentQuestion.target]);
        if (currentIdx + 1 >= questions.length) {
          finishQuiz(score, questions.length);
          return;
        }
      }

      const nextIdx = currentIdx + 1;
      setCurrentIdx(nextIdx);
      setIsCardFlipped(false);
      if (questions[nextIdx]) {
        speakWord(questions[nextIdx].target.word);
      }
    },
    [currentQuestion, combo, score, currentIdx, questions, settings.soundVolume, onMasteryChanged, finishQuiz]
  );

  // Pair Match evaluation
  const currentMatchRound = matchRounds[matchRoundIdx];
  const tryMatchPair = (leftId: number, rightId: number) => {
    if (!currentMatchRound) return;
    if (leftId === rightId) {
      const nextMatched = new Set(matchedIds);
      nextMatched.add(leftId);
      setMatchedIds(nextMatched);
      setSelectedLeftId(null);
      setSelectedRightId(null);

      const nextCombo = combo + 1;
      const nextScore = score + 120 + nextCombo * 20;
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(nextScore);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);

      const matchedWord = currentMatchRound.items.find(w => w.id === leftId);
      if (matchedWord) speakWord(matchedWord.word);

      // Check round completion
      if (nextMatched.size >= currentMatchRound.items.length) {
        setTimeout(() => {
          if (matchRoundIdx + 1 < matchRounds.length) {
            setMatchRoundIdx(r => r + 1);
            setMatchedIds(new Set());
            setSelectedLeftId(null);
            setSelectedRightId(null);
          } else {
            finishQuiz(nextScore, matchTotalPairs);
          }
        }, 450);
      }
    } else {
      setCombo(0);
      setWrongFlashPair({ left: leftId, right: rightId });
      playQuizSound('wrong', settings.soundVolume);
      const wrongWord = currentMatchRound.items.find(w => w.id === leftId);
      if (wrongWord) {
        setMissedWords(prev => (prev.some(m => m.id === wrongWord.id) ? prev : [...prev, wrongWord]));
      }
      setTimeout(() => {
        setWrongFlashPair(null);
        setSelectedLeftId(null);
        setSelectedRightId(null);
      }, 420);
    }
  };

  const handleSelectLeftTile = (id: number) => {
    if (matchedIds.has(id) || wrongFlashPair) return;
    if (selectedRightId !== null) {
      tryMatchPair(id, selectedRightId);
    } else {
      setSelectedLeftId(prev => (prev === id ? null : id));
    }
  };

  const handleSelectRightTile = (id: number) => {
    if (matchedIds.has(id) || wrongFlashPair) return;
    if (selectedLeftId !== null) {
      tryMatchPair(selectedLeftId, id);
    } else {
      setSelectedRightId(prev => (prev === id ? null : id));
    }
  };

  const handleNextQuestion = useCallback(() => {
    if (mode === 'survival' && lives <= 0) {
      finishQuiz(score, currentIdx + 1);
      return;
    }

    if (currentIdx + 1 >= questions.length) {
      finishQuiz(score, questions.length);
      return;
    }

    const nextIdx = currentIdx + 1;
    setCurrentIdx(nextIdx);
    setSelectedChoiceKey(null);
    setSpellingInput('');
    setSpellingSubmitted(false);
    setSentenceChosen([]);
    setSentenceBank([]);
    setSentenceSubmitted(false);
    setIsCorrectAnswer(null);

    const nextQ = questions[nextIdx];
    if (nextQ) {
      if (mode === 'scramble') {
        setupScrambleForWord(nextQ.target.word);
      } else if (mode === 'sentence_order') {
        setupSentenceOrderForQuestion(nextQ.orderedWords);
      } else if (mode === 'en_to_jp' || mode === 'survival' || mode === 'listening') {
        speakWord(nextQ.target.word);
      }
    }
  }, [
    mode,
    lives,
    finishQuiz,
    score,
    currentIdx,
    questions,
    setupScrambleForWord,
    setupSentenceOrderForQuestion,
  ]);

  // Flashcard keyboard shortcuts
  useEffect(() => {
    if (stage !== 'playing' || mode !== 'flashcard') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setIsCardFlipped(f => !f);
      } else if (e.code === 'ArrowLeft' || e.code === 'Digit1') {
        e.preventDefault();
        handleFlashcardVerdict(false);
      } else if (e.code === 'ArrowRight' || e.code === 'Digit2') {
        e.preventDefault();
        handleFlashcardVerdict(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, mode, handleFlashcardVerdict]);

  const handleToggleBookmark = (id: number) => {
    toggleWordBookmark(id);
    setBookmarks(new Set(getWordBookmarks()));
  };

  const handleToggleMastered = (id: number) => {
    toggleWordMastered(id);
    setMastered(new Set(getMasteredWords()));
    onMasteryChanged();
  };

  const hasAnsweredCurrent =
    selectedChoiceKey !== null ||
    spellingSubmitted ||
    scrambleSubmitted ||
    sentenceSubmitted;

  const gameModes = [
    {
      id: 'flashcard' as QuizMode,
      title: '3D フラッシュカード',
      desc: 'カードをめくって瞬時に記憶チェック。ワンタップで暗記済み登録も完了。',
      icon: Layers,
      badge: '記憶定着',
    },
    {
      id: 'match' as QuizMode,
      title: 'スピード・ペアマッチ',
      desc: '英単語と日本語のタイルを素早くペアリングする爽快パズルゲーム。',
      icon: Grid2X2,
      badge: 'パズル',
    },
    {
      id: 'scramble' as QuizMode,
      title: '単語スクランブル',
      desc: 'バラバラになったアルファベットを並べ替えて英単語を組み立てます。',
      icon: Shuffle,
      badge: 'スペル力',
    },
    {
      id: 'sentence_order' as QuizMode,
      title: '例文ワード並び替え',
      desc: '例文を単語ごとに分解し、正しい語順にすべての単語を並べ替えます。',
      icon: ListOrdered,
      badge: '語順パズル',
    },
    {
      id: 'listening' as QuizMode,
      title: 'リスニング（5択）',
      desc: '英語音声を聴いて意味を当てる耳トレ。「この中にはない」問題も出題。',
      icon: Headphones,
      badge: 'リスニング',
    },
    {
      id: 'en_to_jp' as QuizMode,
      title: '英単語 → 意味（5択）',
      desc: '正しい日本語の意味を選択。選択肢に答えがない問題も見抜こう。',
      icon: Target,
      badge: '定番',
    },
    {
      id: 'jp_to_en' as QuizMode,
      title: '意味 → 英単語（5択）',
      desc: '意味から対応する英単語を逆引き。「この中にはない」も含む5択勝負。',
      icon: BookOpen,
      badge: '逆引き',
    },
    {
      id: 'example_fill' as QuizMode,
      title: '例文穴埋め（5択）',
      desc: '文脈から空欄に入る英単語を推測。「この中にはない」判定にも対応。',
      icon: Sparkles,
      badge: '文脈力',
    },
    {
      id: 'spelling' as QuizMode,
      title: 'スペル入力チャレンジ',
      desc: '意味と例文ヒントを見て正確な英単語をタイプする本格派。',
      icon: Keyboard,
      badge: '高得点 1.5x',
    },
    {
      id: 'survival' as QuizMode,
      title: '3ライフ・サバイバル',
      desc: 'ライフ3つで挑む5択エンドレス。答えが選択肢にない問題も登場。',
      icon: Flame,
      badge: '白熱',
    },
  ];

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col transition-colors duration-200 relative z-10">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF]/92 dark:bg-[#120D1D]/92 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={stage === 'playing' ? () => setStage('setup') : onBackToHome}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#23193A] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer shrink-0"
              title="戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest ロゴ"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shadow-sm border border-purple-300/70 shrink-0"
              />
              <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-[#241738] dark:text-white truncate">
                Leapest Quest Arena
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono font-bold text-purple-700 dark:text-purple-300">
              <Award className="w-4 h-4 text-purple-500" />
              <span>ベストスコア: {bestScore.toLocaleString()} pt</span>
            </div>
            {onOpenDashboard && (
              <button
                onClick={onOpenDashboard}
                className="p-2 sm:px-3 sm:py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#23193A] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 transition cursor-pointer"
                title="統計グラフ"
              >
                <BarChart3 className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-purple-600 dark:text-purple-300" />
                <span className="hidden sm:inline">統計グラフ</span>
              </button>
            )}
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#23193A] text-purple-600 dark:text-purple-300 transition cursor-pointer"
              title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替'}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* STAGE 1: SETUP */}
      {stage === 'setup' && (
        <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-7 space-y-5 sm:space-y-7">
          <div className="text-center space-y-1.5 sm:space-y-2 max-w-2xl mx-auto animate-card-enter">
            <p className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-[0.18em] sm:tracking-[0.22em] text-purple-600 dark:text-purple-400">
              10 ENGAGING RPG QUESTS
            </p>
            <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-[#241738] dark:text-white">
              遊びながら完全定着する英語クエスト
            </h2>
            <p className="hidden sm:block text-sm text-[#5D4B7A] dark:text-purple-200/75">
              3Dフラッシュカード、例文ワード並び替え、「この中にはない」入り5択など10種類の試練で楽しくマスターしましょう。
            </p>
          </div>

          <RpgSigilDivider label="SELECT QUEST MODE" />

          {/* Modes Grid (2 cols on mobile, 3 cols on desktop) */}
          <section className="space-y-2.5 sm:space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
              1. クエストモードを選択
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
              {gameModes.map((m, idx) => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setMode(m.id)}
                    style={{ animationDelay: `${idx * 25}ms` }}
                    className={`animate-card-enter relative overflow-hidden p-3 sm:p-5 rounded-2xl sm:rounded-3xl text-left transition-all border cursor-pointer flex flex-col justify-between gap-2 sm:gap-3 ${
                      active
                        ? 'bg-gradient-to-br from-purple-500 via-violet-500 to-indigo-600 text-white border-purple-400 shadow-lg shadow-purple-500/25 -translate-y-0.5'
                        : 'bg-white/95 dark:bg-[#1B142B]/95 border-purple-200/90 dark:border-purple-800/50 hover:border-purple-400 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div
                        className={`p-2 sm:p-2.5 rounded-xl ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-purple-100/80 dark:bg-[#2D1F4B] text-purple-600 dark:text-purple-300'
                        }`}
                      >
                        <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <span
                        className={`text-[10px] sm:text-[11px] font-bold truncate ${
                          active
                            ? 'text-purple-100'
                            : 'text-purple-700 dark:text-purple-300'
                        }`}
                      >
                        {m.badge}
                      </span>
                    </div>
                    <div>
                      <div className="font-bold text-xs sm:text-base leading-snug">{m.title}</div>
                      <p
                        className={`hidden sm:block text-xs mt-1 leading-relaxed ${
                          active ? 'text-purple-50' : 'text-[#5D4B7A] dark:text-purple-200/75'
                        }`}
                      >
                        {m.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Range & Question Count */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
            <section className="lg:col-span-2 bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/50 rounded-3xl p-4 sm:p-6 space-y-3.5 sm:space-y-4 shadow-sm">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-bold text-[#241738] dark:text-white">
                  2. 出題範囲（ステージ）を選択
                </h3>
                <span className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300">
                  対象: {activePool.length}語 (未暗記 {unmemorizedCountInPool}語)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'current', label: `現在 (${effectiveStart}-${effectiveEnd})` },
                  ...LEAP_PARTS.map(p => ({ id: p.id, label: `${p.shortName} (${p.start}-${p.end})` })),
                  { id: 'all', label: `全単語 (${words.length})` },
                  { id: 'bookmarked', label: `要復習 (${bookmarks.size})` },
                ].map(opt => {
                  const active = rangePreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => applyPresetRange(opt.id as typeof rangePreset)}
                      className={`px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold transition border cursor-pointer truncate ${
                        active
                          ? 'bg-[#2D1F4B] dark:bg-purple-400 text-purple-100 dark:text-[#170F29] border-[#2D1F4B] dark:border-purple-300 shadow-sm'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Fine-grained custom No. range selector */}
              <div
                className={`rounded-2xl border p-3 sm:p-3.5 space-y-2.5 transition ${
                  rangePreset === 'custom'
                    ? 'bg-purple-50/90 dark:bg-purple-950/45 border-purple-400 dark:border-purple-600'
                    : 'bg-purple-50/40 dark:bg-[#23193A]/85 border-purple-200/80 dark:border-purple-800/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#241738] dark:text-white">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    <span>単語番号で細かく指定</span>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-purple-700 dark:text-purple-300">
                    {rangePreset === 'custom'
                      ? `指定中: No.${parsedCustomRange.start}〜${parsedCustomRange.end} (${parsedCustomRange.end - parsedCustomRange.start + 1}語)`
                      : `1〜${words.length} の範囲で自由指定`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 flex-1 min-w-[108px]">
                    <span className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200/80 shrink-0">開始 No.</span>
                    <input
                      type="number"
                      min={1}
                      max={words.length}
                      inputMode="numeric"
                      value={customStartInput}
                      onChange={e => {
                        setRangePreset('custom');
                        setCustomStartInput(e.target.value);
                      }}
                      onBlur={() => {
                        if (!customStartInput.trim()) setCustomStartInput(String(parsedCustomRange.start));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-700 text-xs sm:text-sm font-mono font-bold text-[#241738] dark:text-white outline-none focus:border-purple-500"
                    />
                  </label>

                  <span className="text-xs font-bold text-purple-500">〜</span>

                  <label className="flex items-center gap-1.5 flex-1 min-w-[108px]">
                    <span className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200/80 shrink-0">終了 No.</span>
                    <input
                      type="number"
                      min={1}
                      max={words.length}
                      inputMode="numeric"
                      value={customEndInput}
                      onChange={e => {
                        setRangePreset('custom');
                        setCustomEndInput(e.target.value);
                      }}
                      onBlur={() => {
                        if (!customEndInput.trim()) setCustomEndInput(String(parsedCustomRange.end));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-700 text-xs sm:text-sm font-mono font-bold text-[#241738] dark:text-white outline-none focus:border-purple-500"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: '−50移動', action: () => shiftCustomRange(-50) },
                    { label: '+50移動', action: () => shiftCustomRange(50) },
                    { label: '−100移動', action: () => shiftCustomRange(-100) },
                    { label: '+100移動', action: () => shiftCustomRange(100) },
                    { label: '幅50語', action: () => applyCustomBounds(parsedCustomRange.start, parsedCustomRange.start + 49) },
                    { label: '幅100語', action: () => applyCustomBounds(parsedCustomRange.start, parsedCustomRange.start + 99) },
                  ].map(btn => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={btn.action}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/60 hover:border-purple-400 text-[11px] font-mono font-bold text-[#4B386B] dark:text-purple-200 transition cursor-pointer"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Unmemorized-only filter inside Game Arena */}
              <button
                type="button"
                onClick={() => setOnlyUnmemorized(prev => !prev)}
                className={`w-full p-3.5 rounded-2xl border-2 text-left flex items-center justify-between transition cursor-pointer ${
                  onlyUnmemorized
                    ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-[#241738] dark:text-white'
                    : 'bg-purple-50/40 dark:bg-[#23193A] border-purple-200/80 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Filter className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <div>
                    <div className="text-xs font-bold">未暗記の単語だけ出題する</div>
                    <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/70">
                      この範囲の未暗記: {unmemorizedCountInPool}語
                    </div>
                  </div>
                </div>
                <div
                  className={`w-10 h-5 rounded-full p-0.5 transition-colors ${
                    onlyUnmemorized ? 'bg-purple-500' : 'bg-purple-200 dark:bg-purple-900/70'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      onlyUnmemorized ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </button>
            </section>

            <section className="bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/50 rounded-3xl p-6 space-y-4 shadow-sm flex flex-col justify-between">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#241738] dark:text-white">
                  3. 問題数 / カード枚数
                </h3>
                {mode === 'survival' ? (
                  <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-300 dark:border-purple-800 text-xs text-purple-800 dark:text-purple-200 font-medium">
                    サバイバルモードは最大60問・ライフ3つが尽きるまで続きます！
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {[10, 20, 30, 50].map(cnt => (
                      <button
                        key={cnt}
                        onClick={() => setQuestionCount(cnt)}
                        className={`py-2.5 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${
                          questionCount === cnt
                            ? 'bg-[#2D1F4B] dark:bg-purple-400 text-purple-100 dark:text-[#170F29] border-[#2D1F4B] dark:border-purple-300'
                            : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={() => startQuiz()}
                disabled={activePool.length === 0}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-purple-500 via-violet-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 disabled:opacity-40 text-white font-extrabold text-base shadow-lg shadow-purple-500/25 flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer"
              >
                <Zap className="w-5 h-5" />
                <span>クエストをスタート</span>
              </button>
            </section>
          </div>
        </main>
      )}

      {/* STAGE 2A: 3D FLASHCARD MODE */}
      {stage === 'playing' && mode === 'flashcard' && currentQuestion && (
        <main className="flex-1 max-w-2xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-4 sm:gap-5">
          {/* HUD */}
          <div className="flex items-center justify-between bg-white/95 dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/60 rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 shadow-sm shrink-0">
            <span className="font-mono text-xs sm:text-sm font-bold text-[#241738] dark:text-white">
              Card {currentIdx + 1} / {questions.length}
            </span>
            <div className="flex items-center gap-3">
              {combo > 1 && (
                <span className="flex items-center gap-1 text-xs font-extrabold text-purple-600 dark:text-purple-300 animate-pop-spring">
                  <Flame className="w-4 h-4" />
                  <span>{combo} STREAK</span>
                </span>
              )}
              <span className="font-mono text-xs sm:text-sm font-extrabold text-purple-700 dark:text-purple-300">
                {score.toLocaleString()} pt
              </span>
            </div>
          </div>

          {/* 3D Flip Card (Vertically Centered) */}
          <div className="flex-1 flex flex-col justify-center">
            <div
              className="perspective-1200 w-full cursor-pointer"
              onClick={() => setIsCardFlipped(f => !f)}
            >
              <div
                className={`relative grid w-full min-h-[320px] sm:min-h-[370px] preserve-3d transition-transform duration-500 ease-out ${
                  isCardFlipped ? 'rotate-y-180' : ''
                }`}
              >
                {/* Card Front */}
                <div
                  style={{
                    transform: 'rotateY(0deg)',
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                  }}
                  className={`[grid-area:1/1] backface-hidden bg-white dark:bg-[#1B142B] border-2 border-purple-300/90 dark:border-purple-700/70 rounded-3xl shadow-xl transition-opacity duration-150 delay-150 ${
                    isCardFlipped ? 'opacity-0 pointer-events-none' : 'opacity-100'
                  }`}
                >
                  <div className="relative w-full h-full min-h-[320px] sm:min-h-[370px] rounded-3xl p-5 sm:p-7 flex flex-col justify-between overflow-hidden">
                    <RpgFrameCorners />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <RpgArcaneRing className="opacity-30 scale-75" />
                    </div>

                    <div className="relative z-10 flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400">
                        No. {currentQuestion.target.id}
                      </span>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          speakWord(currentQuestion.target.word);
                        }}
                        className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-[#251B3D] text-purple-600 dark:text-purple-300 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="relative z-10 text-center space-y-2.5 sm:space-y-3 my-auto">
                      <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-purple-500 dark:text-purple-400">
                        ENGLISH WORD
                      </div>
                      <h2 className="font-editorial text-3xl sm:text-5xl font-bold text-[#241738] dark:text-white tracking-tight break-words">
                        <RichBoldText text={currentQuestion.target.word} />
                      </h2>
                      <div className="font-ipa text-sm sm:text-lg font-medium text-purple-700/90 dark:text-purple-300/90">
                        {getWordPhonetic(currentQuestion.target)}
                      </div>
                    </div>

                    <div className="relative z-10 text-center text-[11px] sm:text-xs font-semibold text-[#6D5B8A] dark:text-purple-300/70">
                      タップして意味・例文を確認
                    </div>
                  </div>
                </div>

                {/* Card Back */}
                <div
                  style={{
                    transform: 'rotateY(180deg)',
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                  }}
                  className={`[grid-area:1/1] backface-hidden bg-white dark:bg-[#1B142B] border-2 border-purple-400 dark:border-purple-500 rounded-3xl shadow-xl transition-opacity duration-150 delay-150 ${
                    isCardFlipped ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  <div className="relative w-full h-full rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-3">
                    <RpgFrameCorners />
                    <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-purple-100 dark:border-purple-900/40 shrink-0">
                      <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                        <span className="font-editorial text-lg sm:text-xl font-bold text-[#241738] dark:text-white truncate">
                          {stripWordMarkup(currentQuestion.target.word)}
                        </span>
                        <span className="font-ipa text-xs sm:text-sm font-medium text-purple-600/90 dark:text-purple-300/90 truncate">
                          {getWordPhonetic(currentQuestion.target)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          speakWord(currentQuestion.target.word);
                        }}
                        className="p-1.5 rounded-xl bg-purple-50 dark:bg-[#251B3D] text-purple-600 dark:text-purple-300 cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="relative z-10 my-auto py-1 max-h-[55vh] overflow-y-auto">
                      <WordEntriesCard item={currentQuestion.target} showExamples={true} showInsights={true} compact={true} />
                    </div>

                    <div className="relative z-10 text-center text-[11px] text-[#6D5B8A] dark:text-purple-300/70 shrink-0">
                      タップで表面に戻る
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Verdict Buttons */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleFlashcardVerdict(false)}
              className="py-3 sm:py-4 rounded-2xl bg-white dark:bg-[#23193A] border-2 border-purple-300 dark:border-purple-700 hover:border-purple-500 text-[#4B386B] dark:text-purple-200 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 shadow-sm transition cursor-pointer"
            >
              <Circle className="w-4 h-4 shrink-0" />
              <span>まだ・未暗記</span>
            </button>
            <button
              type="button"
              onClick={() => handleFlashcardVerdict(true)}
              className="py-3 sm:py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 shadow-md transition cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>暗記済み！</span>
            </button>
          </div>
        </main>
      )}

      {/* STAGE 2B: SPEED PAIR MATCH MODE */}
      {stage === 'playing' && mode === 'match' && currentMatchRound && (
        <main className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-4 sm:gap-5">
          <div className="flex items-center justify-between bg-white/95 dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/60 rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 shadow-sm shrink-0">
            <span className="font-mono text-xs sm:text-sm font-bold text-[#241738] dark:text-white">
              Round {matchRoundIdx + 1}/{matchRounds.length} ({matchedIds.size}/{currentMatchRound.items.length})
            </span>
            <div className="flex items-center gap-2.5 sm:gap-3">
              {combo > 1 && (
                <span className="flex items-center gap-1 text-xs font-extrabold text-purple-600 dark:text-purple-300 animate-pop-spring">
                  <Flame className="w-4 h-4" />
                  <span>{combo} COMBO</span>
                </span>
              )}
              <span className="font-mono text-sm sm:text-base font-extrabold text-purple-700 dark:text-purple-300">
                {score.toLocaleString()} pt
              </span>
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-center space-y-3 sm:space-y-4">
            <div className="text-center text-xs font-semibold text-[#5D4B7A] dark:text-purple-200/80">
              英単語と意味をタップしてペアを揃えてください
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-4 items-stretch">
              {/* Left Column: English Words (Always Left on Mobile & Desktop) */}
              <div className="min-w-0 space-y-2">
                <div className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300 px-1">
                  ENGLISH
                </div>
                {currentMatchRound.leftWords.map(w => {
                  const isDone = matchedIds.has(w.id);
                  const isSelected = selectedLeftId === w.id;
                  const isWrong = wrongFlashPair?.left === w.id;
                  return (
                    <button
                      key={`l-${w.id}`}
                      disabled={isDone}
                      onClick={() => handleSelectLeftTile(w.id)}
                      className={`w-full min-h-[62px] sm:min-h-[76px] p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border-2 text-left transition flex items-center justify-between gap-1.5 cursor-pointer ${
                        isDone
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-400/50 text-emerald-700 dark:text-emerald-400 opacity-55'
                          : isWrong
                          ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-200 animate-shake-gentle'
                          : isSelected
                          ? 'bg-gradient-to-r from-purple-500 to-violet-600 border-purple-500 text-white shadow-md scale-[1.01]'
                          : 'bg-white dark:bg-[#1B142B] border-purple-200 dark:border-purple-800/60 hover:border-purple-400 text-[#241738] dark:text-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-editorial text-xs sm:text-lg font-bold block truncate">
                          {stripWordMarkup(w.word)}
                        </span>
                        <span
                          className={`font-ipa text-[10px] sm:text-xs block truncate ${
                            isSelected ? 'text-purple-100/90' : 'text-purple-600/85 dark:text-purple-300/80'
                          }`}
                        >
                          {getWordPhonetic(w)}
                        </span>
                      </div>
                      <span className="hidden sm:inline font-mono text-[11px] opacity-70 shrink-0 ml-1">
                        No.{w.id}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right Column: Japanese Meanings (Always Right on Mobile & Desktop) */}
              <div className="min-w-0 space-y-2">
                <div className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300 px-1">
                  MEANING
                </div>
                {currentMatchRound.rightMeanings.map(w => {
                  const isDone = matchedIds.has(w.id);
                  const isSelected = selectedRightId === w.id;
                  const isWrong = wrongFlashPair?.right === w.id;
                  return (
                    <button
                      key={`r-${w.id}`}
                      disabled={isDone}
                      onClick={() => handleSelectRightTile(w.id)}
                      className={`w-full min-h-[62px] sm:min-h-[76px] p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border-2 text-left transition flex items-center cursor-pointer ${
                        isDone
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-400/50 text-emerald-700 dark:text-emerald-400 opacity-55'
                          : isWrong
                          ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-200 animate-shake-gentle'
                          : isSelected
                          ? 'bg-gradient-to-r from-purple-500 to-violet-600 border-purple-500 text-white shadow-md scale-[1.01]'
                          : 'bg-purple-50/60 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 hover:border-purple-400 text-[#241738] dark:text-purple-100'
                      }`}
                    >
                      <span className="text-[11px] sm:text-sm font-semibold leading-snug line-clamp-3">
                        {pickPrimaryMeaningDisplay(w)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </main>
      )}

      {/* STAGE 2C: STANDARD + SCRAMBLE + SENTENCE ORDER + LISTENING + SPELLING MODES */}
      {stage === 'playing' && mode !== 'flashcard' && mode !== 'match' && currentQuestion && (
        <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-3.5 sm:gap-4">
          {/* Top HUD + Progress grouped cleanly */}
          <div className="space-y-2.5 sm:space-y-3 shrink-0">
            {/* HUD Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white/95 dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/60 rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 shadow-sm">
              <div className="flex items-center gap-3 sm:gap-4">
                <span className="font-mono text-xs sm:text-sm font-bold text-[#241738] dark:text-white">
                  Q {currentIdx + 1} / {questions.length}
                </span>
                {mode === 'survival' && (
                  <div className="flex items-center gap-1">
                    {[0, 1, 2].map(i => (
                      <Heart
                        key={i}
                        className={`w-4 h-4 transition ${
                          i < lives ? 'text-rose-500 fill-rose-500' : 'text-purple-200 dark:text-purple-900'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-4">
                {combo > 1 && (
                  <span className="flex items-center gap-1 text-xs font-extrabold text-purple-600 dark:text-purple-300 animate-pop-spring">
                    <Flame className="w-4 h-4" />
                    <span>{combo} COMBO</span>
                  </span>
                )}
                <span className="font-mono text-base font-extrabold text-purple-700 dark:text-purple-300">
                  {score.toLocaleString()} <span className="text-xs font-normal opacity-75">pt</span>
                </span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full h-2 bg-purple-100 dark:bg-purple-950/70 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-400 via-violet-500 to-indigo-500 transition-all duration-300"
                style={{
                  width: `${((currentIdx + (hasAnsweredCurrent ? 1 : 0)) / questions.length) * 100}%`,
                }}
              />
            </div>
          </div>

          {/* Prompt Card Centered Vertically */}
          <div className="flex-1 flex flex-col justify-center py-1">
            <div className="relative overflow-hidden bg-white/95 dark:bg-[#1B142B] border border-purple-200/90 dark:border-purple-800/60 rounded-3xl p-4 sm:p-8 shadow-lg space-y-4 sm:space-y-6 animate-card-enter">
            <RpgFrameCorners />

            <div className="relative z-10 flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-400">
                No. {currentQuestion.target.id}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleMastered(currentQuestion.target.id)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                    mastered.has(currentQuestion.target.id)
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300'
                  }`}
                  title="暗記済み切替"
                >
                  {mastered.has(currentQuestion.target.id) ? (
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

                <button
                  onClick={() => handleToggleBookmark(currentQuestion.target.id)}
                  className={`p-2 rounded-xl border transition cursor-pointer ${
                    bookmarks.has(currentQuestion.target.id)
                      ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                      : 'border-purple-200 dark:border-purple-800 text-purple-400'
                  }`}
                  title="要復習ブックマーク"
                >
                  <Star
                    className={`w-4 h-4 ${bookmarks.has(currentQuestion.target.id) ? 'fill-current' : ''}`}
                  />
                </button>

                {(mode === 'en_to_jp' ||
                  mode === 'survival' ||
                  mode === 'listening' ||
                  hasAnsweredCurrent) && (
                  <button
                    onClick={() => speakWord(currentQuestion.target.word)}
                    className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-[#251B3D] text-purple-600 dark:text-purple-300 hover:bg-purple-100 transition cursor-pointer"
                    title="英語発音を再生"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Question Stem */}
            <div className="relative z-10 text-center space-y-3 py-2">
              {(mode === 'en_to_jp' || mode === 'survival') && (
                <>
                  <div className="text-xs font-semibold text-[#5D4B7A] dark:text-purple-300/75">
                    この英単語の意味を選んでください
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-5xl font-bold text-[#241738] dark:text-white tracking-tight break-words">
                    <RichBoldText
                      text={currentQuestion.target.word}
                      boldClassName="font-extrabold underline decoration-purple-400 decoration-2 underline-offset-4"
                    />
                  </h2>
                  <div className="font-ipa text-sm sm:text-lg font-medium text-purple-700/90 dark:text-purple-300/90">
                    {getWordPhonetic(currentQuestion.target)}
                  </div>
                </>
              )}

              {mode === 'listening' && (
                <div className="space-y-4">
                  <div className="text-xs font-semibold text-[#5D4B7A] dark:text-purple-300/75">
                    英語の音声を聴いて、当てはまる意味を選んでください
                  </div>
                  <div className="flex items-center justify-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => speakWord(currentQuestion.target.word)}
                      className="px-6 py-4 rounded-2xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-400 hover:to-violet-500 text-white font-bold text-sm flex items-center gap-2.5 shadow-lg shadow-purple-500/20 cursor-pointer"
                    >
                      <Headphones className="w-5 h-5" />
                      <span>単語を発音する</span>
                    </button>
                    {currentQuestion.exampleSentenceEn && (
                      <button
                        type="button"
                        onClick={() => speakWord(currentQuestion.exampleSentenceEn || '')}
                        className="px-4 py-4 rounded-2xl border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-[#251B3D] text-purple-800 dark:text-purple-200 font-bold text-xs flex items-center gap-2 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>例文音声ヒント</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {mode === 'jp_to_en' && (
                <>
                  <div className="text-xs font-semibold text-[#5D4B7A] dark:text-purple-300/75">
                    この意味を表す英単語を選んでください
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-[#241738] dark:text-white leading-relaxed">
                    {currentQuestion.primaryMeaning}
                  </div>
                </>
              )}

              {mode === 'example_fill' && (
                <>
                  <div className="text-xs font-semibold text-[#5D4B7A] dark:text-purple-300/75">
                    空欄に入る最も適切な英単語を選んでください
                  </div>
                  <div className="text-lg sm:text-2xl font-bold text-[#241738] dark:text-white leading-relaxed bg-purple-50/80 dark:bg-[#23193A] p-4 rounded-2xl border border-purple-200 dark:border-purple-800/50">
                    {currentQuestion.blankedSentence || `______ : ${currentQuestion.primaryMeaning}`}
                  </div>
                  {currentQuestion.jpHint && (
                    <p className="text-sm text-[#5D4B7A] dark:text-purple-200/75">
                      ヒント訳: {currentQuestion.jpHint}
                    </p>
                  )}
                </>
              )}

              {mode === 'sentence_order' && (
                <>
                  <div className="text-xs font-semibold text-[#5D4B7A] dark:text-purple-300/75">
                    日本語訳に合うように、下の単語を正しい順番にすべて並べてください
                  </div>
                  <div className="text-base sm:text-xl font-bold text-[#241738] dark:text-white bg-purple-50/75 dark:bg-[#23193A] p-3.5 sm:p-4 rounded-2xl border border-purple-200 dark:border-purple-800/50 leading-relaxed">
                    {currentQuestion.jpHint || currentQuestion.primaryMeaning}
                  </div>
                  <div className="text-xs text-[#5D4B7A] dark:text-purple-300/80 flex items-center justify-center gap-2 flex-wrap">
                    <span>
                      キーワード:{' '}
                      <strong className="text-purple-700 dark:text-purple-300">
                        {stripWordMarkup(currentQuestion.target.word)}
                      </strong>{' '}
                      （{currentQuestion.primaryMeaning}）
                    </span>
                    {currentQuestion.orderedWords && currentQuestion.orderedWords.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          speakWord(
                            `${currentQuestion.orderedWords!.join(' ')}${currentQuestion.sentencePunctuation || ''}`
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#251B3D] text-[11px] font-bold text-purple-700 dark:text-purple-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>音声ヒント</span>
                      </button>
                    )}
                  </div>
                </>
              )}

              {(mode === 'spelling' || mode === 'scramble') && (
                <>
                  <div className="text-xs font-semibold text-[#5D4B7A] dark:text-purple-300/75">
                    {mode === 'scramble'
                      ? '文字タイルをタップして正しい英単語を組み立ててください'
                      : '意味とヒントから正しい英単語を入力してください'}
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-[#241738] dark:text-white">
                    {currentQuestion.primaryMeaning}
                  </div>
                  {currentQuestion.blankedSentence && (
                    <div className="text-sm text-[#3D2B5A] dark:text-purple-100/90 bg-purple-50/70 dark:bg-[#23193A] p-3 rounded-xl border border-purple-200 dark:border-purple-800/50">
                      {currentQuestion.blankedSentence}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Example Sentence Word-Ordering Builder UI */}
            {mode === 'sentence_order' && (
              <div className="relative z-10 space-y-4">
                {/* Answer Sentence Slots */}
                <div className="min-h-16 p-3.5 rounded-2xl bg-purple-50/80 dark:bg-[#23193A] border-2 border-purple-300 dark:border-purple-700 flex flex-wrap items-center justify-center gap-2">
                  {sentenceChosen.length === 0 ? (
                    <span className="text-xs text-[#7D6B99] dark:text-purple-300/60">
                      下の単語タイルをタップして英文を組み立ててください（全{sentenceBank.length}語）
                    </span>
                  ) : (
                    <>
                      {sentenceChosen.map(tile => (
                        <button
                          key={tile.uid}
                          type="button"
                          disabled={sentenceSubmitted}
                          onClick={() => handleUnpickSentenceTile(tile)}
                          className={`px-3 py-2 rounded-xl font-sans text-sm sm:text-base font-bold shadow-sm transition cursor-pointer animate-pop-spring ${
                            sentenceSubmitted
                              ? isCorrectAnswer
                                ? 'bg-emerald-600 text-white'
                                : 'bg-rose-600 text-white'
                              : 'bg-gradient-to-br from-purple-500 to-violet-600 text-white hover:opacity-90'
                          }`}
                        >
                          {tile.word}
                        </button>
                      ))}
                      {currentQuestion.sentencePunctuation && (
                        <span className="font-mono text-lg font-extrabold text-[#4B386B] dark:text-purple-200 pl-0.5">
                          {currentQuestion.sentencePunctuation}
                        </span>
                      )}
                    </>
                  )}
                </div>

                {/* Word Bank */}
                {!sentenceSubmitted && (
                  <>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {sentenceBank.map(tile => (
                        <button
                          key={tile.uid}
                          type="button"
                          onClick={() => handlePickSentenceTile(tile)}
                          className="px-3 py-2 rounded-xl bg-white dark:bg-[#251B3D] border-2 border-purple-300 dark:border-purple-700 hover:border-purple-500 text-[#241738] dark:text-purple-100 font-sans text-sm sm:text-base font-bold shadow-xs transition cursor-pointer"
                        >
                          {tile.word}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={sentenceChosen.length === 0}
                        onClick={handleUndoSentenceTile}
                        className="px-3.5 py-2.5 rounded-xl border border-purple-300 dark:border-purple-700 disabled:opacity-40 text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Undo2 className="w-4 h-4" />
                        <span>1つ戻す</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setupSentenceOrderForQuestion(currentQuestion.orderedWords)}
                        className="px-3.5 py-2.5 rounded-xl border border-purple-300 dark:border-purple-700 text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Delete className="w-4 h-4" />
                        <span>リセット</span>
                      </button>
                      <button
                        type="button"
                        disabled={sentenceBank.length > 0 || (currentQuestion.orderedWords || []).length === 0}
                        onClick={handleCheckSentenceOrder}
                        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 disabled:opacity-40 text-white text-xs font-extrabold shadow-md cursor-pointer"
                      >
                        解答チェック
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Scramble Builder UI */}
            {mode === 'scramble' && (
              <div className="relative z-10 space-y-4">
                {/* Answer Slots */}
                <div className="min-h-14 p-3 rounded-2xl bg-purple-50/80 dark:bg-[#23193A] border-2 border-purple-300 dark:border-purple-700 flex flex-wrap items-center justify-center gap-2">
                  {scrambleChosen.length === 0 ? (
                    <span className="text-xs text-[#7D6B99] dark:text-purple-300/60">
                      下の文字タイルをタップして並べてください
                    </span>
                  ) : (
                    scrambleChosen.map(tile => (
                      <button
                        key={tile.uid}
                        type="button"
                        disabled={scrambleSubmitted}
                        onClick={() => handleUnpickScrambleTile(tile)}
                        className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-violet-600 text-white font-mono text-lg font-extrabold shadow-sm flex items-center justify-center cursor-pointer animate-pop-spring"
                      >
                        {tile.char}
                      </button>
                    ))
                  )}
                </div>

                {/* Letter Bank */}
                {!scrambleSubmitted && (
                  <>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {scrambleBank.map(tile => (
                        <button
                          key={tile.uid}
                          type="button"
                          onClick={() => handlePickScrambleTile(tile)}
                          className="w-10 h-10 rounded-xl bg-white dark:bg-[#251B3D] border-2 border-purple-300 dark:border-purple-700 hover:border-purple-500 text-[#241738] dark:text-purple-100 font-mono text-lg font-bold shadow-xs transition cursor-pointer"
                        >
                          {tile.char}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setupScrambleForWord(currentQuestion.target.word)}
                        className="px-4 py-2.5 rounded-xl border border-purple-300 dark:border-purple-700 text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Delete className="w-4 h-4" />
                        <span>リセット</span>
                      </button>
                      <button
                        type="button"
                        disabled={scrambleBank.length > 0}
                        onClick={handleCheckScramble}
                        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 disabled:opacity-40 text-white text-xs font-extrabold shadow-md cursor-pointer"
                      >
                        解答チェック
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Spelling Form */}
            {mode === 'spelling' && (
              <form onSubmit={handleSpellingSubmit} className="relative z-10 space-y-3">
                <div className="text-center text-xs font-mono text-[#5D4B7A] dark:text-purple-300/75">
                  頭文字ヒント: <strong className="text-purple-700 dark:text-purple-300">{stripWordMarkup(currentQuestion.target.word).slice(0, 2)}...</strong> ({stripWordMarkup(currentQuestion.target.word).length}文字)
                </div>
                <div className="flex gap-2">
                  <input
                    ref={spellingInputRef}
                    type="text"
                    value={spellingInput}
                    onChange={e => setSpellingInput(e.target.value)}
                    disabled={spellingSubmitted}
                    placeholder="英単語をタイプ..."
                    autoComplete="off"
                    spellCheck={false}
                    className="flex-1 min-w-0 px-3 sm:px-4 py-3 sm:py-3.5 rounded-2xl bg-purple-50/70 dark:bg-[#23193A] border-2 border-purple-300 dark:border-purple-700 focus:border-purple-500 text-base sm:text-lg font-bold text-[#241738] dark:text-white outline-none transition"
                  />
                  {!spellingSubmitted && (
                    <button
                      type="submit"
                      className="px-4 sm:px-6 py-3 sm:py-3.5 rounded-2xl bg-gradient-to-r from-purple-500 to-violet-600 text-white font-bold text-xs sm:text-sm hover:opacity-95 transition cursor-pointer shrink-0"
                    >
                      解答
                    </button>
                  )}
                </div>
              </form>
            )}

            {/* Multiple Choice 5 Options (4 candidates + この中にはない) */}
            {(mode === 'en_to_jp' ||
              mode === 'jp_to_en' ||
              mode === 'example_fill' ||
              mode === 'listening' ||
              mode === 'survival') && (
              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuestion.options.map((opt, idx) => {
                  const isTarget = !currentQuestion.isNoneCorrect && opt.id === currentQuestion.target.id;
                  const isChosen = selectedChoiceKey === String(opt.id);
                  const label =
                    mode === 'en_to_jp' || mode === 'listening' || mode === 'survival'
                      ? pickPrimaryMeaningDisplay(opt)
                      : stripWordMarkup(opt.word);

                  let btnStyle =
                    'bg-purple-50/60 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 hover:border-purple-400 text-[#241738] dark:text-purple-100';

                  if (hasAnsweredCurrent) {
                    if (isTarget) {
                      btnStyle =
                        'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/35';
                    } else if (isChosen) {
                      btnStyle =
                        'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200 animate-shake-gentle';
                    } else {
                      btnStyle =
                        'bg-purple-50/30 dark:bg-[#19122A]/40 border-purple-200/40 dark:border-purple-900/30 opacity-55';
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      disabled={hasAnsweredCurrent}
                      onClick={() => handleAnswerMultipleChoice(String(opt.id))}
                      className={`p-3 sm:p-4 rounded-2xl border-2 text-left transition flex items-start gap-2.5 sm:gap-3 cursor-pointer ${btnStyle}`}
                    >
                      <span className="w-6 h-6 rounded-lg bg-white dark:bg-[#2D1F4B] border border-purple-200 dark:border-purple-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 text-purple-700 dark:text-purple-300">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="text-xs sm:text-base font-semibold leading-snug block">
                          {label}
                        </span>
                        {(mode === 'jp_to_en' || mode === 'example_fill') && (
                          <span className="font-ipa text-[11px] text-purple-700/80 dark:text-purple-300/80 font-normal block mt-0.5">
                            {getWordPhonetic(opt)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}

                {/* 5th Option: この中にはない */}
                {(() => {
                  const isNoneTarget = currentQuestion.isNoneCorrect;
                  const isNoneChosen = selectedChoiceKey === 'NONE';
                  let noneStyle =
                    'bg-purple-100/50 dark:bg-[#271C42] border-dashed border-purple-300 dark:border-purple-700 hover:border-purple-500 text-[#3D2B5A] dark:text-purple-100';

                  if (hasAnsweredCurrent) {
                    if (isNoneTarget) {
                      noneStyle =
                        'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/35';
                    } else if (isNoneChosen) {
                      noneStyle =
                        'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200 animate-shake-gentle';
                    } else {
                      noneStyle =
                        'bg-purple-50/30 dark:bg-[#19122A]/40 border-purple-200/40 dark:border-purple-900/30 opacity-55';
                    }
                  }

                  return (
                    <button
                      type="button"
                      disabled={hasAnsweredCurrent}
                      onClick={() => handleAnswerMultipleChoice('NONE')}
                      className={`sm:col-span-2 p-3 sm:p-3.5 rounded-2xl border-2 text-left transition flex items-center gap-2.5 sm:gap-3 cursor-pointer ${noneStyle}`}
                    >
                      <span className="w-6 h-6 rounded-lg bg-white dark:bg-[#2D1F4B] border border-purple-200 dark:border-purple-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 text-purple-700 dark:text-purple-300">
                        5
                      </span>
                      <span className="text-xs sm:text-sm font-bold">この中にはない</span>
                    </button>
                  );
                })()}
              </div>
            )}

            {/* Explanation after answering */}
            {hasAnsweredCurrent && (
              <div className="relative z-10 pt-4 border-t border-purple-200/80 dark:border-purple-900/50 space-y-4 animate-card-enter">
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 p-3 sm:p-3.5 rounded-2xl border ${
                    isCorrectAnswer
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-xs sm:text-sm min-w-0 flex-1">
                    {isCorrectAnswer ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          正解！
                          {currentQuestion.isNoneCorrect && (
                            <span className="font-normal ml-1.5 text-xs">
                              （本来の答え: {stripWordMarkup(currentQuestion.target.word)} / {currentQuestion.primaryMeaning}）
                            </span>
                          )}
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span className="break-words">
                          {mode === 'sentence_order' && currentQuestion.orderedWords ? (
                            <>
                              正解:{' '}
                              <strong className="underline">
                                {currentQuestion.orderedWords.join(' ')}
                                {currentQuestion.sentencePunctuation || ''}
                              </strong>
                            </>
                          ) : currentQuestion.isNoneCorrect ? (
                            <>
                              正解は <strong className="underline">「この中にはない」</strong>
                              （本来の答え: {stripWordMarkup(currentQuestion.target.word)} /{' '}
                              {currentQuestion.primaryMeaning}）
                            </>
                          ) : (
                            <>
                              正解は{' '}
                              <strong className="underline">
                                {stripWordMarkup(currentQuestion.target.word)}
                              </strong>{' '}
                              （{currentQuestion.primaryMeaning}）
                            </>
                          )}
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    onClick={handleNextQuestion}
                    className="px-3.5 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 text-white text-xs font-bold flex items-center gap-1 hover:opacity-95 transition cursor-pointer shrink-0"
                  >
                    <span>
                      {(mode === 'survival' && lives <= 0) || currentIdx + 1 >= questions.length
                        ? '結果を見る'
                        : '次の問題へ'}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-baseline gap-2.5 flex-wrap px-1">
                  <span className="font-editorial text-lg font-extrabold text-[#241738] dark:text-white">
                    {stripWordMarkup(currentQuestion.target.word)}
                  </span>
                  <span className="font-ipa text-xs sm:text-sm font-medium text-purple-700/90 dark:text-purple-300/90">
                    {getWordPhonetic(currentQuestion.target)}
                  </span>
                </div>

                <WordEntriesCard item={currentQuestion.target} showExamples={true} showInsights={true} compact={true} />
              </div>
            )}
            </div>
          </div>
        </main>
      )}

      {/* STAGE 3: RESULT */}
      {stage === 'result' && (
        <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
          <div className="relative overflow-hidden bg-white/95 dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800 rounded-3xl p-5 sm:p-8 text-center shadow-xl space-y-5 sm:space-y-6 animate-pop-spring">
            <RpgFrameCorners />

            <div className="relative z-10 w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-violet-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-purple-500/25">
              <Award className="w-8 h-8" />
            </div>

            <div className="relative z-10 space-y-1">
              <div className="text-xs font-mono font-bold uppercase tracking-widest text-purple-600 dark:text-purple-400">
                QUEST CHALLENGE COMPLETE
              </div>
              <h2 className="font-editorial text-3xl font-bold text-[#241738] dark:text-white">
                {score.toLocaleString()} <span className="text-lg font-normal text-[#6D5B8A]">pt</span>
              </h2>
              <p className="text-sm text-[#5D4B7A] dark:text-purple-200/75">
                ベストスコア: <strong className="text-[#241738] dark:text-white">{bestScore.toLocaleString()} pt</strong> · 学習記録と経験値XPが更新されました
              </p>
            </div>

            <div className="relative z-10 grid grid-cols-3 gap-3 max-w-md mx-auto">
              <div className="p-3.5 rounded-2xl bg-purple-50/80 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50">
                <div className="text-[11px] text-[#5D4B7A] dark:text-purple-300/75">クリア / 正解</div>
                <div className="text-xl font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                  {correctCount}/{mode === 'match' ? matchTotalPairs : questions.length}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-purple-50/80 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50">
                <div className="text-[11px] text-[#5D4B7A] dark:text-purple-300/75">達成率</div>
                <div className="text-xl font-mono font-extrabold text-[#241738] dark:text-white">
                  {(mode === 'match' ? matchTotalPairs : questions.length) > 0
                    ? Math.round(
                        (correctCount / (mode === 'match' ? matchTotalPairs : questions.length)) * 100
                      )
                    : 0}
                  %
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-purple-50/80 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50">
                <div className="text-[11px] text-[#5D4B7A] dark:text-purple-300/75">最大コンボ</div>
                <div className="text-xl font-mono font-extrabold text-purple-600 dark:text-purple-400">
                  {maxCombo}
                </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-center gap-3 pt-2">
              {missedWords.length > 0 && (
                <button
                  onClick={() => startQuiz(missedWords)}
                  className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-2 shadow-md transition cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>間違えた {missedWords.length} 語だけ再挑戦</span>
                </button>
              )}
              <button
                onClick={() => startQuiz()}
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 text-white font-bold text-xs flex items-center gap-2 shadow-md transition cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                <span>もう一度プレイ</span>
              </button>
              {onOpenDashboard && (
                <button
                  onClick={onOpenDashboard}
                  className="px-5 py-3 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-[#251B3D] hover:bg-purple-100 dark:hover:bg-purple-900/40 text-purple-800 dark:text-purple-200 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>統計グラフを見る</span>
                </button>
              )}
              <button
                onClick={() => setStage('setup')}
                className="px-5 py-3 rounded-xl border border-purple-300 dark:border-purple-700 hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-200 font-bold text-xs transition cursor-pointer"
              >
                ゲーム選択へ
              </button>
            </div>
          </div>

          {missedWords.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#241738] dark:text-white">
                復習チェックリスト ({missedWords.length}語)
              </h3>
              <div className="space-y-3">
                {missedWords.map((mw, i) => (
                  <div
                    key={`${mw.id}-${i}`}
                    className="bg-white/95 dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-4 space-y-2 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                        <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-400">
                          No.{mw.id}
                        </span>
                        <span className="font-editorial text-xl font-bold text-[#241738] dark:text-white">
                          <RichBoldText text={mw.word} />
                        </span>
                        <span className="font-ipa text-xs sm:text-sm font-medium text-purple-700/90 dark:text-purple-300/90">
                          {getWordPhonetic(mw)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleToggleMastered(mw.id)}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                            mastered.has(mw.id)
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300'
                          }`}
                        >
                          {mastered.has(mw.id) ? (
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
                        <button
                          onClick={() => handleToggleBookmark(mw.id)}
                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                            bookmarks.has(mw.id)
                              ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                              : 'border-purple-200 dark:border-purple-800 text-purple-400'
                          }`}
                          title="ブックマーク"
                        >
                          <Star className={`w-4 h-4 ${bookmarks.has(mw.id) ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          onClick={() => speakWord(mw.word)}
                          className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 cursor-pointer"
                          title="音声"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <WordEntriesCard item={mw} showExamples={true} showInsights={true} compact={true} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      )}
    </div>
  );
};
