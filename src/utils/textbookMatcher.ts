import { StudyDataset, WordItem } from '../types';
import { IRREGULAR_VERBS_LIST } from '../data/referenceData';
import { stripWordMarkup } from './wordFormat';
import { TextbookNewWord } from './textbookStorage';
import { QuickGlossaryEntry, lookupQuickGlossary } from './quickBasicGlossary';

export interface DeckLookupMatch {
  dataset: StudyDataset;
  item: WordItem;
  matchedLemma: string;
}

export interface PhraseMatch {
  dataset: 'idioms' | 'syntax';
  item: WordItem;
  phraseTokens: string[];
  startTokenIndex: number;
  endTokenIndex: number; // inclusive
}

interface CompiledPhrasePattern {
  item: WordItem;
  rawHeadword: string;
  /** Alternative literal/slot sequences (e.g. "even if (though) ~" -> [["even","if"], ["even","though"]]) */
  variants: Array<{
    tokens: string[];
    /** gapBefore[k] = min/max word tokens allowed immediately BEFORE tokens[k] (for k >= 1) */
    gaps: Array<{ min: number; max: number }>;
  }>;
  special?:
    | 'the_comp_the_comp'
    | 'all_the_comp'
    | 'comp_than_any_other'
    | 'comp_and_comp'
    | 'more_than_number'
    | 'less_than_number'
    | 'be_to_do';
}

export interface TextbookDeckIndex {
  wordMap: Map<string, WordItem>;
  idiomPatterns: CompiledPhrasePattern[];
  syntaxPatterns: CompiledPhrasePattern[];
  irregularToBase: Map<string, string>;
}

export interface MatchedPhraseSpan {
  id: string;
  startTokenIndex: number; // index in tokens[]
  endTokenIndex: number; // inclusive index in tokens[]
  text: string;
  kind: 'new_word' | 'key_phrase' | 'idiom' | 'syntax';
  meaning?: string;
  pos?: string;
  phonetic?: string;
  dataset?: 'idioms' | 'syntax';
  item?: WordItem;
  isNewWord?: boolean;
}

export interface SentenceToken {
  index: number;
  raw: string; // exact slice including whitespace/punctuation
  clean: string; // letters/apostrophe/hyphen stripped of outer punctuation
  lower: string;
  isWord: boolean;
  isNewWord: boolean;
  isCustomMarked: boolean;
  newWordEntry?: TextbookNewWord;
  quickGloss?: QuickGlossaryEntry | null;
  wordMatch?: DeckLookupMatch;
  idiomMatches: DeckLookupMatch[];
  syntaxMatches: DeckLookupMatch[];
}

export interface MatchedSentenceData {
  tokens: SentenceToken[];
  idiomsInSentence: WordItem[];
  syntaxInSentence: WordItem[];
  phraseSpans: MatchedPhraseSpan[];
}

function cleanSingleHeadword(raw: string): string {
  return stripWordMarkup(raw)
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[～〜~…・《》+①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[.,!?;:"“”‘’]/g, '')
    .trim();
}

/**
 * Pure function / structural words that alone cannot form a reliable idiom match.
 * Note: lowercase article "a" / "the" are KEPT inside literal phrases like "a number of",
 * "the number of", "in the end", "as a loan", so they are NOT stripped during parsing.
 */
const TRIVIAL_STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'is',
  'am',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'to',
  'of',
  'in',
  'on',
  'at',
  'for',
  'and',
  'or',
  'but',
  'if',
  'it',
  'its',
  'he',
  'she',
  'we',
  'they',
  'you',
  'i',
  'me',
  'my',
  'him',
  'her',
  'us',
  'our',
  'them',
  'their',
  'this',
  'that',
  'these',
  'those',
  'as',
  'by',
  'with',
  'from',
  'not',
  'no',
  'do',
  'does',
  'did',
  'has',
  'have',
  'had',
  'all',
  'so',
  'up',
  'out',
  'off',
  'more',
  'less',
  'than',
]);

/** Words ending in -er that are NOT comparatives */
const NON_COMPARATIVE_ER = new Set([
  'other',
  'another',
  'over',
  'under',
  'after',
  'before',
  'never',
  'ever',
  'whether',
  'either',
  'neither',
  'water',
  'paper',
  'number',
  'matter',
  'member',
  'owner',
  'scholar',
  'master',
  'monster',
  'sister',
  'brother',
  'mother',
  'father',
  'daughter',
  'summer',
  'winter',
  'silver',
  'flower',
  'dinner',
  'finger',
  'corner',
  'center',
  'centre',
  'power',
  'river',
  'border',
  'danger',
  'manner',
  'answer',
  'chapter',
  'character',
  'order',
  'leader',
  'reader',
  'writer',
  'teacher',
  'player',
  'worker',
  'maker',
  'user',
  'offer',
  'enter',
  'refer',
  'prefer',
  'differ',
  'suffer',
  'consider',
  'remember',
  'wonder',
  'discover',
  'recover',
  'cover',
  'deliver',
  'gather',
  'together',
  'rather',
  'however',
  'moreover',
  'forever',
  'whenever',
  'wherever',
  'whatever',
  'whoever',
  'therefore',
  'her',
  'their',
  'there',
  'here',
  'per',
  'user',
  'super',
  'upper',
  'inner',
  'outer',
  'former',
  'latter',
  'proper',
  'bitter',
  'butter',
  'letter',
  'tower',
  'shower',
  'lower',
  'layer',
  'viewer',
]);

const IRREGULAR_COMPARATIVES = new Set([
  'more',
  'less',
  'better',
  'worse',
  'farther',
  'further',
  'elder',
  'older',
  'greater',
  'larger',
  'smaller',
  'higher',
  'lower',
  'longer',
  'shorter',
  'earlier',
  'later',
  'easier',
  'harder',
  'faster',
  'slower',
  'closer',
  'safer',
  'sooner',
  'nearer',
  'stronger',
  'weaker',
  'deeper',
  'wider',
  'cheaper',
  'richer',
  'poorer',
  'younger',
  'bigger',
  'hotter',
  'colder',
  'warmer',
  'cooler',
]);

const NUMBER_WORDS = new Set([
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
  'hundred',
  'thousand',
  'million',
  'billion',
  'half',
  'quarter',
  'twice',
  'double',
  'triple',
  'several',
  'dozen',
  'dozens',
]);

const BE_FORMS = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being']);

function isComparativeWord(lower: string): boolean {
  if (!lower) return false;
  if (IRREGULAR_COMPARATIVES.has(lower)) return true;
  if (NON_COMPARATIVE_ER.has(lower)) return false;
  return lower.length >= 4 && /^[a-z]+er$/.test(lower);
}

function isQuantityToken(tok: SentenceToken | undefined): boolean {
  if (!tok) return false;
  const trimmed = tok.raw.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
  if (!trimmed) return false;
  if (/^\d/.test(trimmed)) return true;
  if (NUMBER_WORDS.has(trimmed.toLowerCase())) return true;
  return false;
}

/**
 * Checks whether a headword contains abstract Japanese grammar meta-labels
 * that cannot be matched safely with literal tokens.
 */
const UNMATCHABLE_TEMPLATE_RE =
  /比較級|最上級|数量|数詞|複数形|不可算|動名詞|不定詞|関係代名詞|接続詞|過去分詞|現在分詞|原形|形容詞|副詞|名詞|動詞|前置詞|節|金額|感情|肯定|否定/;

/**
 * Compiles an idiom/syntax headword into strict, case-aware token/slot patterns.
 * Returns null if the headword is an abstract template that cannot be matched reliably.
 */
function compilePhrasePattern(item: WordItem): CompiledPhrasePattern | null {
  const raw = stripWordMarkup(item.word).trim();
  if (!raw) return null;

  // Special semantic pattern handlers for high-frequency comparative & structural patterns
  if (/^the\s*比較級.*,\s*the\s*比較級/i.test(raw)) {
    return { item, rawHeadword: raw, variants: [], special: 'the_comp_the_comp' };
  }
  if (/^all\s+the\s*比較級/i.test(raw)) {
    return { item, rawHeadword: raw, variants: [], special: 'all_the_comp' };
  }
  if (/比較級\s*\+?\s*than\s+any\s+other/i.test(raw)) {
    return { item, rawHeadword: raw, variants: [], special: 'comp_than_any_other' };
  }
  if (/比較級\s+and\s+比較級/i.test(raw)) {
    return { item, rawHeadword: raw, variants: [], special: 'comp_and_comp' };
  }
  if (/^more\s+than\s*\+?\s*(数量|数詞)/i.test(raw)) {
    return { item, rawHeadword: raw, variants: [], special: 'more_than_number' };
  }
  if (/^less\s+than\s*\+?\s*(数量|数詞)/i.test(raw)) {
    return { item, rawHeadword: raw, variants: [], special: 'less_than_number' };
  }
  if (/^be\s+to\s+do$/i.test(raw)) {
    return { item, rawHeadword: raw, variants: [], special: 'be_to_do' };
  }

  // Strip trailing parenthetical grammar annotations like "(複数形)" or "(of)" from "the number of ~(複数形)"
  let cleaned = raw
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF][^)]*\)/g, ' ');

  // Reject any remaining abstract grammar templates
  if (UNMATCHABLE_TEMPLATE_RE.test(cleaned)) {
    return null;
  }

  // Reject trailing/leading question templates like "What is S like?"
  if (/\?$/.test(cleaned)) {
    return null;
  }

  // Handle single parenthetical English alternative like "even if (though) ~" -> ["even if ~", "even though ~"]
  // or optional modifier like "but (also)" -> ["but", "but also"]
  const candidateStrings: string[] = [];
  const altMatch = cleaned.match(/(\b[a-z]+\b)\s*\(([a-z]+)\)/i);
  if (altMatch) {
    // Include both the base phrase (dropping paren) and replacing preceding word with paren alternative
    candidateStrings.push(cleaned.replace(/\([^)]*\)/g, ' '));
    candidateStrings.push(cleaned.replace(altMatch[0], altMatch[2]));
    candidateStrings.push(cleaned.replace(altMatch[0], `${altMatch[1]} ${altMatch[2]}`));
  } else {
    candidateStrings.push(cleaned.replace(/\([^)]*\)/g, ' '));
  }

  // Helper to check if a raw-cased token represents a variable placeholder slot
  const isSlotToken = (tok: string): 'required' | 'optional' | null => {
    if (/^[～〜~…]+$/.test(tok)) return 'optional';
    if (/^(A|B|C|D|S|V|O|C'|Sb|Sth)$/.test(tok)) return 'required';
    if (/^(sb|sth|someone|something|one's|ones|人|物|こと)$/i.test(tok)) return 'required';
    if (/^(do|doing|done)$/i.test(tok)) return 'optional';
    return null;
  };

  const variants: CompiledPhrasePattern['variants'] = [];
  const seenKeys = new Set<string>();

  for (const candStr of candidateStrings) {
    const rawPieces = candStr
      .replace(/[～〜~]/g, ' ~ ')
      .replace(/[+/,.;:!?'"“”‘’《》・]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);

    const tokens: string[] = [];
    const gaps: Array<{ min: number; max: number }> = [];
    let pendingGapMin = 0;
    let pendingGapMax = 0;
    let hasSawFirstToken = false;

    for (const piece of rawPieces) {
      const slot = isSlotToken(piece);
      if (slot) {
        if (hasSawFirstToken) {
          if (slot === 'required') {
            pendingGapMin = Math.max(pendingGapMin, 1);
            pendingGapMax = Math.max(pendingGapMax, 3);
          } else {
            pendingGapMax = Math.max(pendingGapMax, 2);
          }
        }
        continue;
      }

      const lower = piece.toLowerCase();
      // Keep lowercase English words including articles "a", "an", "the"
      if (!/^[a-z][a-z'-]*$/.test(lower)) continue;

      if (hasSawFirstToken) {
        gaps.push({ min: pendingGapMin, max: pendingGapMax });
      }
      tokens.push(lower);
      hasSawFirstToken = true;
      pendingGapMin = 0;
      pendingGapMax = 0;
    }

    // Must have at least 2 literal words AND at least 1 meaningful (non-stopword) content word
    if (tokens.length < 2) continue;
    const contentWordCount = tokens.filter(t => !TRIVIAL_STOPWORDS.has(t)).length;
    if (contentWordCount === 0) continue;

    // Common modifiable noun idiom: "have [adj] access to" (e.g., "have easier access to")
    if (tokens[0] === 'have' && tokens[1] === 'access' && tokens[2] === 'to' && gaps[0]) {
      gaps[0] = { min: 0, max: 1 };
    }

    const key = `${tokens.join(' ')}|${gaps.map(g => `${g.min}-${g.max}`).join(',')}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    variants.push({ tokens, gaps });
  }

  if (variants.length === 0) return null;
  return { item, rawHeadword: raw, variants };
}

/**
 * Builds an in-memory lookup index from master words, idioms, and syntax items.
 */
export function buildTextbookDeckIndex(
  words: WordItem[],
  idioms: WordItem[] = [],
  syntaxItems: WordItem[] = []
): TextbookDeckIndex {
  const wordMap = new Map<string, WordItem>();

  for (const item of words) {
    const cleaned = cleanSingleHeadword(item.word);
    if (!cleaned) continue;
    const variants = cleaned.split(/\s*[/,]\s*/).map(v => v.trim()).filter(Boolean);
    for (const v of variants) {
      if (!wordMap.has(v)) {
        wordMap.set(v, item);
      }
      if (v.includes(' ')) continue;
      if (v.endsWith("'s")) {
        const stem = v.slice(0, -2);
        if (stem && !wordMap.has(stem)) wordMap.set(stem, item);
      }
    }
  }

  const irregularToBase = new Map<string, string>();
  for (const verb of IRREGULAR_VERBS_LIST) {
    const base = verb.base.toLowerCase();
    const forms = [verb.past, verb.pp, verb.ing, verb.third];
    for (const form of forms) {
      for (const part of form.toLowerCase().split(/\s*[/,]\s*/)) {
        const clean = part.trim();
        if (clean && clean !== base && !irregularToBase.has(clean)) {
          irregularToBase.set(clean, base);
        }
      }
    }
  }

  const idiomPatterns = idioms
    .map(compilePhrasePattern)
    .filter((p): p is CompiledPhrasePattern => p !== null)
    .sort((a, b) => {
      const aLen = a.variants[0]?.tokens.length ?? 0;
      const bLen = b.variants[0]?.tokens.length ?? 0;
      return bLen - aLen;
    });

  const syntaxPatterns = syntaxItems
    .map(compilePhrasePattern)
    .filter((p): p is CompiledPhrasePattern => p !== null)
    .sort((a, b) => {
      const aLen = a.variants[0]?.tokens.length ?? 0;
      const bLen = b.variants[0]?.tokens.length ?? 0;
      return bLen - aLen;
    });

  return { wordMap, idiomPatterns, syntaxPatterns, irregularToBase };
}

/**
 * Generates candidate base forms (lemmas) for an English surface token.
 */
export function getLemmaCandidates(lower: string, irregularToBase?: Map<string, string>): string[] {
  const candidates: string[] = [];
  const push = (w: string) => {
    if (w && w.length >= 2 && !candidates.includes(w)) {
      candidates.push(w);
    }
  };

  push(lower);

  if (irregularToBase?.has(lower)) {
    push(irregularToBase.get(lower)!);
  }

  if (lower.endsWith("'s") && lower.length > 3) {
    push(lower.slice(0, -2));
  }

  if (lower.endsWith('ies') && lower.length > 4) {
    push(lower.slice(0, -3) + 'y');
  }
  if (lower.endsWith('ves') && lower.length > 4) {
    push(lower.slice(0, -3) + 'f');
    push(lower.slice(0, -3) + 'fe');
  }
  if (lower.endsWith('es') && lower.length > 3) {
    push(lower.slice(0, -2));
    push(lower.slice(0, -1));
  }
  if (lower.endsWith('s') && lower.length > 2 && !lower.endsWith('ss')) {
    push(lower.slice(0, -1));
  }

  if (lower.endsWith('ied') && lower.length > 4) {
    push(lower.slice(0, -3) + 'y');
  }
  if (lower.endsWith('ed') && lower.length > 3) {
    const stem = lower.slice(0, -2);
    push(stem);
    push(lower.slice(0, -1));
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1));
    }
  }

  if (lower.endsWith('ing') && lower.length > 4) {
    const stem = lower.slice(0, -3);
    push(stem);
    push(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1));
    }
  }
  if (lower.endsWith('ying') && lower.length > 5) {
    push(lower.slice(0, -4) + 'ie');
  }

  if (lower.endsWith('ier') && lower.length > 4) {
    push(lower.slice(0, -3) + 'y');
  }
  if (lower.endsWith('iest') && lower.length > 5) {
    push(lower.slice(0, -4) + 'y');
  }
  if (lower.endsWith('er') && lower.length > 3) {
    push(lower.slice(0, -2));
    push(lower.slice(0, -1));
  }
  if (lower.endsWith('est') && lower.length > 4) {
    push(lower.slice(0, -3));
    push(lower.slice(0, -2));
  }
  if (lower.endsWith('ily') && lower.length > 4) {
    push(lower.slice(0, -3) + 'y');
  }
  if (lower.endsWith('ly') && lower.length > 3) {
    push(lower.slice(0, -2));
    push(lower.slice(0, -2) + 'le');
  }

  return candidates;
}

function lookupWordInIndex(lower: string, index: TextbookDeckIndex): DeckLookupMatch | undefined {
  if (!lower || TRIVIAL_STOPWORDS.has(lower)) return undefined;
  const candidates = getLemmaCandidates(lower, index.irregularToBase);
  for (const cand of candidates) {
    const found = index.wordMap.get(cand);
    if (found) {
      return {
        dataset: 'words',
        item: found,
        matchedLemma: cand,
      };
    }
  }
  return undefined;
}

/**
 * Finds exact contiguous multi-word phrase matches with zero gaps.
 */
export function findContiguousPhrasePositions(
  wordPositions: Array<{ tokenIndex: number; lower: string; lemmas: string[] }>,
  phraseTokens: string[],
  irregularToBase?: Map<string, string>
): Array<[number, number]> {
  const matches: Array<[number, number]> = [];
  const len = phraseTokens.length;
  if (len < 2 || wordPositions.length < len) return matches;

  const targetNorms = phraseTokens.map(pt => pt.toLowerCase());

  for (let i = 0; i <= wordPositions.length - len; i++) {
    let ok = true;
    for (let k = 0; k < len; k++) {
      const wp = wordPositions[i + k];
      const target = targetNorms[k];
      if (wp.lower === target || wp.lemmas.includes(target)) continue;
      if (irregularToBase?.get(target) && wp.lemmas.includes(irregularToBase.get(target)!)) {
        continue;
      }
      ok = false;
      break;
    }
    if (ok) {
      matches.push([wordPositions[i].tokenIndex, wordPositions[i + len - 1].tokenIndex]);
    }
  }
  return matches;
}

/**
 * Matches a compiled idiom/syntax pattern strictly against a tokenized sentence.
 * Returns both all matching ranges (for card chips) and contiguous-only ranges (for unbroken text spans).
 */
function matchCompiledPattern(
  pattern: CompiledPhrasePattern,
  tokens: SentenceToken[],
  wordPositions: Array<{ tokenIndex: number; lower: string; lemmas: string[] }>,
  irregularToBase: Map<string, string>
): { allRanges: Array<[number, number]>; contiguousRanges: Array<[number, number]> } {
  const allRanges: Array<[number, number]> = [];
  const contiguousRanges: Array<[number, number]> = [];

  if (pattern.special) {
    switch (pattern.special) {
      case 'the_comp_the_comp': {
        // Requires: "the [comparative] ..., the [comparative]"
        for (let i = 0; i + 1 < wordPositions.length; i++) {
          if (wordPositions[i].lower !== 'the') continue;
          if (!isComparativeWord(wordPositions[i + 1].lower)) continue;
          const firstEndTok = wordPositions[i + 1].tokenIndex;
          for (let j = i + 2; j + 1 < wordPositions.length; j++) {
            if (wordPositions[j].lower !== 'the') continue;
            if (!isComparativeWord(wordPositions[j + 1].lower)) continue;
            // Ensure there is a comma somewhere between the two halves
            let hasComma = false;
            for (let t = firstEndTok; t < wordPositions[j].tokenIndex; t++) {
              if (tokens[t]?.raw.includes(',')) {
                hasComma = true;
                break;
              }
            }
            if (hasComma) {
              allRanges.push([wordPositions[i].tokenIndex, wordPositions[j + 1].tokenIndex]);
              break;
            }
          }
        }
        return { allRanges, contiguousRanges };
      }

      case 'all_the_comp': {
        // Requires contiguous: "all the [comparative]"
        for (let i = 0; i + 2 < wordPositions.length; i++) {
          if (
            wordPositions[i].lower === 'all' &&
            wordPositions[i + 1].lower === 'the' &&
            isComparativeWord(wordPositions[i + 2].lower)
          ) {
            const range: [number, number] = [
              wordPositions[i].tokenIndex,
              wordPositions[i + 2].tokenIndex,
            ];
            allRanges.push(range);
            contiguousRanges.push(range);
          }
        }
        return { allRanges, contiguousRanges };
      }

      case 'comp_than_any_other': {
        for (let i = 0; i + 3 < wordPositions.length; i++) {
          if (
            isComparativeWord(wordPositions[i].lower) &&
            wordPositions[i + 1].lower === 'than' &&
            wordPositions[i + 2].lower === 'any' &&
            wordPositions[i + 3].lower === 'other'
          ) {
            const range: [number, number] = [
              wordPositions[i].tokenIndex,
              wordPositions[i + 3].tokenIndex,
            ];
            allRanges.push(range);
            contiguousRanges.push(range);
          }
        }
        return { allRanges, contiguousRanges };
      }

      case 'comp_and_comp': {
        for (let i = 0; i + 2 < wordPositions.length; i++) {
          if (
            isComparativeWord(wordPositions[i].lower) &&
            wordPositions[i + 1].lower === 'and' &&
            wordPositions[i].lower === wordPositions[i + 2].lower
          ) {
            const range: [number, number] = [
              wordPositions[i].tokenIndex,
              wordPositions[i + 2].tokenIndex,
            ];
            allRanges.push(range);
            contiguousRanges.push(range);
          }
        }
        return { allRanges, contiguousRanges };
      }

      case 'more_than_number':
      case 'less_than_number': {
        const firstWord = pattern.special === 'more_than_number' ? 'more' : 'less';
        const nextNonSpaceToken = (fromIdx: number): { idx: number; tok: SentenceToken } | null => {
          for (let t = fromIdx + 1; t < tokens.length; t++) {
            if (tokens[t]?.raw.trim()) return { idx: t, tok: tokens[t] };
          }
          return null;
        };
        for (let i = 0; i + 1 < wordPositions.length; i++) {
          if (wordPositions[i].lower === firstWord && wordPositions[i + 1].lower === 'than') {
            const afterThan = nextNonSpaceToken(wordPositions[i + 1].tokenIndex);
            const afterArticle =
              afterThan && (afterThan.tok.lower === 'a' || afterThan.tok.lower === 'an')
                ? nextNonSpaceToken(afterThan.idx)
                : null;
            const isQty =
              isQuantityToken(afterThan?.tok) ||
              (afterArticle !== null && isQuantityToken(afterArticle.tok));
            if (isQty) {
              const range: [number, number] = [
                wordPositions[i].tokenIndex,
                wordPositions[i + 1].tokenIndex,
              ];
              allRanges.push(range);
              contiguousRanges.push(range);
            }
          }
        }
        return { allRanges, contiguousRanges };
      }

      case 'be_to_do': {
        // Requires contiguous: "[be-form] to [base-verb]" (NOT "be trusted to keep")
        for (let i = 0; i + 1 < wordPositions.length; i++) {
          if (BE_FORMS.has(wordPositions[i].lower) && wordPositions[i + 1].lower === 'to') {
            const range: [number, number] = [
              wordPositions[i].tokenIndex,
              wordPositions[i + 1].tokenIndex,
            ];
            allRanges.push(range);
            contiguousRanges.push(range);
          }
        }
        return { allRanges, contiguousRanges };
      }
    }
  }

  for (const variant of pattern.variants) {
    const { tokens: targetTokens, gaps } = variant;
    const len = targetTokens.length;
    if (len < 2 || wordPositions.length < len) continue;

    const matchesTarget = (wp: { lower: string; lemmas: string[] }, target: string): boolean => {
      // Exact match for articles/short function words so "a" never matches "the" or inflections
      if (TRIVIAL_STOPWORDS.has(target) && !BE_FORMS.has(target)) {
        return wp.lower === target;
      }
      if (wp.lower === target || wp.lemmas.includes(target)) return true;
      const revBase = irregularToBase.get(target);
      if (revBase && wp.lemmas.includes(revBase)) return true;
      return false;
    };

    for (let i = 0; i < wordPositions.length; i++) {
      if (!matchesTarget(wordPositions[i], targetTokens[0])) continue;

      let curPos = i;
      let ok = true;
      let isStrictlyContiguous = true;

      for (let k = 1; k < len; k++) {
        const gapSpec = gaps[k - 1];
        const minStep = curPos + 1 + gapSpec.min;
        const maxStep = Math.min(wordPositions.length - 1, curPos + 1 + gapSpec.max);
        let foundAt = -1;

        for (let j = minStep; j <= maxStep; j++) {
          // Do not cross sentence-level comma/semicolon/period boundaries on multi-slot matches
          if (j > curPos + 1) {
            let blockedByPunct = false;
            for (let t = wordPositions[curPos].tokenIndex; t < wordPositions[j].tokenIndex; t++) {
              if (/[.;:!?]/.test(tokens[t]?.raw ?? '')) {
                blockedByPunct = true;
                break;
              }
            }
            if (blockedByPunct) break;
          }
          if (matchesTarget(wordPositions[j], targetTokens[k])) {
            foundAt = j;
            break;
          }
        }

        if (foundAt === -1) {
          ok = false;
          break;
        }
        if (foundAt !== curPos + 1) {
          isStrictlyContiguous = false;
        }
        curPos = foundAt;
      }

      if (ok) {
        const range: [number, number] = [
          wordPositions[i].tokenIndex,
          wordPositions[curPos].tokenIndex,
        ];
        allRanges.push(range);
        if (isStrictlyContiguous) {
          contiguousRanges.push(range);
        }
        if (allRanges.length >= 2) break;
      }
    }
  }

  return { allRanges, contiguousRanges };
}

export interface KeyPhraseLike {
  phrase: string;
  meaning: string;
}

/**
 * Tokenizes a sentence and annotates every word with:
 * - textbook new-word highlight status
 * - user custom marker status
 * - quick basic dictionary meaning fallback
 * - accurately validated matched wordbook/idiom/syntax items
 * - non-overlapping contiguous multi-word phrase spans (so multi-word expressions stay joined as 1 unit)
 */
export function matchSentence(
  sentenceText: string,
  newWords: TextbookNewWord[],
  customMarkersSet: Set<string>,
  deckIndex: TextbookDeckIndex,
  keyPhrases: KeyPhraseLike[] = []
): MatchedSentenceData {
  const newWordMap = new Map<string, TextbookNewWord>();
  const newWordPhrases: Array<{ entry: TextbookNewWord; tokens: string[] }> = [];

  for (const nw of newWords) {
    const clean = nw.word.toLowerCase().replace(/[^a-z'\s-]/g, '').trim();
    if (!clean) continue;
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      if (!newWordMap.has(parts[0])) newWordMap.set(parts[0], nw);
    } else if (parts.length >= 2) {
      newWordPhrases.push({ entry: nw, tokens: parts });
    }
  }

  const rawParts = sentenceText.split(/(\s+)/);
  const tokens: SentenceToken[] = [];
  const wordPositions: Array<{ tokenIndex: number; lower: string; lemmas: string[] }> = [];

  rawParts.forEach((part, idx) => {
    if (!part) return;
    const isWhitespace = /^\s+$/.test(part);
    if (isWhitespace) {
      tokens.push({
        index: idx,
        raw: part,
        clean: '',
        lower: '',
        isWord: false,
        isNewWord: false,
        isCustomMarked: false,
        idiomMatches: [],
        syntaxMatches: [],
      });
      return;
    }

    const coreMatch = part.match(/^([^A-Za-z0-9]*)([A-Za-z][A-Za-z'\-]*)([^A-Za-z0-9]*)$/);
    const clean = coreMatch ? coreMatch[2] : '';
    const lower = clean.toLowerCase();
    const isWord = Boolean(clean);

    let isNewWord = false;
    let isCustomMarked = false;
    let newWordEntry: TextbookNewWord | undefined;
    let wordMatch: DeckLookupMatch | undefined;

    if (isWord) {
      const lemmas = getLemmaCandidates(lower, deckIndex.irregularToBase);
      wordPositions.push({ tokenIndex: tokens.length, lower, lemmas });

      for (const cand of lemmas) {
        if (!newWordEntry && newWordMap.has(cand)) {
          isNewWord = true;
          newWordEntry = newWordMap.get(cand);
        }
        if (customMarkersSet.has(cand)) {
          isCustomMarked = true;
        }
      }
      if (customMarkersSet.has(lower)) {
        isCustomMarked = true;
      }

      wordMatch = lookupWordInIndex(lower, deckIndex);
    }

    const quickGloss = isWord ? lookupQuickGlossary(clean) : null;

    tokens.push({
      index: tokens.length,
      raw: part,
      clean,
      lower,
      isWord,
      isNewWord: isNewWord || isCustomMarked,
      isCustomMarked,
      newWordEntry,
      quickGloss,
      wordMatch,
      idiomMatches: [],
      syntaxMatches: [],
    });
  });

  // Match multi-word textbook new words (contiguous)
  for (const nwPhrase of newWordPhrases) {
    const ranges = findContiguousPhrasePositions(
      wordPositions,
      nwPhrase.tokens,
      deckIndex.irregularToBase
    );
    for (const [startIdx, endIdx] of ranges) {
      for (let t = startIdx; t <= endIdx; t++) {
        if (tokens[t]?.isWord) {
          tokens[t].isNewWord = true;
          if (!tokens[t].newWordEntry) tokens[t].newWordEntry = nwPhrase.entry;
        }
      }
    }
  }

  // Match idioms strictly
  const idiomsInSentence: WordItem[] = [];
  const idiomContiguousHits: Array<{ item: WordItem; ranges: Array<[number, number]> }> = [];
  const seenIdiomIds = new Set<number>();
  for (const pattern of deckIndex.idiomPatterns) {
    const { allRanges, contiguousRanges } = matchCompiledPattern(
      pattern,
      tokens,
      wordPositions,
      deckIndex.irregularToBase
    );
    if (allRanges.length === 0) continue;
    const { item } = pattern;
    if (!seenIdiomIds.has(item.id)) {
      seenIdiomIds.add(item.id);
      idiomsInSentence.push(item);
    }
    if (contiguousRanges.length > 0) {
      idiomContiguousHits.push({ item, ranges: contiguousRanges });
    }
    const matchObj: DeckLookupMatch = {
      dataset: 'idioms',
      item,
      matchedLemma: pattern.rawHeadword,
    };
    for (const [startIdx, endIdx] of allRanges) {
      for (let t = startIdx; t <= endIdx; t++) {
        if (tokens[t]?.isWord && !tokens[t].idiomMatches.some(m => m.item.id === item.id)) {
          tokens[t].idiomMatches.push(matchObj);
        }
      }
    }
    if (idiomsInSentence.length >= 6) break;
  }

  // Match syntax items strictly
  const syntaxInSentence: WordItem[] = [];
  const syntaxContiguousHits: Array<{ item: WordItem; ranges: Array<[number, number]> }> = [];
  const seenSyntaxIds = new Set<number>();
  for (const pattern of deckIndex.syntaxPatterns) {
    const { allRanges, contiguousRanges } = matchCompiledPattern(
      pattern,
      tokens,
      wordPositions,
      deckIndex.irregularToBase
    );
    if (allRanges.length === 0) continue;
    const { item } = pattern;
    if (!seenSyntaxIds.has(item.id)) {
      seenSyntaxIds.add(item.id);
      syntaxInSentence.push(item);
    }
    if (contiguousRanges.length > 0) {
      syntaxContiguousHits.push({ item, ranges: contiguousRanges });
    }
    const matchObj: DeckLookupMatch = {
      dataset: 'syntax',
      item,
      matchedLemma: pattern.rawHeadword,
    };
    for (const [startIdx, endIdx] of allRanges) {
      for (let t = startIdx; t <= endIdx; t++) {
        if (tokens[t]?.isWord && !tokens[t].syntaxMatches.some(m => m.item.id === item.id)) {
          tokens[t].syntaxMatches.push(matchObj);
        }
      }
    }
    if (syntaxInSentence.length >= 5) break;
  }

  // Build contiguous non-overlapping multi-word phrase spans (longest match first)
  interface SpanCandidate extends MatchedPhraseSpan {
    wordCount: number;
    priority: number;
  }
  const candidates: SpanCandidate[] = [];

  const getTokenSliceText = (startIdx: number, endIdx: number): string => {
    const parts: string[] = [];
    for (let t = startIdx; t <= endIdx; t++) {
      const raw = tokens[t]?.raw ?? '';
      if (t === startIdx) parts.push(raw.replace(/^[^A-Za-z0-9]+/, ''));
      else if (t === endIdx) parts.push(raw.replace(/[^A-Za-z0-9]+$/, ''));
      else parts.push(raw);
    }
    return parts.join('').replace(/\s+/g, ' ').trim();
  };

  // 1) Multi-word textbook new words (e.g., "Parthenon Marbles", "Rosetta Stone", "Benin Bronzes")
  for (const nwPhrase of newWordPhrases) {
    const ranges = findContiguousPhrasePositions(
      wordPositions,
      nwPhrase.tokens,
      deckIndex.irregularToBase
    );
    for (const [startIdx, endIdx] of ranges) {
      candidates.push({
        id: `nw_${startIdx}_${endIdx}`,
        startTokenIndex: startIdx,
        endTokenIndex: endIdx,
        text: getTokenSliceText(startIdx, endIdx) || nwPhrase.entry.word,
        kind: 'new_word',
        meaning: nwPhrase.entry.meaning,
        pos: nwPhrase.entry.pos,
        phonetic: nwPhrase.entry.phonetic,
        isNewWord: true,
        wordCount: nwPhrase.tokens.length,
        priority: 4,
      });
    }
  }

  // 2) Key phrases from built-in lesson (case-aware placeholder stripping, contiguous match)
  for (const kp of keyPhrases) {
    const cleanedTokens = kp.phrase
      .replace(/[～〜~]/g, ' ')
      .replace(/\bone's\b/gi, ' ')
      .replace(/\b(sb|sth|someone|something|do|doing)\b/gi, ' ')
      .replace(/[.,!?;:"“”‘’()[\]]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .filter(tok => !/^[ABCSVO]$/.test(tok))
      .map(s => s.toLowerCase())
      .filter(t => /^[a-z][a-z'-]*$/.test(t));

    if (cleanedTokens.length < 2) continue;
    const ranges = findContiguousPhrasePositions(
      wordPositions,
      cleanedTokens,
      deckIndex.irregularToBase
    );
    for (const [startIdx, endIdx] of ranges) {
      candidates.push({
        id: `kp_${startIdx}_${endIdx}`,
        startTokenIndex: startIdx,
        endTokenIndex: endIdx,
        text: getTokenSliceText(startIdx, endIdx) || kp.phrase,
        kind: 'key_phrase',
        meaning: kp.meaning,
        wordCount: cleanedTokens.length,
        priority: 3,
      });
    }
  }

  // 3) Strictly contiguous idioms from user's deck
  for (const { item, ranges } of idiomContiguousHits) {
    for (const [startIdx, endIdx] of ranges) {
      const wc = wordPositions.filter(w => w.tokenIndex >= startIdx && w.tokenIndex <= endIdx).length;
      candidates.push({
        id: `id_${item.id}_${startIdx}_${endIdx}`,
        startTokenIndex: startIdx,
        endTokenIndex: endIdx,
        text: getTokenSliceText(startIdx, endIdx) || stripWordMarkup(item.word),
        kind: 'idiom',
        dataset: 'idioms',
        item,
        wordCount: wc,
        priority: 2,
      });
    }
  }

  // 4) Strictly contiguous syntax items from user's deck
  for (const { item, ranges } of syntaxContiguousHits) {
    for (const [startIdx, endIdx] of ranges) {
      const wc = wordPositions.filter(w => w.tokenIndex >= startIdx && w.tokenIndex <= endIdx).length;
      candidates.push({
        id: `sy_${item.id}_${startIdx}_${endIdx}`,
        startTokenIndex: startIdx,
        endTokenIndex: endIdx,
        text: getTokenSliceText(startIdx, endIdx) || stripWordMarkup(item.word),
        kind: 'syntax',
        dataset: 'syntax',
        item,
        wordCount: wc,
        priority: 1,
      });
    }
  }

  candidates.sort((a, b) =>
    b.wordCount !== a.wordCount ? b.wordCount - a.wordCount : b.priority - a.priority
  );

  const claimed = new Set<number>();
  const phraseSpans: MatchedPhraseSpan[] = [];
  for (const cand of candidates) {
    let overlaps = false;
    for (let t = cand.startTokenIndex; t <= cand.endTokenIndex; t++) {
      if (claimed.has(t)) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;
    for (let t = cand.startTokenIndex; t <= cand.endTokenIndex; t++) {
      claimed.add(t);
    }
    phraseSpans.push({
      id: cand.id,
      startTokenIndex: cand.startTokenIndex,
      endTokenIndex: cand.endTokenIndex,
      text: cand.text,
      kind: cand.kind,
      meaning: cand.meaning,
      pos: cand.pos,
      phonetic: cand.phonetic,
      dataset: cand.dataset,
      item: cand.item,
      isNewWord: cand.isNewWord,
    });
  }

  phraseSpans.sort((a, b) => a.startTokenIndex - b.startTokenIndex);

  return { tokens, idiomsInSentence, syntaxInSentence, phraseSpans };
}
