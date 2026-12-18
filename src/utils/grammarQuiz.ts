import { GrammarSentenceItem } from '../types';
import { splitByBackslash, stripWordMarkup } from './wordFormat';

export type GrammarQuizMode =
  | 'scramble'
  | 'cloze_choice'
  | 'cloze_typing'
  | 'translation_mcq'
  | 'composition_typing'
  | 'mixed';

export type ConcreteGrammarQuizType = Exclude<GrammarQuizMode, 'mixed'>;

export interface ScrambleTile {
  uid: string;
  text: string;
}

export interface GrammarQuizQuestion {
  id: string;
  item: GrammarSentenceItem;
  type: ConcreteGrammarQuizType;
  /** Prompt Japanese meaning (paired primary segment) */
  promptJp: string;
  /** Raw English with `**...**` preserved for explanation feedback */
  targetRawEn: string;
  /** Clean plain English sentence without markup or brackets */
  targetPlainEn: string;
  /** Ending punctuation kept fixed outside scramble/blank tiles */
  endingPunctuation: string;
  /** For scramble mode */
  scrambleTiles?: ScrambleTile[];
  correctTokenOrder?: string[];
  /** For cloze_choice and cloze_typing */
  blankedSentence?: string;
  blankAnswer?: string;
  acceptedBlankAnswers?: string[];
  /** For cloze_choice and translation_mcq */
  options?: string[];
  correctOptionIndex?: number;
  /** Direction for translation_mcq */
  mcqDirection?: 'jp_to_en' | 'en_to_jp';
  /** Hint text for typing modes */
  hintText?: string;
  /** Whether the blank came explicitly from a `**...**` bold marker */
  isBoldMarkerTarget?: boolean;
}

const CONTRACTION_EQUIV: Array<[string, string]> = [
  ["isn't", 'is not'],
  ["aren't", 'are not'],
  ["wasn't", 'was not'],
  ["weren't", 'were not'],
  ["don't", 'do not'],
  ["doesn't", 'does not'],
  ["didn't", 'did not'],
  ["can't", 'cannot'],
  ["couldn't", 'could not'],
  ["won't", 'will not'],
  ["wouldn't", 'would not'],
  ["shouldn't", 'should not'],
  ["mustn't", 'must not'],
  ["haven't", 'have not'],
  ["hasn't", 'has not'],
  ["hadn't", 'had not'],
  ["i'm", 'i am'],
  ["you're", 'you are'],
  ["we're", 'we are'],
  ["they're", 'they are'],
  ["he's", 'he is'],
  ["she's", 'she is'],
  ["it's", 'it is'],
  ["there's", 'there is'],
  ["that's", 'that is'],
  ["i'll", 'i will'],
  ["you'll", 'you will'],
  ["we'll", 'we will'],
  ["they'll", 'they will'],
  ["he'll", 'he will'],
  ["she'll", 'she will'],
  ["i've", 'i have'],
  ["you've", 'you have'],
  ["we've", 'we have'],
  ["they've", 'they have'],
  ["i'd", 'i would'],
  ["you'd", 'you would'],
  ["let's", 'let us'],
];

const CONFUSION_GROUPS: string[][] = [
  ['is', 'are', 'am', 'was', 'were', 'be', 'been'],
  ['is not', 'are not', 'was not', 'were not', 'does not', 'did not'],
  ["isn't", "aren't", "wasn't", "weren't", "doesn't", "didn't"],
  ['do', 'does', 'did', 'done', 'doing'],
  ['have', 'has', 'had', 'having'],
  ['can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must'],
  ['cannot', 'must not', 'may not', 'should not', 'need not'],
  ["can't", "couldn't", "won't", "wouldn't", "shouldn't", "mustn't"],
  ['who', 'whom', 'whose', 'which', 'that', 'what', 'where', 'when', 'why', 'how'],
  ['in', 'on', 'at', 'by', 'for', 'with', 'from', 'to', 'of', 'about', 'into', 'until', 'since', 'during'],
  ['a', 'an', 'the'],
  ['this', 'that', 'these', 'those'],
  ['some', 'any', 'many', 'much', 'few', 'little', 'a few', 'a little', 'several', 'enough'],
  ['all', 'every', 'each', 'both', 'either', 'neither', 'none'],
  ['always', 'usually', 'often', 'sometimes', 'seldom', 'rarely', 'never', 'ever', 'already', 'yet', 'still', 'just'],
  ['and', 'but', 'or', 'so', 'because', 'although', 'though', 'if', 'unless', 'while', 'when', 'before', 'after', 'since'],
  ['however', 'therefore', 'moreover', 'besides', 'otherwise', 'meanwhile'],
  ['too', 'very', 'so', 'quite', 'rather', 'enough'],
  ['there', 'here', 'it'],
  ['i', 'my', 'me', 'mine', 'myself'],
  ['he', 'his', 'him', 'himself'],
  ['she', 'her', 'hers', 'herself'],
  ['they', 'their', 'them', 'theirs', 'themselves'],
  ['we', 'our', 'us', 'ours', 'ourselves'],
  ['you', 'your', 'yours', 'yourself'],
];

const PRIORITY_GRAMMAR_TOKENS = new Set(
  CONFUSION_GROUPS.flat().map(t => t.toLowerCase())
);

/**
 * Strips `[alt]` annotations and optional parenthetical notes like `(I'm going)` from raw English
 * so scramble & typing exercises have a single clean canonical sentence.
 */
export function stripBracketAlternatives(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/^[―\-–—]+\s*/, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.?!;:])/g, '$1')
    .trim();
}

/**
 * Picks the best primary English/Japanese variation pair from an item.
 * If a variation contains `**...**`, prioritizes the first non-reply variation with `**...**` for cloze focus.
 */
export function pickPrimaryPair(item: GrammarSentenceItem, preferBold = false): {
  rawEn: string;
  plainEn: string;
  jp: string;
} {
  const enParts = splitByBackslash(item.exampleEn);
  const jpParts = splitByBackslash(item.meaningJp);

  let chosenIdx = 0;
  if (preferBold) {
    const boldIdx = enParts.findIndex(p => p.includes('**') && !p.trim().startsWith('―'));
    if (boldIdx >= 0) {
      chosenIdx = boldIdx;
    } else {
      const anyBoldIdx = enParts.findIndex(p => p.includes('**'));
      if (anyBoldIdx >= 0) chosenIdx = anyBoldIdx;
    }
  }

  const rawEn = enParts[chosenIdx] || enParts[0] || item.exampleEn;
  const plainEn = stripBracketAlternatives(stripWordMarkup(rawEn));
  const rawJp = jpParts[chosenIdx] || jpParts[0] || item.meaningJp;
  const cleanJp = stripWordMarkup(rawJp).replace(/^[―\-–—]+\s*/, '').trim();

  return {
    rawEn: rawEn.replace(/^[―\-–—]+\s*/, '').trim(),
    plainEn: plainEn || stripWordMarkup(rawEn),
    jp: cleanJp || stripWordMarkup(item.meaningJp),
  };
}

export function normalizeGrammarInput(text: string): string {
  let s = text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[,.?!;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [contracted, expanded] of CONTRACTION_EQUIV) {
    const re = new RegExp(`\\b${contracted.replace("'", "\\'")}\\b`, 'g');
    s = s.replace(re, expanded);
  }
  return s.replace(/\s+/g, ' ').trim();
}

export function isGrammarTextEquivalent(userInput: string, expected: string, extraAccepted: string[] = []): boolean {
  const normUser = normalizeGrammarInput(userInput);
  if (!normUser) return false;
  if (normUser === normalizeGrammarInput(expected)) return true;
  return extraAccepted.some(alt => normalizeGrammarInput(alt) === normUser);
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function extractEndingPunctuation(sentence: string): { body: string; punct: string } {
  const match = sentence.match(/^(.+?)([.?!]+)$/);
  if (match) {
    return { body: match[1].trim(), punct: match[2] };
  }
  return { body: sentence.trim(), punct: '' };
}

function tokenizeSentenceForScramble(sentence: string): { tokens: string[]; punct: string } {
  const { body, punct } = extractEndingPunctuation(sentence);
  // Keep commas attached to preceding word or split clean whitespace chunks
  const rawTokens = body.split(/\s+/).filter(Boolean);
  return { tokens: rawTokens, punct };
}

function matchCasing(template: string, candidate: string): string {
  if (!template || !candidate) return candidate;
  if (template[0] === template[0].toUpperCase() && template[0] !== template[0].toLowerCase()) {
    return candidate.charAt(0).toUpperCase() + candidate.slice(1);
  }
  return candidate.toLowerCase();
}

function pickConfusionDistractors(answer: string, poolSentences: string[]): string[] {
  const lower = answer.toLowerCase().replace(/[,.?!]/g, '');
  const distractors: string[] = [];

  for (const group of CONFUSION_GROUPS) {
    if (group.includes(lower)) {
      const candidates = shuffleArray(group.filter(w => w !== lower));
      for (const cand of candidates) {
        const cased = matchCasing(answer, cand);
        if (cased.toLowerCase() !== answer.toLowerCase() && !distractors.includes(cased)) {
          distractors.push(cased);
          if (distractors.length >= 3) return distractors;
        }
      }
    }
  }

  // Fallback: collect word tokens of similar length from the sentence pool
  const wordCount = answer.trim().split(/\s+/).length;
  const fallbackCandidates = shuffleArray(
    Array.from(
      new Set(
        poolSentences
          .flatMap(s => s.split(/\s+/))
          .map(w => w.replace(/^[("']+|[)"',.?!;:]+$/g, '').trim())
          .filter(w => w.length >= 2 && w.toLowerCase() !== lower && /^[a-zA-Z'’-]+$/.test(w))
      )
    )
  );

  if (wordCount === 1) {
    for (const cand of fallbackCandidates) {
      if (Math.abs(cand.length - answer.length) <= 3) {
        const cased = matchCasing(answer, cand);
        if (!distractors.some(d => d.toLowerCase() === cased.toLowerCase())) {
          distractors.push(cased);
          if (distractors.length >= 3) return distractors;
        }
      }
    }
  }

  // Generic safe fallback tokens
  const safePool = ['is', 'are', 'was', 'have', 'can', 'will', 'to', 'for', 'in', 'with', 'that', 'which'];
  for (const cand of shuffleArray(safePool)) {
    const cased = matchCasing(answer, cand);
    if (cased.toLowerCase() !== answer.toLowerCase() && !distractors.some(d => d.toLowerCase() === cased.toLowerCase())) {
      distractors.push(cased);
      if (distractors.length >= 3) break;
    }
  }

  return distractors.slice(0, 3);
}

function buildClozeFromPair(
  rawEn: string,
  plainEn: string,
  poolPlainSentences: string[]
): {
  blankedSentence: string;
  answer: string;
  acceptedAnswers: string[];
  options: string[];
  correctIndex: number;
  isBoldTarget: boolean;
} {
  // 1. Prefer explicit `**...**` marker in rawEn
  const cleanRawNoBrackets = stripBracketAlternatives(rawEn);
  const boldMatch = cleanRawNoBrackets.match(/\*\*([^*]+)\*\*/);
  let target = '';
  let blanked = '';
  let isBoldTarget = false;

  if (boldMatch && boldMatch[1].trim()) {
    target = stripWordMarkup(boldMatch[1]).trim();
    isBoldTarget = true;
    let replacedFirst = false;
    blanked = stripWordMarkup(
      cleanRawNoBrackets.replace(/\*\*([^*]+)\*\*/g, (_, inner) => {
        if (!replacedFirst) {
          replacedFirst = true;
          return '( ______ )';
        }
        return inner;
      })
    );
  } else {
    // 2. Smart grammar token selection
    const words = plainEn.split(/\s+/).filter(Boolean);
    let targetIdx = -1;

    for (let i = 0; i < words.length; i++) {
      const cleanToken = words[i].replace(/[,.?!;:]/g, '').toLowerCase();
      if (PRIORITY_GRAMMAR_TOKENS.has(cleanToken)) {
        targetIdx = i;
        break;
      }
    }

    if (targetIdx === -1) {
      // Pick longest non-trivial word in middle if available
      let bestScore = -1;
      for (let i = 0; i < words.length; i++) {
        const cleanToken = words[i].replace(/[,.?!;:]/g, '');
        if (cleanToken.length >= 3 && i > 0) {
          const score = cleanToken.length;
          if (score > bestScore) {
            bestScore = score;
            targetIdx = i;
          }
        }
      }
    }

    if (targetIdx === -1) targetIdx = Math.max(0, words.length - 1);

    const rawToken = words[targetIdx] || '';
    const trailingPunct = rawToken.match(/([,.?!;:]+)$/)?.[1] || '';
    target = rawToken.replace(/[,.?!;:]+$/, '');
    blanked = words
      .map((w, idx) => (idx === targetIdx ? `( ______ )${trailingPunct}` : w))
      .join(' ');
  }

  const distractors = pickConfusionDistractors(target, poolPlainSentences);
  const options = shuffleArray([target, ...distractors]);
  const correctIndex = options.indexOf(target);

  // Collect contraction equivalents if applicable
  const acceptedAnswers = [target];
  const lower = target.toLowerCase();
  for (const [c, exp] of CONTRACTION_EQUIV) {
    if (lower === c) acceptedAnswers.push(exp);
    if (lower === exp) acceptedAnswers.push(c);
  }

  return {
    blankedSentence: blanked,
    answer: target,
    acceptedAnswers,
    options,
    correctIndex,
    isBoldTarget,
  };
}

function buildMaskHint(answer: string): string {
  return answer
    .split(/\s+/)
    .map(w => {
      const clean = w.replace(/[,.?!;:]/g, '');
      if (clean.length <= 1) return w;
      return `${clean[0]}${'_'.repeat(Math.max(1, clean.length - 1))}`;
    })
    .join(' ');
}

export function generateGrammarQuizQuestions(
  sourceItems: GrammarSentenceItem[],
  allPoolItems: GrammarSentenceItem[],
  mode: GrammarQuizMode,
  count: number
): GrammarQuizQuestion[] {
  if (sourceItems.length === 0) return [];

  const pool = allPoolItems.length >= 4 ? allPoolItems : sourceItems;
  const poolPlainSentences = pool.map(it => pickPrimaryPair(it).plainEn);

  // When cloze mode is chosen, prioritize sentences that already contain `**...**` markers
  // if enough exist in sourceItems, while still including others cleanly.
  const orderedSource =
    mode === 'cloze_choice' || mode === 'cloze_typing'
      ? [
          ...shuffleArray(sourceItems.filter(it => it.exampleEn.includes('**'))),
          ...shuffleArray(sourceItems.filter(it => !it.exampleEn.includes('**'))),
        ]
      : shuffleArray(sourceItems);

  const selected = orderedSource.slice(0, Math.min(count, orderedSource.length));
  const mixedRotation: ConcreteGrammarQuizType[] = [
    'cloze_choice',
    'scramble',
    'cloze_typing',
    'translation_mcq',
  ];

  return selected.map((item, idx) => {
    const concreteType: ConcreteGrammarQuizType =
      mode === 'mixed' ? mixedRotation[idx % mixedRotation.length] : mode;

    const preferBold = concreteType === 'cloze_choice' || concreteType === 'cloze_typing';
    const pair = pickPrimaryPair(item, preferBold);
    const { punct } = extractEndingPunctuation(pair.plainEn);

    if (concreteType === 'scramble') {
      const { tokens, punct: endPunct } = tokenizeSentenceForScramble(pair.plainEn);
      // Avoid 1-word scramble edge case by falling back cleanly
      if (tokens.length < 2) {
        const cloze = buildClozeFromPair(pair.rawEn, pair.plainEn, poolPlainSentences);
        return {
          id: `gq_${item.id}_${idx}`,
          item,
          type: 'cloze_choice',
          promptJp: pair.jp,
          targetRawEn: pair.rawEn,
          targetPlainEn: pair.plainEn,
          endingPunctuation: endPunct,
          blankedSentence: cloze.blankedSentence,
          blankAnswer: cloze.answer,
          acceptedBlankAnswers: cloze.acceptedAnswers,
          options: cloze.options,
          correctOptionIndex: cloze.correctIndex,
          isBoldMarkerTarget: cloze.isBoldTarget,
        };
      }

      const tiles: ScrambleTile[] = tokens.map((text, tIdx) => ({
        uid: `tile_${item.id}_${idx}_${tIdx}`,
        text,
      }));
      let scrambled = shuffleArray(tiles);
      if (
        scrambled.length > 1 &&
        scrambled.every((t, tIdx) => t.text === tokens[tIdx])
      ) {
        scrambled = [...scrambled.slice(1), scrambled[0]];
      }

      return {
        id: `gq_${item.id}_${idx}`,
        item,
        type: 'scramble',
        promptJp: pair.jp,
        targetRawEn: pair.rawEn,
        targetPlainEn: pair.plainEn,
        endingPunctuation: endPunct,
        scrambleTiles: scrambled,
        correctTokenOrder: tokens,
      };
    }

    if (concreteType === 'cloze_choice' || concreteType === 'cloze_typing') {
      const cloze = buildClozeFromPair(pair.rawEn, pair.plainEn, poolPlainSentences);
      return {
        id: `gq_${item.id}_${idx}`,
        item,
        type: concreteType,
        promptJp: pair.jp,
        targetRawEn: pair.rawEn,
        targetPlainEn: pair.plainEn,
        endingPunctuation: punct,
        blankedSentence: cloze.blankedSentence,
        blankAnswer: cloze.answer,
        acceptedBlankAnswers: cloze.acceptedAnswers,
        options: cloze.options,
        correctOptionIndex: cloze.correctIndex,
        hintText: `${buildMaskHint(cloze.answer)} (${cloze.answer.replace(/\s+/g, '').length}文字)`,
        isBoldMarkerTarget: cloze.isBoldTarget,
      };
    }

    if (concreteType === 'translation_mcq') {
      const mcqDirection: 'jp_to_en' | 'en_to_jp' = idx % 2 === 0 ? 'jp_to_en' : 'en_to_jp';
      const correctText = mcqDirection === 'jp_to_en' ? pair.plainEn : pair.jp;

      // Pick nearby or similar-length distractors for meaningful challenge
      const otherItems = pool.filter(p => p.id !== item.id);
      const sortedOthers = shuffleArray(otherItems).sort((a, b) => {
        const aPair = pickPrimaryPair(a);
        const bPair = pickPrimaryPair(b);
        const aLen = (mcqDirection === 'jp_to_en' ? aPair.plainEn : aPair.jp).length;
        const bLen = (mcqDirection === 'jp_to_en' ? bPair.plainEn : bPair.jp).length;
        return Math.abs(aLen - correctText.length) - Math.abs(bLen - correctText.length);
      });

      const distractors: string[] = [];
      for (const candItem of sortedOthers) {
        const candPair = pickPrimaryPair(candItem);
        const text = mcqDirection === 'jp_to_en' ? candPair.plainEn : candPair.jp;
        if (text !== correctText && !distractors.includes(text)) {
          distractors.push(text);
          if (distractors.length >= 3) break;
        }
      }

      const options = shuffleArray([correctText, ...distractors]);
      return {
        id: `gq_${item.id}_${idx}`,
        item,
        type: 'translation_mcq',
        promptJp: pair.jp,
        targetRawEn: pair.rawEn,
        targetPlainEn: pair.plainEn,
        endingPunctuation: punct,
        mcqDirection,
        options,
        correctOptionIndex: options.indexOf(correctText),
      };
    }

    // composition_typing
    const tokens = pair.plainEn.split(/\s+/).filter(Boolean);
    return {
      id: `gq_${item.id}_${idx}`,
      item,
      type: 'composition_typing',
      promptJp: pair.jp,
      targetRawEn: pair.rawEn,
      targetPlainEn: pair.plainEn,
      endingPunctuation: punct,
      hintText: `${tokens.length}語: ${buildMaskHint(pair.plainEn)}`,
    };
  });
}
