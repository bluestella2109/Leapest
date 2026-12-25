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

export interface TextbookDeckIndex {
  wordMap: Map<string, WordItem>;
  idiomPhrases: Array<{ item: WordItem; tokens: string[] }>;
  syntaxPhrases: Array<{ item: WordItem; tokens: string[] }>;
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

const SKIP_PHRASE_PLACEHOLDERS = new Set([
  'a',
  'b',
  's',
  'v',
  'o',
  'c',
  'sth',
  'sb',
  'do',
  'doing',
  'done',
  'one',
  'ones',
  "one's",
  'someone',
  'something',
  '人',
  '物',
  'こと',
  '形容詞',
  '副詞',
  '名詞',
  '動詞',
  '前置詞句',
  '原形',
  '過去分詞',
  '現在分詞',
  '比較級',
  '最上級',
]);

function normalizePhraseToTokens(raw: string): string[] {
  const cleaned = stripWordMarkup(raw)
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g, ' ')
    .replace(/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]+/g, ' ')
    .replace(/[～〜~…・《》+/,.;:!?'"“”‘’]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];
  const rawTokens = cleaned.split(' ').filter(Boolean);
  const filtered = rawTokens.filter(t => /^[a-z][a-z'-]*$/.test(t) && !SKIP_PHRASE_PLACEHOLDERS.has(t));
  // Keep multi-word phrases with at least 2 meaningful tokens
  return filtered.length >= 2 ? filtered : [];
}

/**
 * Very lightweight English function words that we skip when showing unsolicited deck links
 * (still clickable and tappable for details & custom marking!).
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
]);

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
    // Handle slash or comma variants like "center / centre"
    const variants = cleaned.split(/\s*[/,]\s*/).map(v => v.trim()).filter(Boolean);
    for (const v of variants) {
      if (!wordMap.has(v)) {
        wordMap.set(v, item);
      }
      // Also index single first word if it's purely alphabetical and not too short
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

  const idiomPhrases = idioms
    .map(item => ({ item, tokens: normalizePhraseToTokens(item.word) }))
    .filter(p => p.tokens.length >= 2)
    .sort((a, b) => b.tokens.length - a.tokens.length);

  const syntaxPhrases = syntaxItems
    .map(item => ({ item, tokens: normalizePhraseToTokens(item.word) }))
    .filter(p => p.tokens.length >= 2)
    .sort((a, b) => b.tokens.length - a.tokens.length);

  return { wordMap, idiomPhrases, syntaxPhrases, irregularToBase };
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

  // Strip possessive
  if (lower.endsWith("'s") && lower.length > 3) {
    push(lower.slice(0, -2));
  }

  // Plurals / 3rd person singular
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

  // Past tense / past participle
  if (lower.endsWith('ied') && lower.length > 4) {
    push(lower.slice(0, -3) + 'y');
  }
  if (lower.endsWith('ed') && lower.length > 3) {
    const stem = lower.slice(0, -2);
    push(stem);
    push(lower.slice(0, -1)); // loved -> love
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1)); // stopped -> stop
    }
  }

  // Gerund / present participle
  if (lower.endsWith('ing') && lower.length > 4) {
    const stem = lower.slice(0, -3);
    push(stem);
    push(stem + 'e'); // making -> make
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1)); // running -> run
    }
  }
  if (lower.endsWith('ying') && lower.length > 5) {
    push(lower.slice(0, -4) + 'ie'); // dying -> die
  }

  // Comparatives / superlatives / adverbs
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
    push(lower.slice(0, -2) + 'le'); // possibly -> possible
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
 * Matches a multi-word phrase (with small gap tolerance for "Sb"/"Sth" slots like "remind A of B")
 * against the sequence of word tokens in a sentence.
 */
function findPhraseMatchPositions(
  wordPositions: Array<{ tokenIndex: number; lower: string; lemmas: string[] }>,
  phraseTokens: string[]
): Array<[number, number]> {
  const matches: Array<[number, number]> = [];
  if (phraseTokens.length < 2 || wordPositions.length < phraseTokens.length) return matches;

  const first = phraseTokens[0];
  for (let i = 0; i < wordPositions.length; i++) {
    if (!wordPositions[i].lemmas.includes(first)) continue;

    let pos = i;
    let matchedAll = true;
    const hitIndices: number[] = [wordPositions[i].tokenIndex];

    for (let k = 1; k < phraseTokens.length; k++) {
      const target = phraseTokens[k];
      let foundAt = -1;
      // Allow up to 2 skipped words between consecutive phrase parts (e.g. "give it up", "remind me of")
      const maxJump = Math.min(wordPositions.length - 1, pos + 3);
      for (let j = pos + 1; j <= maxJump; j++) {
        if (wordPositions[j].lemmas.includes(target)) {
          foundAt = j;
          break;
        }
      }
      if (foundAt === -1) {
        matchedAll = false;
        break;
      }
      pos = foundAt;
      hitIndices.push(wordPositions[foundAt].tokenIndex);
    }

    if (matchedAll) {
      matches.push([hitIndices[0], hitIndices[hitIndices.length - 1]]);
      if (matches.length >= 2) break;
    }
  }

  return matches;
}

/**
 * Tokenizes a sentence and annotates every word with:
 * - textbook new-word highlight status
 * - user custom marker status
 * - matched wordbook item (`words`)
 * - matched idiom / syntax items (`idioms` / `syntax`)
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
      // Also allow irregular/inflected match in reverse (e.g., phrase has "kept" or "gave")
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

export interface KeyPhraseLike {
  phrase: string;
  meaning: string;
}

/**
 * Tokenizes a sentence and annotates every word with:
 * - textbook new-word highlight status
 * - user custom marker status
 * - quick basic dictionary meaning fallback
 * - matched wordbook item (`words`)
 * - matched idiom / syntax items (`idioms` / `syntax`)
 * - non-overlapping contiguous multi-word phrase spans (so multi-word expressions stay joined as 1 unit)
 */
export function matchSentence(
  sentenceText: string,
  newWords: TextbookNewWord[],
  customMarkersSet: Set<string>,
  deckIndex: TextbookDeckIndex,
  keyPhrases: KeyPhraseLike[] = []
): MatchedSentenceData {
  // Build map of new words (single word -> entry)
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

  // Split preserving whitespace tokens and word/punctuation tokens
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

  // Match multi-word textbook new words
  for (const nwPhrase of newWordPhrases) {
    const ranges = findPhraseMatchPositions(wordPositions, nwPhrase.tokens);
    for (const [startIdx, endIdx] of ranges) {
      for (let t = startIdx; t <= endIdx; t++) {
        if (tokens[t]?.isWord) {
          tokens[t].isNewWord = true;
          if (!tokens[t].newWordEntry) tokens[t].newWordEntry = nwPhrase.entry;
        }
      }
    }
  }

  // Match idioms
  const idiomsInSentence: WordItem[] = [];
  const seenIdiomIds = new Set<number>();
  for (const { item, tokens: phraseTokens } of deckIndex.idiomPhrases) {
    const ranges = findPhraseMatchPositions(wordPositions, phraseTokens);
    if (ranges.length === 0) continue;
    if (!seenIdiomIds.has(item.id)) {
      seenIdiomIds.add(item.id);
      idiomsInSentence.push(item);
    }
    const matchObj: DeckLookupMatch = {
      dataset: 'idioms',
      item,
      matchedLemma: phraseTokens.join(' '),
    };
    for (const [startIdx, endIdx] of ranges) {
      for (let t = startIdx; t <= endIdx; t++) {
        if (tokens[t]?.isWord && !tokens[t].idiomMatches.some(m => m.item.id === item.id)) {
          tokens[t].idiomMatches.push(matchObj);
        }
      }
    }
    if (idiomsInSentence.length >= 6) break;
  }

  // Match syntax items
  const syntaxInSentence: WordItem[] = [];
  const seenSyntaxIds = new Set<number>();
  for (const { item, tokens: phraseTokens } of deckIndex.syntaxPhrases) {
    const ranges = findPhraseMatchPositions(wordPositions, phraseTokens);
    if (ranges.length === 0) continue;
    if (!seenSyntaxIds.has(item.id)) {
      seenSyntaxIds.add(item.id);
      syntaxInSentence.push(item);
    }
    const matchObj: DeckLookupMatch = {
      dataset: 'syntax',
      item,
      matchedLemma: phraseTokens.join(' '),
    };
    for (const [startIdx, endIdx] of ranges) {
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
    priority: number; // higher wins on equal length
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

  // 2) Key phrases from built-in lesson (strip placeholders like "~", "one's", "A", "B", "do")
  for (const kp of keyPhrases) {
    const cleanedTokens = kp.phrase
      .replace(/[～〜~]/g, ' ')
      .replace(/\bone's\b/gi, ' ')
      .replace(/\b(sb|sth|someone|something|do|doing)\b/gi, ' ')
      .replace(/[.,!?;:"“”‘’()[\]]/g, ' ')
      .split(/\s+/)
      .map(s => s.trim().toLowerCase())
      .filter(t => /^[a-z][a-z'-]*$/.test(t) && !['a', 'b'].includes(t));

    if (cleanedTokens.length < 2) continue;

    // Try contiguous match of cleaned tokens directly
    const rawHasPlaceholder = /[～〜~]|\bone's\b|\b[AB]\b/.test(kp.phrase);
    if (!rawHasPlaceholder || cleanedTokens.length >= 2) {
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
  }

  // 3) Contiguous idioms from user's deck
  for (const { item, tokens: phraseTokens } of deckIndex.idiomPhrases) {
    if (!seenIdiomIds.has(item.id)) continue;
    const ranges = findContiguousPhrasePositions(
      wordPositions,
      phraseTokens,
      deckIndex.irregularToBase
    );
    for (const [startIdx, endIdx] of ranges) {
      candidates.push({
        id: `id_${item.id}_${startIdx}_${endIdx}`,
        startTokenIndex: startIdx,
        endTokenIndex: endIdx,
        text: getTokenSliceText(startIdx, endIdx) || stripWordMarkup(item.word),
        kind: 'idiom',
        dataset: 'idioms',
        item,
        wordCount: phraseTokens.length,
        priority: 2,
      });
    }
  }

  // 4) Contiguous syntax items from user's deck
  for (const { item, tokens: phraseTokens } of deckIndex.syntaxPhrases) {
    if (!seenSyntaxIds.has(item.id)) continue;
    const ranges = findContiguousPhrasePositions(
      wordPositions,
      phraseTokens,
      deckIndex.irregularToBase
    );
    for (const [startIdx, endIdx] of ranges) {
      candidates.push({
        id: `sy_${item.id}_${startIdx}_${endIdx}`,
        startTokenIndex: startIdx,
        endTokenIndex: endIdx,
        text: getTokenSliceText(startIdx, endIdx) || stripWordMarkup(item.word),
        kind: 'syntax',
        dataset: 'syntax',
        item,
        wordCount: phraseTokens.length,
        priority: 1,
      });
    }
  }

  // Sort longest first, then highest priority first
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
