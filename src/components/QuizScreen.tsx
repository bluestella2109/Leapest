import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  Award,
  Flame,
  Heart,
  Volume2,
  CheckCircle2,
  XCircle,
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
  Play,
  Trash2,
  Shield,
  ChevronDown,
  ChevronUp,
  Circle,
  X,
  Triangle,
  Menu,
  PenTool,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  HandwritingCharBoxPad,
  buildBoxRowGeometry,
  buildCharBoxLayout,
} from './HandwritingCharBoxPad';
import { ListeningSpeedToggle } from './ListeningSpeedToggle';
import {
  PenSettings,
  DEFAULT_PEN_SETTINGS,
  HandwritingStroke,
  loadPenSettings,
} from '../utils/handwritingStorage';
import { recognizeSingleCharacter } from '../utils/handwritingCharRecognizer';
import {
  decodeCharBoxesWithVocab,
  getOrBuildVocabIndex,
} from '../utils/handwritingVocab';
import {
  WordItem,
  GrammarSentenceItem,
  TimerSettings,
  StudyDataset,
  getPartsForDataset,
  ThemeMode,
  WordStatus,
  WordPriority,
  QuizDifficulty,
  CustomWordList,
} from '../types';
import {
  parseWordEntries,
  stripWordMarkup,
  RichBoldText,
  buildBlankedExample,
} from '../utils/wordFormat';
import {
  pickTrickyWordDistractors,
  buildTrickyWordMeaningSelection,
  buildTrickyWordEnglishSelection,
  formatWordMeaningOption,
  WordDistractorMode,
} from '../utils/trickyDistractors';
import { playQuizSound, speakWord } from '../utils/audio';
import { recordQuizResult, getUserProfile, awardLearningXp } from '../utils/history';
import { autoSyncLeaderboardToSheet } from '../utils/rankingService';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  getVagueWords,
  getWordMissCounts,
  incrementWordMissCount,
  getWordCorrectCounts,
  incrementWordCorrectCount,
  incrementWordCorrectWithAutoMaster,
  isRepeatedlyMissed,
  getCustomWordLists,
  setWordStatus,
  getWeakWords,
  getWordPriorities,
  setWordPriority,
} from '../utils/wordbook';
import { WordEntriesCard } from './WordEntriesCard';
import { WordStatusButtons } from './WordStatusButtons';
import { WordPriorityControl } from './WordPriorityControl';
import {
  RetroArcadeConfettiOverlay,
  ConfettiParticle,
  ComboNotification,
  VerdictFlashEvent,
} from './RetroArcadeConfettiOverlay';
import { getWordPhonetic } from '../utils/phonetics';
import { RpgArcaneRing, RpgSigilDivider } from './RpgDecorations';
import {
  getLastWrongWordsInfo,
  saveLastWrongWords,
  clearLastWrongWords,
  getLastWrongIdiomsInfo,
  saveLastWrongIdioms,
  clearLastWrongIdioms,
  getLastWrongSyntaxInfo,
  saveLastWrongSyntax,
  clearLastWrongSyntax,
  WrongWordsQueueInfo,
} from '../utils/wrongQueue';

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
  | 'handwriting'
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
  optionLabelOverrides?: Record<number, string>;
  isNoneCorrect: boolean;
  blankedSentence?: string;
  exampleSentenceEn?: string;
  jpHint?: string;
  primaryMeaning: string;
  orderedWords?: string[];
  sentencePunctuation?: string;
  extraDistractorWord?: string;
}

interface MatchPairRound {
  items: WordItem[];
  leftWords: WordItem[];
  rightMeanings: WordItem[];
}

interface QuizScreenProps {
  words: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  grammarItems?: GrammarSentenceItem[];
  initialDataset?: StudyDataset;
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
  initialCustomListId?: string;
  onOpenMenu?: () => void;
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

const CONFUSABLE_SENTENCE_PAIRS: Record<string, string[]> = {
  to: ['for', 'of', 'at', 'with'],
  for: ['to', 'of', 'during', 'since'],
  of: ['for', 'from', 'to', 'about'],
  in: ['on', 'at', 'into', 'within'],
  on: ['in', 'at', 'upon', 'over'],
  at: ['in', 'on', 'to', 'by'],
  by: ['with', 'from', 'until', 'through'],
  with: ['by', 'for', 'to', 'without'],
  from: ['of', 'since', 'by', 'off'],
  into: ['in', 'onto', 'to'],
  during: ['while', 'for', 'since'],
  despite: ['although', 'though', 'without'],
  although: ['despite', 'though', 'but', 'however'],
  though: ['although', 'despite', 'but'],
  because: ['since', 'so', 'for', 'though'],
  is: ['was', 'are', 'does', 'be'],
  are: ['were', 'is', 'do', 'be'],
  was: ['were', 'is', 'did', 'had'],
  were: ['was', 'are', 'did', 'had'],
  be: ['been', 'being', 'is'],
  been: ['be', 'being', 'had'],
  being: ['been', 'be', 'having'],
  do: ['does', 'did', 'make'],
  does: ['do', 'did', 'is'],
  did: ['does', 'do', 'was'],
  have: ['has', 'had', 'having'],
  has: ['have', 'had', 'is'],
  had: ['have', 'has', 'was'],
  will: ['would', 'shall', 'can'],
  would: ['will', 'should', 'could'],
  can: ['could', 'may', 'will'],
  could: ['can', 'would', 'might'],
  should: ['would', 'must', 'might'],
  must: ['should', 'have', 'ought'],
  which: ['what', 'that', 'where', 'who'],
  that: ['which', 'what', 'this', 'those'],
  what: ['which', 'that', 'how'],
  who: ['whom', 'whose', 'which'],
  whom: ['who', 'whose', 'which'],
  whose: ['who', 'whom', 'which'],
  where: ['which', 'there', 'when'],
  when: ['while', 'where', 'as'],
  while: ['during', 'when', 'although'],
  if: ['whether', 'unless', 'when'],
  whether: ['if', 'unless', 'that'],
  than: ['then', 'as', 'from'],
  then: ['than', 'so', 'when'],
  as: ['like', 'so', 'than'],
  like: ['as', 'such', 'likely'],
  so: ['such', 'very', 'too'],
  such: ['so', 'very', 'too'],
  it: ['there', 'this', 'that'],
  there: ['it', 'here', 'where'],
  this: ['that', 'these', 'it'],
  these: ['those', 'this', 'they'],
  many: ['much', 'more', 'most'],
  much: ['many', 'very', 'more'],
  some: ['any', 'several', 'few'],
  any: ['some', 'every', 'no'],
  a: ['an', 'the', 'one'],
  an: ['a', 'the', 'one'],
  the: ['a', 'an', 'this'],
  not: ['no', 'never', 'nor'],
  very: ['much', 'too', 'quite'],
  more: ['most', 'much', 'better'],
  make: ['do', 'take', 'made'],
  take: ['make', 'get', 'took'],
  say: ['tell', 'speak', 'talk'],
  tell: ['say', 'speak', 'talk'],
  see: ['look', 'watch', 'saw'],
  look: ['see', 'watch', 'seem'],
};

function pickSimilarExtraWordForSentence(
  orderedTokens: string[],
  target: WordItem,
  allWords: WordItem[]
): string {
  const cleanNormalized = (s: string) =>
    s
      .toLowerCase()
      .replace(/^['"(\[]+|['",.;:!?)\]]+$/g, '')
      .trim();

  const existingLower = new Set(orderedTokens.map(cleanNormalized).filter(Boolean));
  const poolCandidates: string[] = [];

  // 1. Confusable grammatical / lexical pairs matching tokens present in the sentence
  for (const token of orderedTokens) {
    const key = cleanNormalized(token);
    const alts = CONFUSABLE_SENTENCE_PAIRS[key];
    if (alts) {
      for (const alt of alts) {
        if (!existingLower.has(alt.toLowerCase())) {
          poolCandidates.push(alt);
        }
      }
    }
  }

  // 2. Orthographically / semantically similar words from vocabulary tricky distractors
  const tricky = pickTrickyWordDistractors(target, allWords, 'example_fill', 6, 'hard');
  for (const w of tricky) {
    const cleaned = stripWordMarkup(w.word)
      .replace(/[～〜~]/g, '')
      .trim();
    if (/^[a-zA-Z]{2,14}$/.test(cleaned)) {
      const lower = cleaned.toLowerCase();
      if (!existingLower.has(lower)) {
        poolCandidates.push(lower);
      }
    }
  }

  // 3. Inflectional / morphological decoy of target word
  const targetClean = stripWordMarkup(target.word)
    .replace(/[～〜~]/g, '')
    .trim();
  if (/^[a-zA-Z]{4,14}$/.test(targetClean)) {
    const base = targetClean.toLowerCase();
    const morphs = [
      base.endsWith('s') ? base.slice(0, -1) : `${base}s`,
      base.endsWith('ed') ? base.slice(0, -2) : base.endsWith('e') ? `${base}d` : `${base}ed`,
      base.endsWith('ing') ? base.slice(0, -3) : `${base}ing`,
      base.endsWith('ly') ? base.slice(0, -2) : `${base}ly`,
    ];
    for (const m of morphs) {
      if (m.length >= 3 && !existingLower.has(m)) {
        poolCandidates.push(m);
      }
    }
  }

  // Deduplicate while preserving priority diversity
  const unique = Array.from(new Set(poolCandidates));
  if (unique.length > 0) {
    return unique[Math.floor(Math.random() * unique.length)];
  }

  const fallbacks = ['though', 'would', 'since', 'between', 'for', 'into', 'which', 'than'];
  const validFallback = fallbacks.find(f => !existingLower.has(f));
  return validFallback || 'though';
}

type RangePresetType =
  | 'current'
  | 'custom'
  | 'part1'
  | 'part2'
  | 'part3'
  | 'part4'
  | 'plusAlpha'
  | 'all'
  | 'bookmarked'
  | 'weak'
  | 'last_wrong'
  | 'custom_list';

const QUIZ_RESUME_STORAGE_KEY = 'leapest_quiz_resume_v1';
const SENTENCE_EXTRA_WORD_STORAGE_KEY = 'leapest_quiz_sentence_extra_word_v1';

const DIFFICULTY_CONFIG: Record<
  QuizDifficulty,
  {
    label: string;
    shortDesc: string;
    scoreMult: number;
    noneRatio: number;
    survivalLives: number;
    spellingPrefixLen: number;
  }
> = {
  easy: {
    label: '初級',
    shortDesc: '「ない」なし · ライフ5 · 3文字ヒント',
    scoreMult: 0.8,
    noneRatio: 0,
    survivalLives: 5,
    spellingPrefixLen: 3,
  },
  normal: {
    label: '標準',
    shortDesc: 'バランス型 · ライフ3 · 2文字ヒント',
    scoreMult: 1.0,
    noneRatio: 0.28,
    survivalLives: 3,
    spellingPrefixLen: 2,
  },
  hard: {
    label: '上級',
    shortDesc: '類似選択肢 · ライフ2',
    scoreMult: 1.4,
    noneRatio: 0.38,
    survivalLives: 2,
    spellingPrefixLen: 0,
  },
};

const ARCADE_CONFETTI_COLORS = [
  '#FFD700',
  '#FF3E9D',
  '#00F5D4',
  '#9D4EDD',
  '#FF9F1C',
  '#3A86FF',
  '#2EC4B6',
];

interface SavedQuizQuestionData {
  targetId: number;
  optionIds: number[];
  optionLabelOverrides?: Record<number, string>;
  isNoneCorrect: boolean;
  blankedSentence?: string;
  exampleSentenceEn?: string;
  jpHint?: string;
  primaryMeaning: string;
  orderedWords?: string[];
  sentencePunctuation?: string;
  extraDistractorWord?: string;
}

interface SavedQuizSnapshot {
  version: 1;
  dataset?: StudyDataset;
  mode: QuizMode;
  difficulty: QuizDifficulty;
  rangePreset: RangePresetType;
  questionCount: number;
  onlyUnmemorized: boolean;
  sentenceExtraWordMode?: boolean;
  questionsData: SavedQuizQuestionData[];
  matchRoundsData: {
    itemIds: number[];
    leftIds: number[];
    rightIds: number[];
  }[];
  matchRoundIdx: number;
  matchedIds: number[];
  matchTotalPairs: number;
  currentIdx: number;
  score: number;
  combo: number;
  maxCombo: number;
  lives: number;
  correctCount: number;
  missedWordIds: number[];
  elapsedSeconds: number;
  savedAt: number;
}

function loadSavedQuizSnapshot(): SavedQuizSnapshot | null {
  try {
    const raw = localStorage.getItem(QUIZ_RESUME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedQuizSnapshot;
    if (parsed && parsed.version === 1) {
      const hasContent =
        parsed.mode === 'match'
          ? Array.isArray(parsed.matchRoundsData) && parsed.matchRoundsData.length > 0
          : Array.isArray(parsed.questionsData) && parsed.questionsData.length > 0;
      if (hasContent) return parsed;
    }
  } catch {}
  return null;
}

function persistSavedQuizSnapshot(snapshot: SavedQuizSnapshot | null): void {
  try {
    if (!snapshot) {
      localStorage.removeItem(QUIZ_RESUME_STORAGE_KEY);
    } else {
      localStorage.setItem(QUIZ_RESUME_STORAGE_KEY, JSON.stringify(snapshot));
    }
  } catch {}
}

function buildQuestionList(
  pool: WordItem[],
  allWords: WordItem[],
  mode: QuizMode,
  count: number,
  difficulty: QuizDifficulty = 'normal'
): QuizQuestion[] {
  const shuffledPool = shuffleArray(pool);
  const diffCfg = DIFFICULTY_CONFIG[difficulty];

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
  } else if (mode === 'handwriting') {
    const writable = shuffledPool.filter(w => {
      const clean = stripWordMarkup(w.word)
        .replace(/[～〜~]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return clean.length >= 2 && clean.length <= 22 && /^[a-zA-Z\s'-]+$/.test(clean);
    });
    if (writable.length >= 1) {
      candidates = writable;
    }
  }

  const limit =
    mode === 'survival' ? Math.min(candidates.length, 60) : Math.min(candidates.length, count);
  const selected = candidates.slice(0, limit);

  const isChoiceMode = CHOICE_BASED_MODES.includes(mode);
  const noneIndices = new Set<number>();
  if (isChoiceMode && selected.length > 0 && diffCfg.noneRatio > 0) {
    const targetNoneCount =
      selected.length >= 3
        ? Math.max(1, Math.round(selected.length * diffCfg.noneRatio))
        : selected.length === 2
        ? 1
        : Math.random() < diffCfg.noneRatio
        ? 1
        : 0;
    const shuffledIndices = shuffleArray(selected.map((_, idx) => idx));
    for (let i = 0; i < Math.min(targetNoneCount, shuffledIndices.length); i++) {
      noneIndices.add(shuffledIndices[i]);
    }
  }

  const isMeaningChoiceMode =
    mode === 'en_to_jp' || mode === 'listening' || mode === 'survival';

  return selected.map((target, qIdx) => {
    const isNoneCorrect = isChoiceMode && noneIndices.has(qIdx);
    const neededDistractors = isNoneCorrect ? 4 : 3;
    const distractorSource = allWords.length >= 10 ? allWords : pool;

    let distractors: WordItem[] = [];
    let optionLabelOverrides: Record<number, string> | undefined;

    if (isChoiceMode) {
      if (isMeaningChoiceMode) {
        const built = buildTrickyWordMeaningSelection(
          target,
          distractorSource,
          neededDistractors,
          difficulty,
          isNoneCorrect
        );
        distractors = built.distractors;
        optionLabelOverrides = built.optionLabelOverrides;
      } else {
        const built = buildTrickyWordEnglishSelection(
          target,
          distractorSource,
          mode as WordDistractorMode,
          neededDistractors,
          difficulty,
          isNoneCorrect
        );
        distractors = built.distractors;
        optionLabelOverrides = built.optionLabelOverrides;
      }
    }

    const options = !isChoiceMode
      ? []
      : isNoneCorrect
      ? shuffleArray(distractors)
      : shuffleArray([target, ...distractors]);

    const entries = parseWordEntries(target);
    let entryWithEx =
      entries.find(
        e =>
          e.exampleEn &&
          e.exampleEn.trim().length > 4 &&
          buildBlankedExample(e.exampleEn, target.word) !== stripWordMarkup(e.exampleEn)
      ) ||
      entries.find(e => e.exampleEn) ||
      entries[0];
    let orderedWords: string[] | undefined;
    let sentencePunctuation: string | undefined;
    let extraDistractorWord: string | undefined;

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
        extraDistractorWord = pickSimilarExtraWordForSentence(orderedWords, target, distractorSource);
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
      optionLabelOverrides,
      isNoneCorrect,
      blankedSentence,
      exampleSentenceEn,
      jpHint,
      primaryMeaning: pickPrimaryMeaningDisplay(target),
      orderedWords,
      sentencePunctuation,
      extraDistractorWord,
    };
  });
}

function buildMatchRounds(pool: WordItem[], targetCount: number): MatchPairRound[] {
  const desiredTotal = Math.min(pool.length, Math.max(6, targetCount));
  let remaining = shuffleArray(pool);
  const rounds: MatchPairRound[] = [];
  let pickedCount = 0;

  while (remaining.length >= 2 && pickedCount < desiredTotal) {
    const chunkSize = Math.min(6, remaining.length);
    const seed = remaining[0];
    const rest = remaining.slice(1);
    const trickyPartners =
      chunkSize > 1
        ? pickTrickyWordDistractors(
            seed,
            remaining,
            'en_to_jp',
            chunkSize - 1,
            'hard'
          )
        : [];
    const chunkSet = new Set<number>([seed.id, ...trickyPartners.map(p => p.id)]);
    const chunk = [seed, ...trickyPartners];
    if (chunk.length < chunkSize) {
      for (const candidate of rest) {
        if (chunk.length >= chunkSize) break;
        if (!chunkSet.has(candidate.id)) {
          chunkSet.add(candidate.id);
          chunk.push(candidate);
        }
      }
    }
    remaining = remaining.filter(w => !chunkSet.has(w.id));
    pickedCount += chunk.length;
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
  isExtra?: boolean;
}

export const QuizScreen: React.FC<QuizScreenProps> = ({
  words: leapWords,
  idioms = [],
  syntaxItems = [],
  grammarItems = [],
  initialDataset = 'words',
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
  initialCustomListId,
  onOpenMenu,
}) => {
  const [dataset, setDataset] = useState<StudyDataset>(initialDataset);
  const isIdiom = dataset === 'idioms';
  const isSyntax = dataset === 'syntax';
  const words = isSyntax ? syntaxItems : isIdiom ? idioms : leapWords;
  const activeParts = useMemo(
    () => getPartsForDataset(dataset, words.length > 0 ? Math.max(...words.map(w => w.id)) : undefined),
    [dataset, words]
  );
  const unitLabel = isSyntax ? '構文' : isIdiom ? '熟語' : '語';
  const itemLabel = isSyntax ? '英語構文' : isIdiom ? '英熟語' : '英単語';

  const [customLists, setCustomLists] = useState<CustomWordList[]>(() => getCustomWordLists(initialDataset));
  const [selectedCustomListId, setSelectedCustomListId] = useState<string>(
    initialCustomListId || customLists[0]?.id || ''
  );
  const [stage, setStage] = useState<'setup' | 'playing' | 'result'>('setup');
  const [mode, setMode] = useState<QuizMode>('flashcard');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('normal');
  const [rangePreset, setRangePreset] = useState<RangePresetType>(
    initialCustomListId ? 'custom_list' : 'current'
  );
  const [customStartInput, setCustomStartInput] = useState<string>(
    String(initialRangeStart ?? (initialDataset === 'words' ? settings.rangeStart : 1))
  );
  const [customEndInput, setCustomEndInput] = useState<string>(
    String(
      initialRangeEnd ??
        (initialDataset === 'syntax'
          ? Math.min(50, Math.max(1, syntaxItems.length))
          : initialDataset === 'idioms'
          ? Math.min(100, Math.max(1, idioms.length))
          : settings.rangeEnd)
    )
  );
  const [onlyUnmemorized, setOnlyUnmemorized] = useState<boolean>(
    initialOnlyUnmemorized ?? settings.onlyUnmemorized ?? false
  );
  const [questionCount, setQuestionCount] = useState<number>(10);

  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks(initialDataset));
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords(initialDataset));
  const [vague, setVague] = useState<Set<number>>(() => getVagueWords(initialDataset));
  const [missCounts, setMissCounts] = useState<Record<number, number>>(() => getWordMissCounts(initialDataset));
  const [wordCorrectCounts, setWordCorrectCounts] = useState<Record<number, number>>(() =>
    getWordCorrectCounts(initialDataset)
  );
  const [priorities, setPriorities] = useState<Record<number, WordPriority>>(() =>
    getWordPriorities(initialDataset)
  );
  const [isSetupRangeExpanded, setIsSetupRangeExpanded] = useState<boolean>(false);
  const [isSetupOptionsExpanded, setIsSetupOptionsExpanded] = useState<boolean>(false);
  const [isExplanationOpen, setIsExplanationOpen] = useState<boolean>(false);
  const [bestScore, setBestScore] = useState<number>(() => getUserProfile().quizBestScore || 0);
  const [savedResume, setSavedResume] = useState<SavedQuizSnapshot | null>(() =>
    loadSavedQuizSnapshot()
  );
  const [lastWrongInfo, setLastWrongInfo] = useState<WrongWordsQueueInfo | null>(() =>
    initialDataset === 'syntax'
      ? getLastWrongSyntaxInfo()
      : initialDataset === 'idioms'
      ? getLastWrongIdiomsInfo()
      : getLastWrongWordsInfo()
  );

  const handleSwitchDataset = useCallback((next: StudyDataset) => {
    if (next === dataset) return;
    setDataset(next);
    const nextLists = getCustomWordLists(next);
    setCustomLists(nextLists);
    setSelectedCustomListId(nextLists[0]?.id || '');
    setBookmarks(new Set(getWordBookmarks(next)));
    setMastered(new Set(getMasteredWords(next)));
    setVague(new Set(getVagueWords(next)));
    setMissCounts({ ...getWordMissCounts(next) });
    setWordCorrectCounts({ ...getWordCorrectCounts(next) });
    setPriorities({ ...getWordPriorities(next) });
    setLastWrongInfo(
      next === 'syntax'
        ? getLastWrongSyntaxInfo()
        : next === 'idioms'
        ? getLastWrongIdiomsInfo()
        : getLastWrongWordsInfo()
    );
    setRangePreset('all');
    const pool = next === 'syntax' ? syntaxItems : next === 'idioms' ? idioms : leapWords;
    const poolLen = Math.max(1, pool.length);
    setCustomStartInput('1');
    setCustomEndInput(String(Math.min(next === 'syntax' ? 50 : 100, poolLen)));
  }, [dataset, idioms, syntaxItems, leapWords]);

  // Celebrations & unmistakable ○/× feedback overlay
  const [arcadeParticles, setArcadeParticles] = useState<ConfettiParticle[]>([]);
  const [comboNotifs, setComboNotifs] = useState<ComboNotification[]>([]);
  const [verdictFlash, setVerdictFlash] = useState<VerdictFlashEvent | null>(null);
  const arcadeUidRef = useRef<number>(1);
  const verdictTimerRef = useRef<number | null>(null);
  const missedIdsRef = useRef<Set<number>>(new Set());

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
  const [autoMasteredWordId, setAutoMasteredWordId] = useState<number | null>(null);

  // 4-line handwriting practice quest states (self-check mode)
  const quizPenSettings = useMemo<PenSettings>(() => {
    const saved = loadPenSettings();
    return {
      ...DEFAULT_PEN_SETTINGS,
      tool: 'ballpoint',
      colorId: 'black',
      width: 3,
      showGhostGuide: false,
      showCharGuides: false,
      rulingSpacing: 'normal',
      palmRejection: saved.palmRejection,
      stylusDetected: saved.stylusDetected,
    };
  }, []);
  const hwVocabPool = useMemo(
    () => ({ words: leapWords, idioms, syntaxItems, grammarItems }),
    [leapWords, idioms, syntaxItems, grammarItems]
  );
  const [hwBoxStrokes, setHwBoxStrokes] = useState<HandwritingStroke[][]>([]);
  const [hwBoxVerdicts, setHwBoxVerdicts] = useState<Array<'correct' | 'wrong' | null>>([]);
  const [hwJudgedLetters, setHwJudgedLetters] = useState<string[] | null>(null);
  const [hwSubmitted, setHwSubmitted] = useState<boolean>(false);
  const [hwIsJudging, setHwIsJudging] = useState<boolean>(false);
  const hwBoxHeightRef = useRef<number>(74);
  const hwBoxStrokesRef = useRef<HandwritingStroke[][]>([]);
  hwBoxStrokesRef.current = hwBoxStrokes;
  const hwSubmittedRef = useRef<boolean>(false);
  hwSubmittedRef.current = hwSubmitted;

  // 3D Flashcard state
  const [isCardFlipped, setIsCardFlipped] = useState(false);

  // Word Scramble states
  const [scrambleBank, setScrambleBank] = useState<ScrambleTile[]>([]);
  const [scrambleChosen, setScrambleChosen] = useState<ScrambleTile[]>([]);
  const [scrambleSubmitted, setScrambleSubmitted] = useState(false);

  // Example Sentence Word-Ordering states
  const [sentenceExtraWordMode, setSentenceExtraWordMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SENTENCE_EXTRA_WORD_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [sentenceBank, setSentenceBank] = useState<SentenceWordTile[]>([]);
  const [sentenceChosen, setSentenceChosen] = useState<SentenceWordTile[]>([]);
  const [sentenceSubmitted, setSentenceSubmitted] = useState(false);
  const [draggedTileUid, setDraggedTileUid] = useState<number | null>(null);

  const handleDragStart = (tile: SentenceWordTile) => {
    setDraggedTileUid(tile.uid);
  };

  const handleDropToChosen = (e: React.DragEvent) => {
    e.preventDefault();
    if (draggedTileUid === null || sentenceSubmitted) return;
    const tileFromBank = sentenceBank.find(t => t.uid === draggedTileUid);
    if (tileFromBank) {
      handlePickSentenceTile(tileFromBank);
    }
    setDraggedTileUid(null);
  };

  const handleDropToBank = (e: React.DragEvent) => {
    e.preventDefault();
    if (draggedTileUid === null || sentenceSubmitted) return;
    const tileFromChosen = sentenceChosen.find(t => t.uid === draggedTileUid);
    if (tileFromChosen) {
      handleUnpickSentenceTile(tileFromChosen);
    }
    setDraggedTileUid(null);
  };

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

  const refreshWordStates = useCallback(() => {
    setMastered(new Set(getMasteredWords(dataset)));
    setVague(new Set(getVagueWords(dataset)));
    setMissCounts({ ...getWordMissCounts(dataset) });
    setWordCorrectCounts({ ...getWordCorrectCounts(dataset) });
    setPriorities({ ...getWordPriorities(dataset) });
    onMasteryChanged();
  }, [onMasteryChanged, dataset]);

  const handleChangeWordPriority = useCallback((id: number, priority: WordPriority) => {
    setWordPriority(id, priority, dataset);
    setPriorities(getWordPriorities(dataset));
  }, [dataset]);

  const getStatusForWord = useCallback(
    (id: number): WordStatus => {
      if (mastered.has(id)) return 'mastered';
      if (vague.has(id)) return 'vague';
      return 'unmemorized';
    },
    [mastered, vague]
  );

  const weakWords = useMemo(() => {
    return getWeakWords(words, undefined, dataset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, mastered, vague, missCounts, dataset]);

  const showVerdictFlash = useCallback((kind: 'correct' | 'wrong', label: string) => {
    const id = arcadeUidRef.current++;
    if (verdictTimerRef.current !== null) {
      window.clearTimeout(verdictTimerRef.current);
    }
    setVerdictFlash({ id, kind, label });
    verdictTimerRef.current = window.setTimeout(() => {
      setVerdictFlash(prev => (prev?.id === id ? null : prev));
    }, 950);
  }, []);

  useEffect(() => {
    return () => {
      if (verdictTimerRef.current !== null) {
        window.clearTimeout(verdictTimerRef.current);
      }
    };
  }, []);

  const triggerArcadeCelebration = useCallback(
    (nextCombo: number, originX?: number, originY?: number) => {
      const cx =
        originX && originX > 0
          ? originX
          : typeof window !== 'undefined'
          ? window.innerWidth * 0.5
          : 400;
      const cy =
        originY && originY > 0
          ? originY
          : typeof window !== 'undefined'
          ? window.innerHeight * 0.45
          : 300;

      // Larger, unmistakable confetti burst
      const count = nextCombo >= 5 ? 60 : nextCombo >= 3 ? 46 : 34;
      const newParticles: ConfettiParticle[] = [];
      for (let i = 0; i < count; i++) {
        newParticles.push({
          id: arcadeUidRef.current++,
          x: cx,
          y: cy,
          color: ARCADE_CONFETTI_COLORS[i % ARCADE_CONFETTI_COLORS.length],
          angle: (360 / count) * i + (Math.random() - 0.5) * 18,
          distance: 115 + Math.random() * (nextCombo >= 3 ? 280 : 210),
        });
      }

      // Secondary center burst so celebration feels huge on wide tablets/desktops
      const centerX = typeof window !== 'undefined' ? window.innerWidth * 0.5 : cx;
      const centerY = typeof window !== 'undefined' ? window.innerHeight * 0.5 : cy;
      if (Math.hypot(cx - centerX, cy - centerY) > 140) {
        for (let i = 0; i < 18; i++) {
          newParticles.push({
            id: arcadeUidRef.current++,
            x: centerX,
            y: centerY,
            color: ARCADE_CONFETTI_COLORS[i % ARCADE_CONFETTI_COLORS.length],
            angle: (360 / 18) * i + Math.random() * 14,
            distance: 130 + Math.random() * 190,
          });
        }
      }

      setArcadeParticles(prev => [...prev.slice(-80), ...newParticles]);
      showVerdictFlash(
        'correct',
        nextCombo >= 5 ? `${nextCombo}連続！` : nextCombo >= 2 ? `${nextCombo}連続！` : '正解！'
      );

      if (nextCombo >= 2) {
        const notifId = arcadeUidRef.current++;
        const newNotif: ComboNotification = {
          id: notifId,
          x: centerX,
          y: Math.max(88, centerY - 118),
          text: nextCombo >= 5 ? `FEVER ${nextCombo}x!` : `${nextCombo}x COMBO!`,
        };
        setComboNotifs(prev => [...prev.slice(-4), newNotif]);
        window.setTimeout(() => {
          setComboNotifs(prev => prev.filter(n => n.id !== notifId));
        }, 1250);
      }

      const pIds = new Set(newParticles.map(p => p.id));
      window.setTimeout(() => {
        setArcadeParticles(prev => prev.filter(p => !pIds.has(p.id)));
      }, 1150);
    },
    [showVerdictFlash]
  );

  const triggerWrongFeedback = useCallback(() => {
    showVerdictFlash('wrong', '不正解');
  }, [showVerdictFlash]);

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

  const applyPresetRange = (presetId: RangePresetType) => {
    setRangePreset(presetId);
    if (presetId === 'current') {
      setCustomStartInput(String(effectiveStart));
      setCustomEndInput(String(effectiveEnd));
    } else if (presetId === 'all') {
      setCustomStartInput('1');
      setCustomEndInput(String(words.length));
    } else {
      const part = activeParts.find(p => p.id === presetId);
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

  const lastWrongWords = useMemo(() => {
    if (!lastWrongInfo || lastWrongInfo.wordIds.length === 0) return [];
    const wordMap = new Map(words.map(w => [w.id, w]));
    return lastWrongInfo.wordIds
      .map(id => wordMap.get(id))
      .filter((w): w is WordItem => Boolean(w));
  }, [lastWrongInfo, words]);

  const baseRangePool = useMemo(() => {
    switch (rangePreset) {
      case 'current':
        return words.filter(w => w.id >= effectiveStart && w.id <= effectiveEnd);
      case 'custom':
        return words.filter(w => w.id >= parsedCustomRange.start && w.id <= parsedCustomRange.end);
      case 'bookmarked':
        return words.filter(w => bookmarks.has(w.id));
      case 'weak':
        return weakWords;
      case 'last_wrong':
        return lastWrongWords;
      case 'custom_list': {
        const list = customLists.find(l => l.id === selectedCustomListId);
        if (!list) return [];
        const idSet = new Set(list.wordIds);
        return words.filter(w => idSet.has(w.id));
      }
      case 'all':
        return words;
      default: {
        const matchedPart = activeParts.find(p => p.id === rangePreset);
        if (matchedPart) {
          return words.filter(w => w.id >= matchedPart.start && w.id <= matchedPart.end);
        }
        return words;
      }
    }
  }, [
    words,
    activeParts,
    rangePreset,
    effectiveStart,
    effectiveEnd,
    parsedCustomRange,
    bookmarks,
    weakWords,
    lastWrongWords,
    customLists,
    selectedCustomListId,
  ]);

  const unmemorizedCountInPool = useMemo(
    () => baseRangePool.filter(w => !mastered.has(w.id)).length,
    [baseRangePool, mastered]
  );

  const activePool = useMemo(() => {
    if (onlyUnmemorized && rangePreset !== 'weak') {
      return baseRangePool.filter(w => !mastered.has(w.id));
    }
    return baseRangePool;
  }, [baseRangePool, onlyUnmemorized, rangePreset, mastered]);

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

  const setupSentenceOrderForQuestion = useCallback(
    (orderedTokens?: string[], extraWord?: string, includeExtraOverride?: boolean) => {
      const tokens = orderedTokens && orderedTokens.length > 0 ? orderedTokens : [];
      const tiles: SentenceWordTile[] = tokens.map((word, idx) => ({
        uid: idx,
        word,
        isExtra: false,
      }));
      const useExtra = includeExtraOverride ?? sentenceExtraWordMode;
      if (useExtra && extraWord && tokens.length > 0) {
        tiles.push({
          uid: tokens.length,
          word: extraWord,
          isExtra: true,
        });
      }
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
    },
    [sentenceExtraWordMode]
  );

  const buildSnapshotFromState = useCallback((): SavedQuizSnapshot | null => {
    if (stage !== 'playing') return null;
    if (mode === 'match' && matchRounds.length === 0) return null;
    if (mode !== 'match' && questions.length === 0) return null;

    const elapsedSeconds = Math.max(0, Math.round((Date.now() - quizStartTimeRef.current) / 1000));
    return {
      version: 1,
      dataset,
      mode,
      difficulty,
      rangePreset,
      questionCount,
      onlyUnmemorized,
      sentenceExtraWordMode,
      questionsData: questions.map(q => ({
        targetId: q.target.id,
        optionIds: q.options.map(o => o.id),
        optionLabelOverrides: q.optionLabelOverrides,
        isNoneCorrect: q.isNoneCorrect,
        blankedSentence: q.blankedSentence,
        exampleSentenceEn: q.exampleSentenceEn,
        jpHint: q.jpHint,
        primaryMeaning: q.primaryMeaning,
        orderedWords: q.orderedWords,
        sentencePunctuation: q.sentencePunctuation,
        extraDistractorWord: q.extraDistractorWord,
      })),
      matchRoundsData: matchRounds.map(r => ({
        itemIds: r.items.map(i => i.id),
        leftIds: r.leftWords.map(i => i.id),
        rightIds: r.rightMeanings.map(i => i.id),
      })),
      matchRoundIdx,
      matchedIds: Array.from(matchedIds),
      matchTotalPairs,
      currentIdx,
      score,
      combo,
      maxCombo,
      lives,
      correctCount,
      missedWordIds: missedWords.map(w => w.id),
      elapsedSeconds,
      savedAt: Date.now(),
    };
  }, [
    stage,
    dataset,
    mode,
    difficulty,
    rangePreset,
    questionCount,
    onlyUnmemorized,
    sentenceExtraWordMode,
    questions,
    matchRounds,
    matchRoundIdx,
    matchedIds,
    matchTotalPairs,
    currentIdx,
    score,
    combo,
    maxCombo,
    lives,
    correctCount,
    missedWords,
  ]);

  // Auto-save snapshot while actively playing so closing/reloading never loses progress
  useEffect(() => {
    if (stage !== 'playing') return;
    const snap = buildSnapshotFromState();
    if (snap) {
      persistSavedQuizSnapshot(snap);
      setSavedResume(snap);
    }
  }, [stage, buildSnapshotFromState]);

  const handlePauseAndExitToSetup = () => {
    const snap = buildSnapshotFromState();
    if (snap) {
      persistSavedQuizSnapshot(snap);
      setSavedResume(snap);
    }
    setStage('setup');
  };

  const handleDiscardSavedQuiz = () => {
    persistSavedQuizSnapshot(null);
    setSavedResume(null);
  };

  const handleResumeSavedQuiz = () => {
    if (!savedResume) return;
    const snapDs: StudyDataset = savedResume.dataset || 'words';
    const snapPool = snapDs === 'syntax' ? syntaxItems : snapDs === 'idioms' ? idioms : leapWords;
    if (snapDs !== dataset) {
      setDataset(snapDs);
      setCustomLists(getCustomWordLists(snapDs));
      setBookmarks(new Set(getWordBookmarks(snapDs)));
      setMastered(new Set(getMasteredWords(snapDs)));
      setVague(new Set(getVagueWords(snapDs)));
      setMissCounts({ ...getWordMissCounts(snapDs) });
      setWordCorrectCounts({ ...getWordCorrectCounts(snapDs) });
      setPriorities({ ...getWordPriorities(snapDs) });
      setLastWrongInfo(
        snapDs === 'syntax'
          ? getLastWrongSyntaxInfo()
          : snapDs === 'idioms'
          ? getLastWrongIdiomsInfo()
          : getLastWrongWordsInfo()
      );
    }
    const wordMap = new Map(snapPool.map(w => [w.id, w]));

    setMode(savedResume.mode);
    setDifficulty(savedResume.difficulty);
    setRangePreset(savedResume.rangePreset);
    setQuestionCount(savedResume.questionCount);
    setOnlyUnmemorized(savedResume.onlyUnmemorized);
    const restoredExtraMode =
      typeof savedResume.sentenceExtraWordMode === 'boolean'
        ? savedResume.sentenceExtraWordMode
        : sentenceExtraWordMode;
    setSentenceExtraWordMode(restoredExtraMode);
    setCurrentIdx(savedResume.currentIdx);
    setScore(savedResume.score);
    setCombo(savedResume.combo);
    setMaxCombo(savedResume.maxCombo);
    setLives(savedResume.lives);
    setCorrectCount(savedResume.correctCount);
    const restoredMissed = savedResume.missedWordIds
      .map(id => wordMap.get(id))
      .filter((w): w is WordItem => Boolean(w));
    missedIdsRef.current = new Set(restoredMissed.map(w => w.id));
    setMissedWords(restoredMissed);
    setSelectedChoiceKey(null);
    setSpellingInput('');
    setSpellingSubmitted(false);
    setHwBoxStrokes([]);
    setHwBoxVerdicts([]);
    setHwJudgedLetters(null);
    setHwSubmitted(false);
    setHwIsJudging(false);
    setIsCorrectAnswer(null);
    setAutoMasteredWordId(null);
    setIsCardFlipped(false);
    setIsExplanationOpen(false);
    quizStartTimeRef.current = Date.now() - (savedResume.elapsedSeconds || 0) * 1000;

    if (savedResume.mode === 'match') {
      const rounds: MatchPairRound[] = savedResume.matchRoundsData
        .map(r => ({
          items: r.itemIds.map(id => wordMap.get(id)).filter((w): w is WordItem => Boolean(w)),
          leftWords: r.leftIds.map(id => wordMap.get(id)).filter((w): w is WordItem => Boolean(w)),
          rightMeanings: r.rightIds.map(id => wordMap.get(id)).filter((w): w is WordItem => Boolean(w)),
        }))
        .filter(r => r.items.length >= 2);
      if (rounds.length === 0) {
        handleDiscardSavedQuiz();
        return;
      }
      setMatchRounds(rounds);
      setMatchRoundIdx(Math.min(savedResume.matchRoundIdx, rounds.length - 1));
      setMatchedIds(new Set(savedResume.matchedIds));
      setMatchTotalPairs(savedResume.matchTotalPairs);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setWrongFlashPair(null);
      setStage('playing');
      return;
    }

    const restoredQuestions: QuizQuestion[] = savedResume.questionsData
      .map(qd => {
        const target = wordMap.get(qd.targetId);
        if (!target) return null;
        const options = qd.optionIds
          .map(id => wordMap.get(id))
          .filter((w): w is WordItem => Boolean(w));
        const extraDistractorWord =
          qd.extraDistractorWord ||
          (qd.orderedWords && qd.orderedWords.length > 0
            ? pickSimilarExtraWordForSentence(qd.orderedWords, target, snapPool)
            : undefined);
        return {
          target,
          options,
          optionLabelOverrides: qd.optionLabelOverrides,
          isNoneCorrect: qd.isNoneCorrect,
          blankedSentence: qd.blankedSentence,
          exampleSentenceEn: qd.exampleSentenceEn,
          jpHint: qd.jpHint,
          primaryMeaning: qd.primaryMeaning,
          orderedWords: qd.orderedWords,
          sentencePunctuation: qd.sentencePunctuation,
          extraDistractorWord,
        } as QuizQuestion;
      })
      .filter((q): q is QuizQuestion => Boolean(q));

    if (restoredQuestions.length === 0) {
      handleDiscardSavedQuiz();
      return;
    }

    const safeIdx = Math.min(savedResume.currentIdx, restoredQuestions.length - 1);
    setQuestions(restoredQuestions);
    setCurrentIdx(safeIdx);
    setStage('playing');

    const activeQ = restoredQuestions[safeIdx];
    if (activeQ) {
      if (savedResume.mode === 'scramble') {
        setupScrambleForWord(activeQ.target.word);
      } else if (savedResume.mode === 'sentence_order') {
        setupSentenceOrderForQuestion(
          activeQ.orderedWords,
          activeQ.extraDistractorWord,
          restoredExtraMode
        );
      } else if (
        savedResume.mode === 'en_to_jp' ||
        savedResume.mode === 'survival' ||
        savedResume.mode === 'listening' ||
        savedResume.mode === 'flashcard'
      ) {
        speakWord(activeQ.target.word);
      }
    }
  };

  const startQuiz = (customPool?: WordItem[], modeOverride?: QuizMode) => {
    const pool = customPool && customPool.length > 0 ? customPool : activePool;
    if (pool.length === 0) return;

    const requestedMode = modeOverride ?? mode;
    // Match mode needs at least 2 words to build a pair round
    const effectiveMode: QuizMode =
      requestedMode === 'match' && pool.length < 2 ? 'en_to_jp' : requestedMode;
    if (effectiveMode !== mode) {
      setMode(effectiveMode);
    }

    persistSavedQuizSnapshot(null);
    setSavedResume(null);
    missedIdsRef.current = new Set();

    const diffCfg = DIFFICULTY_CONFIG[difficulty];
    setCurrentIdx(0);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setLives(diffCfg.survivalLives);
    setCorrectCount(0);
    setMissedWords([]);
    setSelectedChoiceKey(null);
    setSpellingInput('');
    setSpellingSubmitted(false);
    setHwBoxStrokes([]);
    setHwBoxVerdicts([]);
    setHwJudgedLetters(null);
    setHwSubmitted(false);
    setHwIsJudging(false);
    setSentenceChosen([]);
    setSentenceBank([]);
    setSentenceSubmitted(false);
    setIsCorrectAnswer(null);
    setIsCardFlipped(false);
    setIsExplanationOpen(false);
    quizStartTimeRef.current = Date.now();

    if (effectiveMode === 'match') {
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

    const list = buildQuestionList(pool, words, effectiveMode, questionCount, difficulty);
    setQuestions(list);
    setStage('playing');

    if (list[0]) {
      if (effectiveMode === 'scramble') {
        setupScrambleForWord(list[0].target.word);
      } else if (effectiveMode === 'sentence_order') {
        setupSentenceOrderForQuestion(list[0].orderedWords, list[0].extraDistractorWord);
      } else if (
        effectiveMode === 'en_to_jp' ||
        effectiveMode === 'survival' ||
        effectiveMode === 'listening' ||
        effectiveMode === 'flashcard'
      ) {
        speakWord(list[0].target.word);
      }
    }
  };

  const currentQuestion = questions[currentIdx];

  const handleToggleSentenceExtraWord = useCallback(() => {
    setSentenceExtraWordMode(prev => {
      const next = !prev;
      try {
        localStorage.setItem(SENTENCE_EXTRA_WORD_STORAGE_KEY, String(next));
      } catch {}
      if (
        stage === 'playing' &&
        mode === 'sentence_order' &&
        !sentenceSubmitted &&
        currentQuestion?.orderedWords
      ) {
        const extra =
          currentQuestion.extraDistractorWord ||
          pickSimilarExtraWordForSentence(currentQuestion.orderedWords, currentQuestion.target, words);
        setupSentenceOrderForQuestion(currentQuestion.orderedWords, extra, next);
      }
      return next;
    });
  }, [stage, mode, sentenceSubmitted, currentQuestion, words, setupSentenceOrderForQuestion]);

  useEffect(() => {
    if (stage === 'playing' && mode === 'spelling' && !spellingSubmitted) {
      spellingInputRef.current?.focus();
    }
  }, [stage, mode, currentIdx, spellingSubmitted]);

  const finishQuiz = useCallback(
    (finalScore: number, practicedCount: number) => {
      persistSavedQuizSnapshot(null);
      setSavedResume(null);

      const wrongIds = Array.from(missedIdsRef.current);
      if (wrongIds.length > 0) {
        const saved = isSyntax
          ? saveLastWrongSyntax(wrongIds, '構文クエスト')
          : isIdiom
          ? saveLastWrongIdioms(wrongIds, '英熟語クエスト')
          : saveLastWrongWords(wrongIds, '単語クエスト');
        setLastWrongInfo(saved);
      } else if (rangePreset === 'last_wrong') {
        if (isSyntax) clearLastWrongSyntax();
        else if (isIdiom) clearLastWrongIdioms();
        else clearLastWrongWords();
        setLastWrongInfo(null);
      }

      const elapsedSeconds = Math.max(5, Math.round((Date.now() - quizStartTimeRef.current) / 1000));
      const updated = recordQuizResult({
        score: finalScore,
        wordsPracticed: practicedCount,
        durationSeconds: elapsedSeconds,
      });
      setBestScore(updated.quizBestScore || 0);
      onQuizComplete();
      if (!isIdiom && !isSyntax) autoSyncLeaderboardToSheet();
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
    [onQuizComplete, rangePreset, settings.soundVolume, isIdiom, isSyntax]
  );

  const recordWordMiss = useCallback(
    (word: WordItem) => {
      missedIdsRef.current.add(word.id);
      incrementWordMissCount(word.id, dataset);
      refreshWordStates();
      setMissedWords(prev => (prev.some(w => w.id === word.id) ? prev : [...prev, word]));
      triggerWrongFeedback();
    },
    [refreshWordStates, dataset, triggerWrongFeedback]
  );

  // Handlers for 5-choice modes ('NONE' or option.id)
  const handleAnswerMultipleChoice = (
    choiceKey: string,
    e?: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (!currentQuestion || selectedChoiceKey !== null) return;
    setSelectedChoiceKey(choiceKey);

    const isRight = currentQuestion.isNoneCorrect
      ? choiceKey === 'NONE'
      : choiceKey === String(currentQuestion.target.id);
    setIsCorrectAnswer(isRight);

    if (isRight) {
      const { autoMastered } = incrementWordCorrectWithAutoMaster(currentQuestion.target.id, dataset);
      if (autoMastered) {
        setAutoMasteredWordId(currentQuestion.target.id);
      }
      refreshWordStates();
      const nextCombo = combo + 1;
      const earned = Math.round((100 + nextCombo * 20) * DIFFICULTY_CONFIG[difficulty].scoreMult);
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
      triggerArcadeCelebration(nextCombo, e?.clientX, e?.clientY);
    } else {
      setCombo(0);
      recordWordMiss(currentQuestion.target);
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
      const { autoMastered } = incrementWordCorrectWithAutoMaster(currentQuestion.target.id, dataset);
      if (autoMastered) {
        setAutoMasteredWordId(currentQuestion.target.id);
      }
      refreshWordStates();
      const nextCombo = combo + 1;
      const earned = Math.round((150 + nextCombo * 25) * DIFFICULTY_CONFIG[difficulty].scoreMult);
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
      speakWord(currentQuestion.target.word);
      const rect = spellingInputRef.current?.getBoundingClientRect();
      triggerArcadeCelebration(
        nextCombo,
        rect ? rect.left + rect.width / 2 : undefined,
        rect ? rect.top : undefined
      );
    } else {
      setCombo(0);
      recordWordMiss(currentQuestion.target);
      playQuizSound('wrong', settings.soundVolume);
    }
  };

  const getHwTargetClean = (q: QuizQuestion) =>
    stripWordMarkup(q.target.word)
      .replace(/[～〜~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const handleHandwritingJudge = useCallback(
    (e?: React.MouseEvent<HTMLButtonElement>) => {
      if (!currentQuestion || hwSubmittedRef.current) return;
      const targetClean = getHwTargetClean(currentQuestion);
      const { boxCount, targetLetters } = buildCharBoxLayout(targetClean);
      const currentBoxes = hwBoxStrokesRef.current;
      const hasAnyStroke = currentBoxes.some(b => b && b.length > 0);
      if (boxCount === 0 || !hasAnyStroke) return;

      hwSubmittedRef.current = true;
      setHwIsJudging(true);
      const btnRect = e?.currentTarget?.getBoundingClientRect();

      try {
        const row = buildBoxRowGeometry(hwBoxHeightRef.current || 74);
        const boxPredictions: Array<Array<{ letter: string; prob: number; score: number }>> = [];
        const hasFilled: boolean[] = [];

        for (let i = 0; i < boxCount; i++) {
          const strokes = currentBoxes[i] ?? [];
          if (strokes.length === 0) {
            hasFilled.push(false);
            boxPredictions.push([{ letter: '?', prob: 1, score: 0 }]);
            continue;
          }
          hasFilled.push(true);
          // Blind single-character classification (NEVER receives target letter!)
          const res = recognizeSingleCharacter(strokes, row);
          if (res && res.predictions.length > 0) {
            boxPredictions.push(res.predictions);
          } else {
            boxPredictions.push([{ letter: '?', prob: 1, score: 0 }]);
          }
        }

        // Blind full-vocabulary length-exact probability decoding (NEVER receives target answer!)
        const vocabIndex = getOrBuildVocabIndex(hwVocabPool);
        const decoded = decodeCharBoxesWithVocab(boxPredictions, vocabIndex);

        const verdicts: Array<'correct' | 'wrong'> = targetLetters.map((tgt, i) => {
          if (!hasFilled[i]) return 'wrong';
          const pred = decoded.letters[i] ?? '?';
          return pred.toLowerCase() === tgt.toLowerCase() ? 'correct' : 'wrong';
        });
        const isRight = verdicts.every(v => v === 'correct');

        setHwBoxVerdicts(verdicts);
        setHwJudgedLetters(decoded.letters.map((ch, i) => (hasFilled[i] ? ch : '_')));
        setHwSubmitted(true);
        speakWord(currentQuestion.target.word);

        setIsCorrectAnswer(isRight);
        if (isRight) {
          const { autoMastered } = incrementWordCorrectWithAutoMaster(currentQuestion.target.id, dataset);
          if (autoMastered) {
            setAutoMasteredWordId(currentQuestion.target.id);
          }
          refreshWordStates();
          const nextCombo = combo + 1;
          const earned = Math.round((150 + nextCombo * 20) * DIFFICULTY_CONFIG[difficulty].scoreMult);
          setCombo(nextCombo);
          setMaxCombo(prev => Math.max(prev, nextCombo));
          setScore(prev => prev + earned);
          setCorrectCount(prev => prev + 1);
          playQuizSound('correct', settings.soundVolume);
          triggerArcadeCelebration(
            nextCombo,
            btnRect ? btnRect.left + btnRect.width / 2 : undefined,
            btnRect ? btnRect.top : undefined
          );
        } else {
          setCombo(0);
          recordWordMiss(currentQuestion.target);
          playQuizSound('wrong', settings.soundVolume);
        }
      } finally {
        setHwIsJudging(false);
      }
    },
    [
      currentQuestion,
      hwVocabPool,
      dataset,
      refreshWordStates,
      combo,
      difficulty,
      settings.soundVolume,
      triggerArcadeCelebration,
      recordWordMiss,
    ]
  );

  const handleHandwritingRevealAnswer = () => {
    if (!currentQuestion || hwSubmitted) return;
    setHwSubmitted(true);
    speakWord(currentQuestion.target.word);
  };

  const handleHandwritingMarkCorrect = (e?: React.MouseEvent<HTMLButtonElement>) => {
    if (!currentQuestion || !hwSubmitted || isCorrectAnswer === true) return;
    const { autoMastered } = incrementWordCorrectWithAutoMaster(currentQuestion.target.id, dataset);
    if (autoMastered) {
      setAutoMasteredWordId(currentQuestion.target.id);
    }
    missedIdsRef.current.delete(currentQuestion.target.id);
    setMissedWords(prev => prev.filter(w => w.id !== currentQuestion.target.id));
    refreshWordStates();
    const nextCombo = combo + 1;
    const earned = Math.round((150 + nextCombo * 20) * DIFFICULTY_CONFIG[difficulty].scoreMult);
    setCombo(nextCombo);
    setMaxCombo(prev => Math.max(prev, nextCombo));
    setScore(prev => prev + earned);
    setCorrectCount(prev => prev + 1);
    setIsCorrectAnswer(true);
    playQuizSound('correct', settings.soundVolume);
    triggerArcadeCelebration(nextCombo, e?.clientX, e?.clientY);
  };

  const handleHandwritingMarkWrong = () => {
    if (!currentQuestion || !hwSubmitted || isCorrectAnswer === false) return;
    setCombo(0);
    recordWordMiss(currentQuestion.target);
    setIsCorrectAnswer(false);
    playQuizSound('wrong', settings.soundVolume);
  };

  const handleHandwritingRetry = () => {
    if (!currentQuestion) return;
    hwSubmittedRef.current = false;
    setHwBoxStrokes([]);
    setHwBoxVerdicts([]);
    setHwJudgedLetters(null);
    setHwSubmitted(false);
    setHwIsJudging(false);
    setIsCorrectAnswer(null);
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

  const handleCheckScramble = (e?: React.MouseEvent<HTMLButtonElement>) => {
    if (!currentQuestion || scrambleSubmitted) return;
    setScrambleSubmitted(true);

    const expected = stripWordMarkup(currentQuestion.target.word)
      .replace(/[\s-]/g, '')
      .toLowerCase();
    const actual = scrambleChosen.map(t => t.char).join('').toLowerCase();
    const isRight = actual === expected;
    setIsCorrectAnswer(isRight);

    if (isRight) {
      const { autoMastered } = incrementWordCorrectWithAutoMaster(currentQuestion.target.id, dataset);
      if (autoMastered) {
        setAutoMasteredWordId(currentQuestion.target.id);
      }
      refreshWordStates();
      const nextCombo = combo + 1;
      const earned = Math.round((140 + nextCombo * 20) * DIFFICULTY_CONFIG[difficulty].scoreMult);
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
      speakWord(currentQuestion.target.word);
      triggerArcadeCelebration(nextCombo, e?.clientX, e?.clientY);
    } else {
      setCombo(0);
      recordWordMiss(currentQuestion.target);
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

  const handleCheckSentenceOrder = (e?: React.MouseEvent<HTMLButtonElement>) => {
    if (!currentQuestion || sentenceSubmitted) return;
    setSentenceSubmitted(true);

    const expectedWords = currentQuestion.orderedWords || [];
    const expected = expectedWords.join(' ');
    const actual = sentenceChosen.map(t => t.word).join(' ');
    const isRight = actual === expected && expectedWords.length > 0;
    setIsCorrectAnswer(isRight);

    const fullSentence = `${expected}${currentQuestion.sentencePunctuation || ''}`;

    if (isRight) {
      const { autoMastered } = incrementWordCorrectWithAutoMaster(currentQuestion.target.id, dataset);
      if (autoMastered) {
        setAutoMasteredWordId(currentQuestion.target.id);
      }
      refreshWordStates();
      const nextCombo = combo + 1;
      const earned = Math.round((160 + nextCombo * 25) * DIFFICULTY_CONFIG[difficulty].scoreMult);
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
      if (fullSentence) speakWord(fullSentence);
      triggerArcadeCelebration(nextCombo, e?.clientX, e?.clientY);
    } else {
      setCombo(0);
      recordWordMiss(currentQuestion.target);
      playQuizSound('wrong', settings.soundVolume);
      if (fullSentence) speakWord(fullSentence);
    }
  };

  // 3-State Flashcard verdict ('unmemorized' | 'vague' | 'mastered')
  const handleFlashcardVerdict = useCallback(
    (verdict: WordStatus, e?: React.MouseEvent<HTMLButtonElement>) => {
      if (!currentQuestion) return;
      if (verdict === 'mastered') {
        incrementWordCorrectCount(currentQuestion.target.id, dataset);
      }
      setWordStatus(currentQuestion.target.id, verdict, {
        incrementMissIfUnmemorized: verdict === 'unmemorized',
      }, dataset);
      refreshWordStates();

      if (verdict === 'mastered') {
        const nextCombo = combo + 1;
        const nextScore =
          score + Math.round((80 + nextCombo * 15) * DIFFICULTY_CONFIG[difficulty].scoreMult);
        setCombo(nextCombo);
        setMaxCombo(prev => Math.max(prev, nextCombo));
        setScore(nextScore);
        setCorrectCount(prev => prev + 1);
        awardLearningXp(8);
        playQuizSound('correct', settings.soundVolume);
        triggerArcadeCelebration(nextCombo, e?.clientX, e?.clientY);

        if (currentIdx + 1 >= questions.length) {
          finishQuiz(nextScore, questions.length);
          return;
        }
      } else {
        setCombo(0);
        if (verdict === 'unmemorized') {
          missedIdsRef.current.add(currentQuestion.target.id);
          setMissedWords(prev =>
            prev.some(w => w.id === currentQuestion.target.id)
              ? prev
              : [...prev, currentQuestion.target]
          );
          playQuizSound('wrong', settings.soundVolume);
          triggerWrongFeedback();
        }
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
    [
      currentQuestion,
      combo,
      score,
      difficulty,
      currentIdx,
      questions,
      settings.soundVolume,
      refreshWordStates,
      triggerArcadeCelebration,
      triggerWrongFeedback,
      finishQuiz,
    ]
  );

  // Pair Match evaluation
  const currentMatchRound = matchRounds[matchRoundIdx];
  const tryMatchPair = (leftId: number, rightId: number, clientX?: number, clientY?: number) => {
    if (!currentMatchRound) return;
    if (leftId === rightId) {
      incrementWordCorrectCount(leftId, dataset);
      refreshWordStates();
      const nextMatched = new Set(matchedIds);
      nextMatched.add(leftId);
      setMatchedIds(nextMatched);
      setSelectedLeftId(null);
      setSelectedRightId(null);

      const nextCombo = combo + 1;
      const nextScore =
        score + Math.round((120 + nextCombo * 20) * DIFFICULTY_CONFIG[difficulty].scoreMult);
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(nextScore);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
      triggerArcadeCelebration(nextCombo, clientX, clientY);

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
        recordWordMiss(wrongWord);
      }
      setTimeout(() => {
        setWrongFlashPair(null);
        setSelectedLeftId(null);
        setSelectedRightId(null);
      }, 420);
    }
  };

  const handleSelectLeftTile = (id: number, e?: React.MouseEvent<HTMLButtonElement>) => {
    if (matchedIds.has(id) || wrongFlashPair) return;
    if (selectedRightId !== null) {
      tryMatchPair(id, selectedRightId, e?.clientX, e?.clientY);
    } else {
      setSelectedLeftId(prev => (prev === id ? null : id));
    }
  };

  const handleSelectRightTile = (id: number, e?: React.MouseEvent<HTMLButtonElement>) => {
    if (matchedIds.has(id) || wrongFlashPair) return;
    if (selectedLeftId !== null) {
      tryMatchPair(selectedLeftId, id, e?.clientX, e?.clientY);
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
    hwSubmittedRef.current = false;
    setHwBoxStrokes([]);
    setHwBoxVerdicts([]);
    setHwJudgedLetters(null);
    setHwSubmitted(false);
    setHwIsJudging(false);
    setSentenceChosen([]);
    setSentenceBank([]);
    setSentenceSubmitted(false);
    setIsCorrectAnswer(null);
    setAutoMasteredWordId(null);
    setIsExplanationOpen(false);

    const nextQ = questions[nextIdx];
    if (nextQ) {
      if (mode === 'scramble') {
        setupScrambleForWord(nextQ.target.word);
      } else if (mode === 'sentence_order') {
        setupSentenceOrderForQuestion(nextQ.orderedWords, nextQ.extraDistractorWord);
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
        handleFlashcardVerdict('unmemorized');
      } else if (e.code === 'Digit2') {
        e.preventDefault();
        handleFlashcardVerdict('vague');
      } else if (e.code === 'ArrowRight' || e.code === 'Digit3') {
        e.preventDefault();
        handleFlashcardVerdict('mastered');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, mode, handleFlashcardVerdict]);

  const handleToggleBookmark = (id: number) => {
    toggleWordBookmark(id, dataset);
    setBookmarks(new Set(getWordBookmarks(dataset)));
  };

  const handleSelectWordStatus = (id: number, status: WordStatus) => {
    setWordStatus(id, status, { incrementMissIfUnmemorized: status === 'unmemorized' }, dataset);
    refreshWordStates();
  };

  const hasAnsweredCurrent =
    selectedChoiceKey !== null ||
    spellingSubmitted ||
    hwSubmitted ||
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
      title: '英単語から意味（5択）',
      desc: '正しい日本語の意味を選択。選択肢に答えがない問題も見抜こう。',
      icon: Target,
      badge: '定番',
    },
    {
      id: 'jp_to_en' as QuizMode,
      title: '意味から英単語（5択）',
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
      badge: 'スペル',
    },
    {
      id: 'handwriting' as QuizMode,
      title: '手書き4本線クイズ',
      desc: '1文字ひと枠に手書きでスペルを記入し、書き終えるとすぐ自動判定します。',
      icon: PenTool,
      badge: '自動判定',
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
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] flex flex-col transition-colors duration-200 relative z-10">
      <RetroArcadeConfettiOverlay
        particles={arcadeParticles}
        notifications={comboNotifs}
        verdictFlash={verdictFlash}
      />

      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={stage === 'playing' ? handlePauseAndExitToSetup : onBackToHome}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#261F47] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer shrink-0"
              title={stage === 'playing' ? '中断して保存し戻る' : '戻る'}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest ロゴ"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shadow-sm border border-purple-300/70 shrink-0"
              />
              <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-[#1E1638] dark:text-white truncate">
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
                className="p-2 sm:px-3 sm:py-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#261F47] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 transition cursor-pointer"
                title="統計グラフ"
              >
                <BarChart3 className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-purple-600 dark:text-purple-300" />
                <span className="hidden sm:inline">統計グラフ</span>
              </button>
            )}
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#261F47] text-purple-600 dark:text-purple-300 transition cursor-pointer"
              title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替'}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="p-2 sm:px-3 sm:py-2 rounded-xl border border-purple-400/60 bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                aria-label="メニューを開く"
              >
                <Menu className="w-4 h-4 text-purple-100" />
                <span className="hidden sm:inline">メニュー</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* STAGE 1: SETUP */}
      {stage === 'setup' && (
        <main key="quiz-setup" className="animate-view-slide-in flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-7 space-y-5 sm:space-y-7">
          {savedResume && (
            <div className="rounded-2xl border-2 border-amber-400/80 dark:border-amber-500/70 bg-amber-50/90 dark:bg-[#24193D] p-4 sm:p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-card-enter">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>中断したクエストがあります</span>
                </div>
                <div className="text-sm font-extrabold text-[#1E1638] dark:text-white truncate">
                  {gameModes.find(m => m.id === savedResume.mode)?.title || savedResume.mode} ·{' '}
                  {DIFFICULTY_CONFIG[savedResume.difficulty]?.label || '標準'}
                </div>
                <div className="text-xs font-mono text-[#594E78] dark:text-purple-200/80">
                  {savedResume.mode === 'match'
                    ? `Round ${savedResume.matchRoundIdx + 1}/${savedResume.matchRoundsData.length}`
                    : `Q ${savedResume.currentIdx + 1} / ${savedResume.questionsData.length}`}{' '}
                  · {savedResume.score.toLocaleString()} pt ·{' '}
                  {new Date(savedResume.savedAt).toLocaleTimeString('ja-JP', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDiscardSavedQuiz}
                  className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#1F183B] text-xs font-bold text-[#594E78] dark:text-purple-200 hover:text-rose-600 flex items-center gap-1 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>破棄</span>
                </button>
                <button
                  type="button"
                  onClick={handleResumeSavedQuiz}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>続きから再開</span>
                </button>
              </div>
            </div>
          )}

          {lastWrongWords.length > 0 && (
            <div className="rounded-2xl border-2 border-rose-300/80 dark:border-rose-700/70 bg-rose-50/85 dark:bg-[#241324] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-card-enter">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-extrabold text-rose-700 dark:text-rose-300">
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>前回の誤答 {lastWrongWords.length} {unitLabel}が待機中</span>
                </div>
                <div className="text-xs text-[#594E78] dark:text-purple-200/80 truncate">
                  出典: {lastWrongInfo?.sourceLabel || '前回の演習'} · すぐに弱点だけをリベンジできます
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startQuiz(lastWrongWords, 'en_to_jp')}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>5択で即解き直し</span>
                </button>
                <button
                  type="button"
                  onClick={() => startQuiz(lastWrongWords, 'spelling')}
                  className="px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-[#1F183B] text-rose-700 dark:text-rose-200 text-xs font-bold hover:border-rose-500 transition cursor-pointer whitespace-nowrap"
                >
                  スペルで確認
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isSyntax) clearLastWrongSyntax();
                    else if (isIdiom) clearLastWrongIdioms();
                    else clearLastWrongWords();
                    setLastWrongInfo(null);
                    if (rangePreset === 'last_wrong') setRangePreset('current');
                  }}
                  className="px-2.5 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white/80 dark:bg-[#1F183B] text-[11px] font-bold text-[#645785] dark:text-purple-300 hover:text-rose-600 transition cursor-pointer whitespace-nowrap"
                >
                  クリア
                </button>
              </div>
            </div>
          )}

          <div className="text-center space-y-1.5 sm:space-y-2 max-w-2xl mx-auto animate-card-enter">
            <p className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-[0.18em] sm:tracking-[0.22em] text-purple-600 dark:text-purple-400">
              10 ENGAGING RPG QUESTS
            </p>
            <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-[#1E1638] dark:text-white">
              遊びながら完全定着する英語クエスト
            </h2>
            <p className="hidden sm:block text-sm text-[#594E78] dark:text-purple-200/75">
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
                        ? 'bg-purple-600 text-white border-purple-400 shadow-lg shadow-purple-500/25 -translate-y-0.5'
                        : 'bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border-purple-200/90 dark:border-purple-400/15 hover:border-purple-400 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div
                        className={`p-2 sm:p-2.5 rounded-xl ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-purple-100/80 dark:bg-[#2F2657] text-purple-600 dark:text-purple-300'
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
                          active ? 'text-purple-50' : 'text-[#594E78] dark:text-purple-200/75'
                        }`}
                      >
                        {m.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {mode === 'sentence_order' && (
              <div className="pt-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={sentenceExtraWordMode}
                  onClick={handleToggleSentenceExtraWord}
                  className={`w-full p-3.5 sm:p-4 rounded-2xl border-2 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                    sentenceExtraWordMode
                      ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-600 dark:border-purple-500 text-[#1E1638] dark:text-white shadow-xs'
                      : 'bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border-purple-200/65 dark:border-purple-400/18 text-[#4B386B] dark:text-purple-200'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-extrabold">
                        「この中にいらない単語が一語あります」不要語モード
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black tracking-wide ${
                          sentenceExtraWordMode
                            ? 'bg-purple-700 text-white'
                            : 'bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300'
                        }`}
                      >
                        {sentenceExtraWordMode ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#594E78] dark:text-purple-200/75 leading-snug">
                      {sentenceExtraWordMode
                        ? '似ている不要な英単語を1語混ぜて出題します（1語余らせて完成させます）'
                        : '通常モード：候補の単語をすべて使って例文を並べ替えます'}
                    </p>
                  </div>
                  <div
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                      sentenceExtraWordMode ? 'bg-purple-700' : 'bg-purple-200 dark:bg-purple-900/80'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                        sentenceExtraWordMode ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </div>
                </button>
              </div>
            )}
          </section>

          {/* Dataset Selector: 英単語 / 英熟語 / 英語構文 */}
          {(idioms.length > 0 || syntaxItems.length > 0) && (
            <section className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-3.5 sm:p-4 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>出題する教材</span>
              </div>
              <div className="inline-flex flex-wrap p-1 rounded-2xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200/65 dark:border-purple-400/18">
                <button
                  type="button"
                  onClick={() => handleSwitchDataset('words')}
                  className={`px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    dataset === 'words'
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-[#594E78] dark:text-purple-200/80 hover:text-[#1E1638] dark:hover:text-white'
                  }`}
                >
                  英単語 ({leapWords.length})
                </button>
                {idioms.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSwitchDataset('idioms')}
                    className={`px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                      dataset === 'idioms'
                        ? 'bg-purple-600 text-white shadow-sm'
                        : 'text-[#594E78] dark:text-purple-200/80 hover:text-[#1E1638] dark:hover:text-white'
                    }`}
                  >
                    英熟語 ({idioms.length})
                  </button>
                )}
                {syntaxItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSwitchDataset('syntax')}
                    className={`px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                      dataset === 'syntax'
                        ? 'bg-purple-600 text-white shadow-sm'
                        : 'text-[#594E78] dark:text-purple-200/80 hover:text-[#1E1638] dark:hover:text-white'
                    }`}
                  >
                    英語構文 ({syntaxItems.length})
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Range & Question Count */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
            <section className="lg:col-span-2 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/90 dark:border-purple-400/15 rounded-3xl p-4 sm:p-6 space-y-3.5 sm:space-y-4 shadow-sm">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-bold text-[#1E1638] dark:text-white">
                  2. 出題範囲（ステージ）を選択
                </h3>
                <span className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300 tabular-nums">
                  対象: {activePool.length}{unitLabel} (未暗記 {unmemorizedCountInPool}{unitLabel})
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { id: 'current', label: `現在 (${effectiveStart}-${effectiveEnd})` },
                  ...activeParts.map(p => ({ id: p.id, label: `${p.shortName} (${p.start}-${p.end})` })),
                  { id: 'all', label: `${isSyntax ? '全構文' : isIdiom ? '全熟語' : '全単語'} (${words.length})` },
                  { id: 'bookmarked', label: `要復習 (${bookmarks.size})` },
                  { id: 'weak', label: `苦手自動 (${weakWords.length})` },
                  ...(lastWrongWords.length > 0
                    ? [{ id: 'last_wrong', label: `前回の誤答 (${lastWrongWords.length})` }]
                    : []),
                ].map(opt => {
                  const active = rangePreset === opt.id;
                  const isWeak = opt.id === 'weak' || opt.id === 'last_wrong';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => applyPresetRange(opt.id as RangePresetType)}
                      className={`px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold transition border cursor-pointer truncate ${
                        active
                          ? isWeak
                            ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                            : 'bg-[#2F2657] dark:bg-purple-400 text-purple-100 dark:text-[#170F29] border-[#2F2657] dark:border-purple-300 shadow-sm'
                          : isWeak
                          ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 hover:border-rose-400'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Collapsible Custom Lists, Numeric Range & Unmemorized Filter */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsSetupRangeExpanded(v => !v)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-purple-200/80 dark:border-purple-400/15 bg-purple-50/45 dark:bg-[#261F47] hover:border-purple-400 flex items-center justify-between gap-2 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0" />
                    <span className="truncate">番号微調整・マイリスト・未暗記絞り込み</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-purple-700 dark:text-purple-300 hidden sm:inline">
                      {onlyUnmemorized ? '未暗記のみ · ' : ''}
                      {rangePreset === 'custom_list'
                        ? customLists.find(l => l.id === selectedCustomListId)?.name || 'マイリスト'
                        : `No.${parsedCustomRange.start}〜${parsedCustomRange.end}`}
                    </span>
                    {isSetupRangeExpanded ? (
                      <ChevronUp className="w-4 h-4 text-purple-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-purple-500" />
                    )}
                  </span>
                </button>

                {isSetupRangeExpanded && (
                  <div className="mt-3 space-y-3 pt-2 border-t border-purple-100 dark:border-purple-900/40 animate-card-enter">
                    {/* Custom Word Lists */}
                    {customLists.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-[#594E78] dark:text-purple-300/80">
                          マイリストから出題
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {customLists.map(list => {
                            const active = rangePreset === 'custom_list' && selectedCustomListId === list.id;
                            return (
                              <button
                                key={list.id}
                                type="button"
                                onClick={() => {
                                  setSelectedCustomListId(list.id);
                                  setRangePreset('custom_list');
                                }}
                                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                                  active
                                    ? 'bg-purple-600 text-white border-purple-500 shadow-sm'
                                    : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                                }`}
                              >
                                {list.name} ({list.wordIds.length})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Fine-grained custom No. range selector */}
                    <div
                      className={`rounded-2xl border p-3 sm:p-3.5 space-y-2.5 transition ${
                        rangePreset === 'custom'
                          ? 'bg-purple-50/90 dark:bg-purple-950/45 border-purple-400 dark:border-purple-600'
                          : 'bg-purple-50/40 dark:bg-[#261F47]/85 border-purple-200/80 dark:border-purple-400/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E1638] dark:text-white">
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
                          <span className="text-[11px] font-bold text-[#594E78] dark:text-purple-200/80 shrink-0">開始 No.</span>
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
                            className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#16122B] border border-purple-200 dark:border-purple-700 text-xs sm:text-sm font-mono font-bold text-[#1E1638] dark:text-white outline-none focus:border-purple-500"
                          />
                        </label>

                        <span className="text-xs font-bold text-purple-500">〜</span>

                        <label className="flex items-center gap-1.5 flex-1 min-w-[108px]">
                          <span className="text-[11px] font-bold text-[#594E78] dark:text-purple-200/80 shrink-0">終了 No.</span>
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
                            className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#16122B] border border-purple-200 dark:border-purple-700 text-xs sm:text-sm font-mono font-bold text-[#1E1638] dark:text-white outline-none focus:border-purple-500"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { label: '-50移動', action: () => shiftCustomRange(-50) },
                          { label: '+50移動', action: () => shiftCustomRange(50) },
                          { label: '-100移動', action: () => shiftCustomRange(-100) },
                          { label: '+100移動', action: () => shiftCustomRange(100) },
                          { label: '幅50語', action: () => applyCustomBounds(parsedCustomRange.start, parsedCustomRange.start + 49) },
                          { label: '幅100語', action: () => applyCustomBounds(parsedCustomRange.start, parsedCustomRange.start + 99) },
                        ].map(btn => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={btn.action}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-[#1F183B] border border-purple-200/65 dark:border-purple-400/18 hover:border-purple-400 text-[11px] font-mono font-bold text-[#4B386B] dark:text-purple-200 transition cursor-pointer"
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
                          ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-[#1E1638] dark:text-white'
                          : 'bg-purple-50/40 dark:bg-[#261F47] border-purple-200/80 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Filter className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        <div>
                          <div className="text-xs font-bold">未暗記の単語だけ出題する</div>
                          <div className="text-[11px] text-[#594E78] dark:text-purple-200/70">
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
                  </div>
                )}
              </div>
            </section>

            <section className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/90 dark:border-purple-400/15 rounded-3xl p-4 sm:p-6 space-y-4 shadow-sm flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <h3 className="text-sm font-bold text-[#1E1638] dark:text-white">
                      3. 出題オプション
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSetupOptionsExpanded(v => !v)}
                    className="px-2.5 py-1 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50/60 dark:bg-[#261F47] text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1 cursor-pointer"
                  >
                    <span>{isSetupOptionsExpanded ? '簡易表示' : '詳細を変更'}</span>
                    {isSetupOptionsExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="p-3 rounded-2xl bg-purple-50/70 dark:bg-[#261F47] border border-purple-200/80 dark:border-purple-400/15 flex items-center justify-between text-xs">
                  <span className="text-[#594E78] dark:text-purple-300/80 font-semibold">現在の設定</span>
                  <span className="font-mono font-bold text-[#1E1638] dark:text-white">
                    {DIFFICULTY_CONFIG[difficulty].label} ·{' '}
                    {mode === 'survival' ? `ライフ${DIFFICULTY_CONFIG[difficulty].survivalLives}` : `${questionCount}問`}
                  </span>
                </div>

                {isSetupOptionsExpanded && (
                  <div className="space-y-4 pt-1 animate-card-enter">
                    {/* Difficulty selector */}
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#1E1638] dark:text-white">
                        難易度
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(['easy', 'normal', 'hard'] as QuizDifficulty[]).map(levelKey => {
                          const cfg = DIFFICULTY_CONFIG[levelKey];
                          const active = difficulty === levelKey;
                          return (
                            <button
                              key={levelKey}
                              type="button"
                              onClick={() => setDifficulty(levelKey)}
                              className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                active
                                  ? levelKey === 'hard'
                                    ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                                    : levelKey === 'easy'
                                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                                    : 'bg-[#2F2657] dark:bg-purple-400 text-purple-100 dark:text-[#170F29] border-[#2F2657] dark:border-purple-300 shadow-sm'
                                  : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200'
                              }`}
                            >
                              {cfg.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-[#594E78] dark:text-purple-200/75 leading-snug">
                        {DIFFICULTY_CONFIG[difficulty].shortDesc}
                      </p>
                    </div>

                    {/* Question Count */}
                    <div className="space-y-2 pt-2 border-t border-purple-100 dark:border-purple-400/15">
                      <div className="text-xs font-bold text-[#1E1638] dark:text-white">
                        問題数 / カード枚数
                      </div>
                      {mode === 'survival' ? (
                        <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-300 dark:border-purple-800 text-xs text-purple-800 dark:text-purple-200 font-medium">
                          サバイバルモードは最大60問・ライフ{DIFFICULTY_CONFIG[difficulty].survivalLives}つが尽きるまで続きます！
                        </div>
                      ) : (
                        <div className="grid grid-cols-4 gap-2">
                          {[10, 20, 30, 50].map(cnt => (
                            <button
                              key={cnt}
                              onClick={() => setQuestionCount(cnt)}
                              className={`py-2.5 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${
                                questionCount === cnt
                                  ? 'bg-[#2F2657] dark:bg-purple-400 text-purple-100 dark:text-[#170F29] border-[#2F2657] dark:border-purple-300'
                                  : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200'
                              }`}
                            >
                              {cnt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {activePool.length === 0 && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 text-center">
                    {rangePreset === 'weak'
                      ? 'まだ苦手単語（未暗記・微妙・不正解履歴）がありません。'
                      : 'この範囲に該当する単語がありません。'}
                  </p>
                )}
                <button
                  onClick={() => startQuiz()}
                  disabled={activePool.length === 0}
                  className="w-full py-4 rounded-2xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-extrabold text-base shadow-lg shadow-purple-500/25 flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer"
                >
                  <Zap className="w-5 h-5" />
                  <span>クエストをスタート</span>
                </button>
              </div>
            </section>
          </div>
        </main>
      )}

      {/* STAGE 2A: 3D FLASHCARD MODE */}
      {stage === 'playing' && mode === 'flashcard' && currentQuestion && (
        <main key="quiz-flashcard" className="animate-view-slide-in flex-1 max-w-2xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-4 sm:gap-5">
          {/* HUD */}
          <div className="flex items-center justify-between bg-white/95 dark:bg-[#1F183B] border border-purple-200/65 dark:border-purple-400/18 rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 shadow-sm shrink-0">
            <span className="font-mono text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white">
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
                  className={`[grid-area:1/1] backface-hidden bg-white dark:bg-[#1F183B] border-2 rounded-3xl shadow-xl transition-opacity duration-150 delay-150 ${
                    isRepeatedlyMissed(currentQuestion.target.id, missCounts)
                      ? 'border-rose-400 dark:border-rose-600'
                      : 'border-purple-300/90 dark:border-purple-700/70'
                  } ${
                    isCardFlipped ? 'opacity-0 pointer-events-none' : 'opacity-100'
                  }`}
                >
                  <div className="relative w-full h-full min-h-[320px] sm:min-h-[370px] rounded-3xl p-5 sm:p-7 flex flex-col justify-between overflow-hidden">
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <RpgArcaneRing className="opacity-30 scale-75" />
                    </div>

                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                          No. {currentQuestion.target.id}
                        </span>
                        <span className="inline-flex items-center gap-2 text-[11px] font-mono font-bold text-[#594E78] dark:text-purple-300 tabular-nums">
                          <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                            <Circle className="w-3 h-3" />
                            <span>{wordCorrectCounts[currentQuestion.target.id] || 0}</span>
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                            <X className="w-3 h-3" />
                            <span>{missCounts[currentQuestion.target.id] || 0}</span>
                          </span>
                        </span>
                        {isRepeatedlyMissed(currentQuestion.target.id, missCounts) && (
                          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-600 text-white">
                            要注意
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                        <WordPriorityControl
                          wordId={currentQuestion.target.id}
                          priority={priorities[currentQuestion.target.id] || 'none'}
                          onChangePriority={handleChangeWordPriority}
                          size="xs"
                        />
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
                    </div>

                    <div className="relative z-10 text-center space-y-2.5 sm:space-y-3 my-auto">
                      <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-purple-500 dark:text-purple-400">
                        {isSyntax ? 'ENGLISH SYNTAX' : isIdiom ? 'ENGLISH IDIOM' : 'ENGLISH WORD'}
                      </div>
                      <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-[#1E1638] dark:text-white tracking-tight break-words">
                        <RichBoldText text={currentQuestion.target.word} />
                      </h2>
                      {!isIdiom && !isSyntax && (
                        <div className="font-ipa text-sm sm:text-lg font-medium text-purple-700/90 dark:text-purple-300/90">
                          {getWordPhonetic(currentQuestion.target)}
                        </div>
                      )}
                    </div>

                    <div className="relative z-10 text-center text-[11px] sm:text-xs font-semibold text-[#645785] dark:text-purple-300/70">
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
                  className={`[grid-area:1/1] backface-hidden bg-white dark:bg-[#1F183B] border-2 border-purple-400 dark:border-purple-500 rounded-3xl shadow-xl transition-opacity duration-150 delay-150 ${
                    isCardFlipped ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  <div className="relative w-full h-full rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-3">
                    <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-purple-100 dark:border-purple-900/40 shrink-0">
                      <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                        <span className="font-editorial text-lg sm:text-xl font-bold text-[#1E1638] dark:text-white truncate">
                          {stripWordMarkup(currentQuestion.target.word)}
                        </span>
                        {!isIdiom && !isSyntax && (
                          <span className="font-ipa text-xs sm:text-sm font-medium text-purple-600/90 dark:text-purple-300/90 truncate">
                            {getWordPhonetic(currentQuestion.target)}
                          </span>
                        )}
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
                      <WordEntriesCard item={currentQuestion.target} dataset={dataset} showExamples={true} showInsights={true} compact={true} />
                    </div>

                    <div className="relative z-10 text-center text-[11px] text-[#645785] dark:text-purple-300/70 shrink-0">
                      タップで表面に戻る
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3-State Verdict Buttons */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={e => handleFlashcardVerdict('unmemorized', e)}
              className="py-3 sm:py-4 rounded-2xl bg-white dark:bg-[#261F47] border-2 border-rose-300 dark:border-rose-700/80 hover:border-rose-500 text-rose-700 dark:text-rose-300 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>未暗記</span>
              {(missCounts[currentQuestion.target.id] || 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-rose-100 dark:bg-rose-900/60 text-[10px] font-mono tabular-nums">
                  {missCounts[currentQuestion.target.id]}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={e => handleFlashcardVerdict('vague', e)}
              className="py-3 sm:py-4 rounded-2xl bg-white dark:bg-[#261F47] border-2 border-amber-300 dark:border-amber-700/80 hover:border-amber-500 text-amber-700 dark:text-amber-300 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Triangle className="w-4 h-4" />
              <span>微妙</span>
            </button>
            <button
              type="button"
              onClick={e => handleFlashcardVerdict('mastered', e)}
              className="py-3 sm:py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer tabular-nums"
            >
              <Circle className="w-4 h-4" />
              <span>習得！</span>
              {(wordCorrectCounts[currentQuestion.target.id] || 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-white/25 text-[10px] font-mono">
                  {wordCorrectCounts[currentQuestion.target.id]}
                </span>
              )}
            </button>
          </div>
        </main>
      )}

      {/* STAGE 2B: SPEED PAIR MATCH MODE */}
      {stage === 'playing' && mode === 'match' && currentMatchRound && (
        <main key="quiz-match" className="animate-view-slide-in flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-4 sm:gap-5">
          <div className="flex items-center justify-between bg-white/95 dark:bg-[#1F183B] border border-purple-200/65 dark:border-purple-400/18 rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 shadow-sm shrink-0">
            <span className="font-mono text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white">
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
            <div className="text-center text-xs font-semibold text-[#594E78] dark:text-purple-200/80">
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
                      onClick={e => handleSelectLeftTile(w.id, e)}
                      className={`w-full min-h-[62px] sm:min-h-[76px] p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border-2 text-left transition flex items-center justify-between gap-1.5 cursor-pointer ${
                        isDone
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-400/50 text-emerald-700 dark:text-emerald-400 opacity-55'
                          : isWrong
                          ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-200 animate-shake-gentle'
                          : isSelected
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md scale-[1.01]'
                          : 'bg-white dark:bg-[#1F183B] border-purple-200/65 dark:border-purple-400/18 hover:border-purple-400 text-[#1E1638] dark:text-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-editorial text-xs sm:text-lg font-bold block truncate">
                          {stripWordMarkup(w.word)}
                        </span>
                        {!isIdiom && !isSyntax && (
                          <span
                            className={`font-ipa text-[10px] sm:text-xs block truncate ${
                              isSelected ? 'text-purple-100/90' : 'text-purple-600/85 dark:text-purple-300/80'
                            }`}
                          >
                            {getWordPhonetic(w)}
                          </span>
                        )}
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
                      onClick={e => handleSelectRightTile(w.id, e)}
                      className={`w-full min-h-[62px] sm:min-h-[76px] p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border-2 text-left transition flex items-center cursor-pointer ${
                        isDone
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-400/50 text-emerald-700 dark:text-emerald-400 opacity-55'
                          : isWrong
                          ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-200 animate-shake-gentle'
                          : isSelected
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md scale-[1.01]'
                          : 'bg-purple-50/60 dark:bg-[#261F47] border-purple-200/65 dark:border-purple-400/18 hover:border-purple-400 text-[#1E1638] dark:text-purple-100'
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
        <main key="quiz-standard" className="animate-view-slide-in flex-1 max-w-3xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-3.5 sm:gap-4">
          {/* Top HUD + Progress grouped cleanly */}
          <div className="space-y-2.5 sm:space-y-3 shrink-0">
            {/* HUD Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white/95 dark:bg-[#1F183B] border border-purple-200/65 dark:border-purple-400/18 rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 shadow-sm">
              <div className="flex items-center gap-3 sm:gap-4">
                <span className="font-mono text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white">
                  Q {currentIdx + 1} / {questions.length}
                </span>
                {mode === 'survival' && (
                  <div className="flex items-center gap-1">
                    {Array.from({ length: DIFFICULTY_CONFIG[difficulty].survivalLives }).map((_, i) => (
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
            <div
              className={`relative overflow-hidden rounded-3xl p-4 sm:p-8 shadow-lg space-y-4 sm:space-y-6 animate-card-enter border-2 transition-colors duration-200 ${
                hasAnsweredCurrent && isCorrectAnswer === true
                  ? 'bg-emerald-50/60 dark:bg-[#102620]/95 border-emerald-500 ring-4 ring-emerald-400/25'
                  : hasAnsweredCurrent && isCorrectAnswer === false
                  ? 'bg-rose-50/60 dark:bg-[#2A111D]/95 border-rose-500 ring-4 ring-rose-400/25 animate-shake-gentle'
                  : isRepeatedlyMissed(currentQuestion.target.id, missCounts)
                  ? 'bg-rose-50/45 dark:bg-[#241220]/95 border-rose-400/90 dark:border-rose-700'
                  : 'bg-white/95 dark:bg-[#1F183B] border-purple-200/65 dark:border-purple-400/18'
              }`}
            >
            <div className="relative z-10 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                  No. {currentQuestion.target.id}
                </span>
                {isRepeatedlyMissed(currentQuestion.target.id, missCounts) && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-600 text-white">
                    <span>要注意</span>
                    <X className="w-3 h-3" />
                    <span>{missCounts[currentQuestion.target.id]}</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <WordStatusButtons
                  wordId={currentQuestion.target.id}
                  status={getStatusForWord(currentQuestion.target.id)}
                  missCount={missCounts[currentQuestion.target.id] || 0}
                  correctCount={wordCorrectCounts[currentQuestion.target.id] || 0}
                  onSelectStatus={handleSelectWordStatus}
                  size="xs"
                />
                <WordPriorityControl
                  wordId={currentQuestion.target.id}
                  priority={priorities[currentQuestion.target.id] || 'none'}
                  onChangePriority={handleChangeWordPriority}
                  size="xs"
                />

                <button
                  onClick={() => handleToggleBookmark(currentQuestion.target.id)}
                  className={`p-1.5 rounded-xl border transition cursor-pointer ${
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
                  <div className="text-xs font-semibold text-[#594E78] dark:text-purple-300/75">
                    この{itemLabel}の意味を選んでください
                  </div>
                  <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-[#1E1638] dark:text-white tracking-tight break-words">
                    <RichBoldText
                      text={currentQuestion.target.word}
                      boldClassName="font-extrabold underline decoration-purple-400 decoration-2 underline-offset-4"
                    />
                  </h2>
                  {!isIdiom && !isSyntax && (
                    <div className="font-ipa text-sm sm:text-lg font-medium text-purple-700/90 dark:text-purple-300/90">
                      {getWordPhonetic(currentQuestion.target)}
                    </div>
                  )}
                </>
              )}

              {mode === 'listening' && (
                <div className="space-y-4">
                  <div className="text-xs font-semibold text-[#594E78] dark:text-purple-300/75">
                    英語の音声を聴いて、当てはまる意味を選んでください
                  </div>
                  <div className="flex items-center justify-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => speakWord(currentQuestion.target.word)}
                      className="px-6 py-4 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-sm flex items-center gap-2.5 shadow-lg shadow-purple-500/20 cursor-pointer"
                    >
                      <Headphones className="w-5 h-5" />
                      <span>{itemLabel}を発音する</span>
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
                  <div className="flex justify-center pt-1">
                    <ListeningSpeedToggle />
                  </div>
                </div>
              )}

              {mode === 'jp_to_en' && (
                <>
                  <div className="text-xs font-semibold text-[#594E78] dark:text-purple-300/75">
                    この意味を表す{itemLabel}を選んでください
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-[#1E1638] dark:text-white leading-relaxed">
                    {currentQuestion.primaryMeaning}
                  </div>
                </>
              )}

              {mode === 'example_fill' && (
                <>
                  <div className="text-xs font-semibold text-[#594E78] dark:text-purple-300/75">
                    空欄に入る最も適切な{itemLabel}を選んでください
                  </div>
                  <div className="text-lg sm:text-2xl font-bold text-[#1E1638] dark:text-white leading-relaxed bg-purple-50/80 dark:bg-[#261F47] p-4 rounded-2xl border border-purple-200 dark:border-purple-400/15">
                    {currentQuestion.blankedSentence || `______ : ${currentQuestion.primaryMeaning}`}
                  </div>
                  {currentQuestion.jpHint && (
                    <p className="text-sm text-[#594E78] dark:text-purple-200/75">
                      ヒント訳: {currentQuestion.jpHint}
                    </p>
                  )}
                </>
              )}

              {mode === 'sentence_order' && (() => {
                const expectedLen = currentQuestion.orderedWords?.length || 0;
                const activeExtra =
                  sentenceExtraWordMode && Boolean(currentQuestion.extraDistractorWord);
                return (
                <>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sentenceExtraWordMode}
                      disabled={sentenceSubmitted}
                      onClick={handleToggleSentenceExtraWord}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-extrabold transition cursor-pointer disabled:opacity-50 ${
                        sentenceExtraWordMode
                          ? 'bg-purple-700 border-purple-700 text-white shadow-xs'
                          : 'bg-purple-50 dark:bg-[#251B3D] border-purple-200 dark:border-purple-700 text-[#4B386B] dark:text-purple-200'
                      }`}
                    >
                      <span>不要語1語モード: {sentenceExtraWordMode ? 'ON' : 'OFF'}</span>
                    </button>
                  </div>

                  {activeExtra ? (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-700/70 px-3.5 py-2 text-center space-y-0.5">
                      <div className="text-xs sm:text-sm font-black text-amber-900 dark:text-amber-200">
                        この中にいらない単語が一語あります
                      </div>
                      <div className="text-[11px] font-semibold text-amber-800/85 dark:text-amber-300/85">
                        日本語訳に合うように、必要な {expectedLen}語 を正しい順番に並べてください（1語余ります）
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-[#594E78] dark:text-purple-300/75">
                      日本語訳に合うように、下の単語を正しい順番にすべて並べてください
                    </div>
                  )}

                  <div className="text-base sm:text-xl font-bold text-[#1E1638] dark:text-white bg-purple-50/75 dark:bg-[#261F47] p-3.5 sm:p-4 rounded-2xl border border-purple-200 dark:border-purple-400/15 leading-relaxed">
                    {currentQuestion.jpHint || currentQuestion.primaryMeaning}
                  </div>
                  <div className="text-xs text-[#594E78] dark:text-purple-300/80 flex items-center justify-center gap-2 flex-wrap">
                    <span>
                      キーワード:{' '}
                      <strong className="text-purple-700 dark:text-purple-300">
                        {stripWordMarkup(currentQuestion.target.word)}
                      </strong>{' '}
                      （{currentQuestion.primaryMeaning}）
                    </span>
                    {difficulty !== 'hard' && currentQuestion.orderedWords && currentQuestion.orderedWords.length > 0 && (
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
                );
              })()}

              {(mode === 'spelling' || mode === 'scramble' || mode === 'handwriting') && (
                <>
                  <div className="text-xs font-semibold text-[#594E78] dark:text-purple-300/75">
                    {mode === 'scramble'
                      ? '文字タイルをタップして正しい英単語を組み立ててください'
                      : mode === 'handwriting'
                      ? '意味とヒントから英語の4本線に手書きで書いてみましょう'
                      : '意味とヒントから正しい英単語を入力してください'}
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-[#1E1638] dark:text-white">
                    {currentQuestion.primaryMeaning}
                  </div>
                  {currentQuestion.blankedSentence && (
                    <div className="text-sm text-[#3D2B5A] dark:text-purple-100/90 bg-purple-50/70 dark:bg-[#261F47] p-3 rounded-xl border border-purple-200 dark:border-purple-400/15">
                      {currentQuestion.blankedSentence}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Example Sentence Word-Ordering Builder UI */}
            {mode === 'sentence_order' && (() => {
              const expectedLen = currentQuestion.orderedWords?.length || 0;
              const hasActiveExtra =
                sentenceExtraWordMode && Boolean(currentQuestion.extraDistractorWord);
              const canSubmitSentence =
                expectedLen > 0 &&
                (hasActiveExtra ? sentenceChosen.length === expectedLen : sentenceBank.length === 0);

              return (
              <div className="relative z-10 space-y-4">
                {/* Answer Sentence Slots */}
                <div
                  onDragOver={e => e.preventDefault()}
                  onDrop={handleDropToChosen}
                  className="min-h-16 p-3.5 rounded-2xl bg-purple-50/80 dark:bg-[#261F47] border-2 border-purple-300 dark:border-purple-700 flex flex-wrap items-center justify-center gap-2"
                >
                  {sentenceChosen.length === 0 ? (
                    <span className="text-xs text-[#7D6B99] dark:text-purple-300/60">
                      {hasActiveExtra
                        ? `下の単語から必要な${expectedLen}語を選んで並べてください（候補${sentenceBank.length}語のうち1語は不要）`
                        : `下の単語タイルをタップまたはドラッグして英文を組み立ててください（全${sentenceBank.length}語）`}
                    </span>
                  ) : (
                    <>
                      {sentenceChosen.map(tile => (
                        <button
                          key={tile.uid}
                          type="button"
                          disabled={sentenceSubmitted}
                          draggable={!sentenceSubmitted}
                          onDragStart={() => handleDragStart(tile)}
                          onClick={() => handleUnpickSentenceTile(tile)}
                          className={`px-3 py-2 rounded-xl font-sans text-sm sm:text-base font-bold shadow-sm transition cursor-pointer animate-pop-spring ${
                            sentenceSubmitted
                              ? isCorrectAnswer
                                ? 'bg-emerald-600 text-white'
                                : 'bg-rose-600 text-white'
                              : 'bg-purple-700 text-white hover:bg-purple-600'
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

                {!sentenceSubmitted && hasActiveExtra && sentenceChosen.length > 0 && (
                  <p
                    className={`text-center text-[11px] font-bold ${
                      sentenceChosen.length > expectedLen
                        ? 'text-rose-600 dark:text-rose-300'
                        : sentenceChosen.length === expectedLen
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-[#594E78] dark:text-purple-300/80'
                    }`}
                  >
                    {sentenceChosen.length > expectedLen
                      ? '1語多く選ばれています（いらない単語を1語下に残してください）'
                      : sentenceChosen.length === expectedLen
                      ? `選択完了（残りの1語「${sentenceBank[0]?.word ?? ''}」を不要語として除外）`
                      : `あと ${expectedLen - sentenceChosen.length} 語選択してください（1語はいらない単語です）`}
                  </p>
                )}

                {/* Word Bank */}
                {!sentenceSubmitted && (
                  <>
                    <div
                      onDragOver={e => e.preventDefault()}
                      onDrop={handleDropToBank}
                      className="flex flex-wrap items-center justify-center gap-2 p-2.5 rounded-2xl border border-dashed border-purple-300 dark:border-purple-800"
                    >
                      {sentenceBank.map(tile => (
                        <button
                          key={tile.uid}
                          type="button"
                          draggable={!sentenceSubmitted}
                          onDragStart={() => handleDragStart(tile)}
                          onClick={() => handlePickSentenceTile(tile)}
                          className="px-3 py-2 rounded-xl bg-white dark:bg-[#251B3D] border-2 border-purple-300 dark:border-purple-700 hover:border-purple-600 text-[#1E1638] dark:text-purple-100 font-sans text-sm sm:text-base font-bold shadow-xs transition cursor-pointer"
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
                        onClick={() =>
                          setupSentenceOrderForQuestion(
                            currentQuestion.orderedWords,
                            currentQuestion.extraDistractorWord
                          )
                        }
                        className="px-3.5 py-2.5 rounded-xl border border-purple-300 dark:border-purple-700 text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Delete className="w-4 h-4" />
                        <span>リセット</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canSubmitSentence}
                        onClick={e => handleCheckSentenceOrder(e)}
                        className="px-6 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 disabled:opacity-40 text-white text-xs font-extrabold shadow-md cursor-pointer"
                      >
                        解答チェック
                      </button>
                    </div>
                  </>
                )}
              </div>
              );
            })()}

            {/* Scramble Builder UI */}
            {mode === 'scramble' && (
              <div className="relative z-10 space-y-4">
                {/* Answer Slots */}
                <div className="min-h-14 p-3 rounded-2xl bg-purple-50/80 dark:bg-[#261F47] border-2 border-purple-300 dark:border-purple-700 flex flex-wrap items-center justify-center gap-2">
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
                        className="w-10 h-10 rounded-xl bg-purple-600 text-white font-mono text-lg font-extrabold shadow-sm flex items-center justify-center cursor-pointer animate-pop-spring"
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
                          className="w-10 h-10 rounded-xl bg-white dark:bg-[#251B3D] border-2 border-purple-300 dark:border-purple-700 hover:border-purple-500 text-[#1E1638] dark:text-purple-100 font-mono text-lg font-bold shadow-xs transition cursor-pointer"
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
                        onClick={e => handleCheckScramble(e)}
                        className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-extrabold shadow-md cursor-pointer"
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
                <div className="text-center text-xs font-mono text-[#594E78] dark:text-purple-300/75">
                  {DIFFICULTY_CONFIG[difficulty].spellingPrefixLen > 0 ? (
                    <>
                      頭文字ヒント:{' '}
                      <strong className="text-purple-700 dark:text-purple-300">
                        {stripWordMarkup(currentQuestion.target.word).slice(
                          0,
                          DIFFICULTY_CONFIG[difficulty].spellingPrefixLen
                        )}
                        ...
                      </strong>{' '}
                      ({stripWordMarkup(currentQuestion.target.word).length}文字)
                    </>
                  ) : (
                    <>文字数ヒントのみ: {stripWordMarkup(currentQuestion.target.word).length}文字</>
                  )}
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
                    className="flex-1 min-w-0 px-3 sm:px-4 py-3 sm:py-3.5 rounded-2xl bg-purple-50/70 dark:bg-[#261F47] border-2 border-purple-300 dark:border-purple-700 focus:border-purple-500 text-base sm:text-lg font-bold text-[#1E1638] dark:text-white outline-none transition"
                  />
                  {!spellingSubmitted && (
                    <button
                      type="submit"
                      className="px-4 sm:px-6 py-3 sm:py-3.5 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs sm:text-sm transition cursor-pointer shrink-0"
                    >
                      解答
                    </button>
                  )}
                </div>
              </form>
            )}

            {/* Instant On-Device One-Character-Per-Box Handwriting Input (Blind judgment — never reveals recognized string) */}
            {mode === 'handwriting' && (() => {
              const targetClean = getHwTargetClean(currentQuestion);
              const { boxCount } = buildCharBoxLayout(targetClean);
              const prefixLen = DIFFICULTY_CONFIG[difficulty].spellingPrefixLen;
              const filledCount = hwBoxStrokes.filter(b => b && b.length > 0).length;

              return (
                <div className="relative z-10 space-y-3">
                  <div className="text-center text-xs font-mono text-[#594E78] dark:text-purple-300/75">
                    {prefixLen > 0 ? (
                      <>
                        頭文字ヒント:{' '}
                        <strong className="text-purple-700 dark:text-purple-300">
                          {targetClean.slice(0, prefixLen)}...
                        </strong>{' '}
                        ({boxCount}文字)
                      </>
                    ) : (
                      <>文字数ヒントのみ: {boxCount}文字</>
                    )}
                  </div>

                  <HandwritingCharBoxPad
                    key={`quiz-hw-box-${currentIdx}-${currentQuestion.target.id}`}
                    targetClean={targetClean}
                    boxStrokes={hwBoxStrokes}
                    onChangeBoxStrokes={setHwBoxStrokes}
                    penSettings={quizPenSettings}
                    isDark={theme === 'dark'}
                    disabled={hwSubmitted || hwIsJudging}
                    boxVerdicts={hwSubmitted ? hwBoxVerdicts : undefined}
                    showRevealGhost={hwSubmitted}
                    onAutoJudgeRequest={() => handleHandwritingJudge()}
                    onBoxHeightChange={h => {
                      hwBoxHeightRef.current = h;
                    }}
                  />

                  {/* Instant judge & verdict bar */}
                  <div
                    className={`rounded-2xl border-2 px-4 py-3 space-y-2.5 transition-colors ${
                      hwSubmitted && isCorrectAnswer === true
                        ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/45'
                        : hwSubmitted && isCorrectAnswer === false
                        ? 'border-rose-500 bg-rose-50/80 dark:bg-rose-950/45'
                        : 'border-purple-200/65 dark:border-purple-400/18 bg-purple-50/70 dark:bg-[#261F47]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        {!hwSubmitted ? (
                          <span className="text-xs font-bold text-[#645785] dark:text-purple-300">
                            {filledCount === 0
                              ? '各枠に1文字ずつ書いてください（最後の枠を書き終えるとすぐ判定）'
                              : hwIsJudging
                              ? '判定中...'
                              : `あと ${Math.max(0, boxCount - filledCount)} 枠で自動判定`}
                          </span>
                        ) : (
                          <>
                            {isCorrectAnswer === true && (
                              <div className="flex items-center gap-2 text-base font-black text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="w-5 h-5 shrink-0" />
                                <span>正解！</span>
                              </div>
                            )}
                            {isCorrectAnswer === false && (
                              <div className="flex items-center gap-2 text-base font-black text-rose-700 dark:text-rose-300">
                                <XCircle className="w-5 h-5 shrink-0" />
                                <span>不正解</span>
                              </div>
                            )}
                            <div className="grid grid-cols-2 gap-2.5 pt-1 max-w-lg">
                              {/* Left: what it judged */}
                              <div
                                className={`rounded-xl border px-3 py-2 ${
                                  isCorrectAnswer === true
                                    ? 'bg-emerald-100/70 dark:bg-emerald-900/35 border-emerald-400/60'
                                    : hwJudgedLetters
                                    ? 'bg-rose-100/70 dark:bg-rose-900/35 border-rose-400/60'
                                    : 'bg-white/70 dark:bg-[#19122B] border-purple-200/70 dark:border-purple-400/18'
                                }`}
                              >
                                <div className="text-[10px] font-bold text-[#645785] dark:text-purple-300 mb-0.5">
                                  判定
                                </div>
                                <div className="font-mono text-xl sm:text-2xl font-black tracking-wide break-all">
                                  {hwJudgedLetters ? (() => {
                                    let li = 0;
                                    return targetClean.split('').map((ch, idx) => {
                                      if (!/[a-zA-Z]/.test(ch)) {
                                        return (
                                          <span key={idx} className="text-[#645785] dark:text-purple-300">
                                            {ch}
                                          </span>
                                        );
                                      }
                                      const judged = hwJudgedLetters[li] ?? '_';
                                      const isMatch = hwBoxVerdicts[li] === 'correct';
                                      li++;
                                      return (
                                        <span
                                          key={idx}
                                          className={
                                            isMatch
                                              ? 'text-emerald-700 dark:text-emerald-300'
                                              : 'text-rose-600 dark:text-rose-300 underline decoration-2 underline-offset-4'
                                          }
                                        >
                                          {judged}
                                        </span>
                                      );
                                    });
                                  })() : (
                                    <span className="text-sm font-bold text-[#645785] dark:text-purple-300">
                                      —
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Right: correct answer */}
                              <div className="rounded-xl border border-emerald-400/60 bg-emerald-100/65 dark:bg-emerald-900/30 px-3 py-2">
                                <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 mb-0.5">
                                  正解
                                </div>
                                <div className="font-mono text-xl sm:text-2xl font-black tracking-wide text-emerald-700 dark:text-emerald-300 break-all">
                                  {targetClean}
                                </div>
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      {!hwSubmitted ? (
                        <div className="flex flex-wrap items-center gap-2 ml-auto">
                          <button
                            type="button"
                            onClick={handleHandwritingRevealAnswer}
                            disabled={hwIsJudging}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-purple-300 dark:border-purple-700 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 hover:bg-white dark:hover:bg-[#2A1E44] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                          >
                            答えだけ見る
                          </button>
                          <button
                            type="button"
                            onClick={e => handleHandwritingJudge(e)}
                            disabled={filledCount === 0 || hwIsJudging}
                            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-extrabold text-sm shadow-sm transition cursor-pointer whitespace-nowrap"
                          >
                            <span>{hwIsJudging ? '判定中...' : '今すぐ判定'}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 ml-auto">
                          <button
                            type="button"
                            onClick={handleHandwritingRetry}
                            className="min-h-[38px] px-3.5 py-2 rounded-xl border border-purple-300 dark:border-purple-700 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 hover:bg-white dark:hover:bg-[#2A1E44] cursor-pointer"
                          >
                            書き直す
                          </button>
                          <button
                            type="button"
                            onClick={handleHandwritingMarkWrong}
                            className={`min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                              isCorrectAnswer === false
                                ? 'bg-rose-600 border-rose-600 text-white'
                                : 'border-rose-400/80 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white text-rose-700 dark:text-rose-200'
                            }`}
                          >
                            × もう一度
                          </button>
                          <button
                            type="button"
                            onClick={e => handleHandwritingMarkCorrect(e)}
                            className={`min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                              isCorrectAnswer === true
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-emerald-500/80 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-600 hover:text-white text-emerald-700 dark:text-emerald-200'
                            }`}
                          >
                            ○ 正解にする
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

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
                    currentQuestion.optionLabelOverrides?.[opt.id] ??
                    (mode === 'en_to_jp' || mode === 'listening' || mode === 'survival'
                      ? formatWordMeaningOption(opt)
                      : stripWordMarkup(opt.word));

                  let btnStyle =
                    'bg-purple-50/60 dark:bg-[#261F47] border-purple-200/65 dark:border-purple-400/18 hover:border-purple-400 text-[#1E1638] dark:text-purple-100';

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
                      onClick={e => handleAnswerMultipleChoice(String(opt.id), e)}
                      className={`p-3 sm:p-4 rounded-2xl border-2 text-left transition flex items-start gap-2.5 sm:gap-3 cursor-pointer ${btnStyle}`}
                    >
                      <span className="w-6 h-6 rounded-lg bg-white dark:bg-[#2F2657] border border-purple-200 dark:border-purple-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 text-purple-700 dark:text-purple-300">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="text-xs sm:text-base font-semibold leading-snug block">
                          {label}
                        </span>
                        {(mode === 'jp_to_en' || mode === 'example_fill') && !isIdiom && !isSyntax && (
                          <span className="font-ipa text-[11px] text-purple-700/80 dark:text-purple-300/80 font-normal block mt-0.5">
                            {getWordPhonetic(opt)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}

                {/* 5th Option: この中にはない (Hidden on easy difficulty) */}
                {DIFFICULTY_CONFIG[difficulty].noneRatio > 0 && (() => {
                  const isNoneTarget = currentQuestion.isNoneCorrect;
                  const isNoneChosen = selectedChoiceKey === 'NONE';
                  let noneStyle =
                    'bg-purple-100/50 dark:bg-[#2A224D] border-dashed border-purple-300 dark:border-purple-700 hover:border-purple-500 text-[#3D2B5A] dark:text-purple-100';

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
                      onClick={e => handleAnswerMultipleChoice('NONE', e)}
                      className={`sm:col-span-2 p-3 sm:p-3.5 rounded-2xl border-2 text-left transition flex items-center gap-2.5 sm:gap-3 cursor-pointer ${noneStyle}`}
                    >
                      <span className="w-6 h-6 rounded-lg bg-white dark:bg-[#2F2657] border border-purple-200 dark:border-purple-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 text-purple-700 dark:text-purple-300">
                        5
                      </span>
                      <span className="text-xs sm:text-sm font-bold">この中にはない</span>
                    </button>
                  );
                })()}
              </div>
            )}

            {/* Explanation after answering (Compact verdict + on-demand detail toggle) */}
            {hasAnsweredCurrent && (
              <div className="relative z-10 pt-4 border-t border-purple-200/55 dark:border-purple-400/15 space-y-3 animate-card-enter">
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border-2 ${
                    isCorrectAnswer
                      ? 'bg-emerald-500 text-white border-emerald-400 shadow-md shadow-emerald-500/20'
                      : 'bg-rose-600 text-white border-rose-500 shadow-md shadow-rose-500/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5 font-extrabold text-sm sm:text-base min-w-0 flex-1">
                    {isCorrectAnswer ? (
                      <>
                        <CheckCircle2 className="w-6 h-6 text-white shrink-0" />
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-base sm:text-lg font-black">
                            ○ 正解！
                            {currentQuestion.isNoneCorrect && (
                              <span className="font-semibold ml-1.5 text-xs sm:text-sm text-emerald-50">
                                （本来の答え: {stripWordMarkup(currentQuestion.target.word)} / {currentQuestion.primaryMeaning}）
                              </span>
                            )}
                            {mode === 'sentence_order' &&
                              sentenceExtraWordMode &&
                              currentQuestion.extraDistractorWord && (
                                <span className="font-semibold ml-1.5 text-xs sm:text-sm text-emerald-50">
                                  （いらない単語: {currentQuestion.extraDistractorWord}）
                                </span>
                              )}
                          </span>
                          {autoMasteredWordId === currentQuestion.target.id && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/25 text-white text-[11px] font-extrabold">
                              3回正解で自動習得済み！
                            </span>
                          )}
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-6 h-6 text-white shrink-0" />
                        <span className="break-words">
                          <strong className="text-base sm:text-lg font-black mr-2">× 不正解</strong>
                          {mode === 'sentence_order' && currentQuestion.orderedWords ? (
                            <span className="text-xs sm:text-sm font-semibold text-rose-50">
                              正解:{' '}
                              <strong className="underline">
                                {currentQuestion.orderedWords.join(' ')}
                                {currentQuestion.sentencePunctuation || ''}
                              </strong>
                              {sentenceExtraWordMode && currentQuestion.extraDistractorWord && (
                                <span className="ml-2">
                                  （いらない単語: <strong>{currentQuestion.extraDistractorWord}</strong>）
                                </span>
                              )}
                            </span>
                          ) : currentQuestion.isNoneCorrect ? (
                            <span className="text-xs sm:text-sm font-semibold text-rose-50">
                              正解は <strong className="underline">「この中にはない」</strong>
                              （本来の答え: {stripWordMarkup(currentQuestion.target.word)} /{' '}
                              {currentQuestion.primaryMeaning}）
                            </span>
                          ) : (
                            <span className="text-xs sm:text-sm font-semibold text-rose-50">
                              正解は{' '}
                              <strong className="underline">
                                {stripWordMarkup(currentQuestion.target.word)}
                              </strong>{' '}
                              （{currentQuestion.primaryMeaning}）
                            </span>
                          )}
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    onClick={handleNextQuestion}
                    className="px-3.5 sm:px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0"
                  >
                    <span>
                      {(mode === 'survival' && lives <= 0) || currentIdx + 1 >= questions.length
                        ? '結果を見る'
                        : '次の問題へ'}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-baseline gap-2.5 flex-wrap min-w-0">
                    <span className="font-editorial text-lg font-extrabold text-[#1E1638] dark:text-white">
                      {stripWordMarkup(currentQuestion.target.word)}
                    </span>
                    {!isIdiom && !isSyntax && (
                      <span className="font-ipa text-xs sm:text-sm font-medium text-purple-700/90 dark:text-purple-300/90">
                        {getWordPhonetic(currentQuestion.target)}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-[#594E78] dark:text-purple-200/85">
                      {currentQuestion.primaryMeaning}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsExplanationOpen(o => !o)}
                    className="px-3 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/20 bg-purple-50/70 dark:bg-[#261F47] hover:border-purple-400 text-xs font-bold text-purple-700 dark:text-purple-200 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{isExplanationOpen ? '詳細を閉じる' : '解説の詳細を表示'}</span>
                    {isExplanationOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {isExplanationOpen && (
                  <div className="animate-card-enter">
                    <WordEntriesCard item={currentQuestion.target} dataset={dataset} showExamples={true} showInsights={true} compact={true} />
                  </div>
                )}
              </div>
            )}
            </div>
          </div>
        </main>
      )}

      {/* STAGE 3: RESULT */}
      {stage === 'result' && (
        <main key="quiz-result" className="animate-view-slide-in flex-1 max-w-3xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
          <div className="relative overflow-hidden bg-white/95 dark:bg-[#1F183B] border border-purple-200 dark:border-purple-800 rounded-3xl p-5 sm:p-8 text-center shadow-xl space-y-5 sm:space-y-6 animate-pop-spring">

            <div className="relative z-10 w-16 h-16 rounded-2xl bg-purple-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-purple-500/25">
              <Award className="w-8 h-8" />
            </div>

            <div className="relative z-10 space-y-1">
              <div className="text-xs font-mono font-bold uppercase tracking-widest text-purple-600 dark:text-purple-400">
                QUEST CHALLENGE COMPLETE
              </div>
              <h2 className="font-editorial text-3xl font-bold text-[#1E1638] dark:text-white">
                {score.toLocaleString()} <span className="text-lg font-normal text-[#645785]">pt</span>
              </h2>
              <p className="text-sm text-[#594E78] dark:text-purple-200/75">
                ベストスコア: <strong className="text-[#1E1638] dark:text-white">{bestScore.toLocaleString()} pt</strong> · 学習記録と経験値XPが更新されました
              </p>
            </div>

            <div className="relative z-10 grid grid-cols-3 gap-3 max-w-md mx-auto">
              <div className="p-3.5 rounded-2xl bg-purple-50/80 dark:bg-[#261F47] border border-purple-200 dark:border-purple-400/15">
                <div className="text-[11px] text-[#594E78] dark:text-purple-300/75">クリア / 正解</div>
                <div className="text-xl font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                  {correctCount}/{mode === 'match' ? matchTotalPairs : questions.length}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-purple-50/80 dark:bg-[#261F47] border border-purple-200 dark:border-purple-400/15">
                <div className="text-[11px] text-[#594E78] dark:text-purple-300/75">達成率</div>
                <div className="text-xl font-mono font-extrabold text-[#1E1638] dark:text-white">
                  {(mode === 'match' ? matchTotalPairs : questions.length) > 0
                    ? Math.round(
                        (correctCount / (mode === 'match' ? matchTotalPairs : questions.length)) * 100
                      )
                    : 0}
                  %
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-purple-50/80 dark:bg-[#261F47] border border-purple-200 dark:border-purple-400/15">
                <div className="text-[11px] text-[#594E78] dark:text-purple-300/75">最大コンボ</div>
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
                className="px-5 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-2 shadow-md transition cursor-pointer"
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

            {missedWords.length > 0 && (
              <div className="relative z-10 pt-3 border-t border-purple-100 dark:border-purple-400/15 space-y-2">
                <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  形式を変えて間違えた {missedWords.length} 語を即リベンジ
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {(
                    [
                      { mode: 'en_to_jp', label: '5択 (英→日)' },
                      { mode: 'jp_to_en', label: '5択 (日→英)' },
                      { mode: 'spelling', label: 'スペル記述' },
                      { mode: 'handwriting', label: '手書き4本線' },
                      { mode: 'example_fill', label: '例文穴埋め' },
                      { mode: 'flashcard', label: 'フラッシュカード' },
                    ] as Array<{ mode: QuizMode; label: string }>
                  ).map(opt => (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() => startQuiz(missedWords, opt.mode)}
                      className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 hover:border-rose-500 text-rose-800 dark:text-rose-200 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {missedWords.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#1E1638] dark:text-white">
                復習チェックリスト ({missedWords.length}語)
              </h3>
              <div className="space-y-3">
                {missedWords.map((mw, i) => {
                  const mwMiss = missCounts[mw.id] || 0;
                  const mwCorrect = wordCorrectCounts[mw.id] || 0;
                  const mwHighMiss = isRepeatedlyMissed(mw.id, missCounts);
                  return (
                  <div
                    key={`${mw.id}-${i}`}
                    className={`rounded-2xl p-4 space-y-2 shadow-sm border ${
                      mwHighMiss
                        ? 'bg-rose-50/45 dark:bg-[#241220]/90 border-rose-400/80 dark:border-rose-700/80'
                        : 'bg-white/95 dark:bg-[#1F183B] border-purple-200 dark:border-purple-400/15'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                        <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                          No.{mw.id}
                        </span>
                        {mwHighMiss && (
                          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-600 text-white">
                            要注意
                          </span>
                        )}
                        <span className="font-editorial text-xl font-bold text-[#1E1638] dark:text-white">
                          <RichBoldText text={mw.word} />
                        </span>
                        {!isIdiom && !isSyntax && (
                          <span className="font-ipa text-xs sm:text-sm font-medium text-purple-700/90 dark:text-purple-300/90">
                            {getWordPhonetic(mw)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <WordStatusButtons
                          wordId={mw.id}
                          status={getStatusForWord(mw.id)}
                          missCount={mwMiss}
                          correctCount={mwCorrect}
                          onSelectStatus={handleSelectWordStatus}
                          size="xs"
                        />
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
                    <WordEntriesCard item={mw} dataset={dataset} showExamples={true} showInsights={true} compact={true} />
                  </div>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      )}
    </div>
  );
};
