/**
 * Fast client-side English Vocabulary Dictionary Helper for Leapest handwriting OCR.
 *
 * Uses the app's loaded English vocabulary list (plus a tiny set of core function words)
 * with confusion-weighted edit distance so ambiguous handwritten characters
 * (e.g. `tne` -> `the`, `rnake` -> `make`, `aple` -> `apple`, `c` vs `e`)
 * can be disambiguated cleanly when Dictionary Mode is enabled.
 */

export interface DictionarySuggestion {
  word: string;
  distance: number;
  exactMatch: boolean;
  score: number; // 0..1 combined similarity
}

const CORE_ENGLISH_WORDS = [
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with',
  'from', 'into', 'over', 'after', 'under', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can',
  'could', 'may', 'might', 'must', 'this', 'that', 'these', 'those', 'it', 'its', 'he', 'him',
  'his', 'she', 'her', 'they', 'them', 'their', 'we', 'us', 'our', 'you', 'your', 'not', 'no',
  'yes', 'all', 'some', 'any', 'more', 'most', 'very', 'just', 'only', 'also', 'even', 'back',
  'good', 'new', 'first', 'last', 'long', 'great', 'little', 'own', 'other', 'old', 'right',
  'big', 'high', 'small', 'large', 'next', 'early', 'young', 'important', 'few', 'public',
  'time', 'year', 'people', 'way', 'day', 'man', 'thing', 'woman', 'life', 'child', 'world',
  'school', 'state', 'family', 'student', 'group', 'country', 'problem', 'hand', 'part', 'place',
  'case', 'week', 'company', 'system', 'program', 'question', 'work', 'number', 'night', 'point',
  'home', 'water', 'room', 'mother', 'area', 'money', 'story', 'fact', 'month', 'lot', 'study',
  'book', 'eye', 'job', 'word', 'business', 'issue', 'side', 'kind', 'head', 'house', 'service',
  'friend', 'father', 'power', 'hour', 'game', 'line', 'end', 'member', 'law', 'car', 'city',
  'name', 'team', 'minute', 'idea', 'body', 'make', 'take', 'come', 'know', 'see', 'look',
  'give', 'use', 'find', 'tell', 'ask', 'seem', 'feel', 'try', 'leave', 'call', 'keep', 'let',
  'begin', 'help', 'talk', 'turn', 'start', 'show', 'hear', 'play', 'run', 'move', 'like',
  'live', 'believe', 'hold', 'bring', 'happen', 'write', 'provide', 'sit', 'stand', 'lose',
  'pay', 'meet', 'include', 'continue', 'set', 'learn', 'change', 'lead', 'understand', 'watch',
  'follow', 'stop', 'create', 'speak', 'read', 'allow', 'add', 'spend', 'grow', 'open', 'walk',
  'win', 'offer', 'remember', 'love', 'consider', 'appear', 'buy', 'wait', 'serve', 'die',
  'send', 'expect', 'build', 'stay', 'fall', 'cut', 'reach', 'kill', 'remain', 'apple', 'orange',
  'hello', 'thank', 'thanks', 'please', 'sorry', 'morning', 'evening', 'today', 'tomorrow',
];

// Common visual handwriting substitutions cost less than unrelated letters
const CONFUSABLE_SUB_GROUPS = [
  new Set(['a', 'o', 'e', 'c']),
  new Set(['b', 'd', 'h', 'k', 'l']),
  new Set(['p', 'q', 'g', 'y']),
  new Set(['u', 'v', 'w']),
  new Set(['n', 'm', 'r', 'h']),
  new Set(['i', 'l', 'j', 't', 'f']),
  new Set(['s', 'z']),
  new Set(['g', 'q', '9']),
];

function substitutionCost(a: string, b: string): number {
  if (a === b) return 0;
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  if (la === lb) return 0.15;
  for (const grp of CONFUSABLE_SUB_GROUPS) {
    if (grp.has(la) && grp.has(lb)) return 0.55;
  }
  return 1.0;
}

function weightedEditDistance(src: string, dst: string): number {
  const n = src.length;
  const m = dst.length;
  if (Math.abs(n - m) > 3) return 99;
  const prev = new Float32Array(m + 1);
  const curr = new Float32Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;

  for (let i = 1; i <= n; i++) {
    curr[0] = i;
    const ca = src[i - 1];
    for (let j = 1; j <= m; j++) {
      const cb = dst[j - 1];
      const cost = substitutionCost(ca, cb);
      curr[j] = Math.min(prev[j] + 0.9, curr[j - 1] + 0.9, prev[j - 1] + cost);
    }
    prev.set(curr);
  }
  return prev[m];
}

export interface DictionaryIndex {
  wordSet: Set<string>;
  byLength: Map<number, string[]>;
  size: number;
}

let cachedIndex: DictionaryIndex | null = null;
let cachedCount = -1;

/**
 * Builds (and caches) a lightweight index over the app's vocabulary words/phrases.
 */
export function buildHandwritingDictionaryIndex(rawWords: string[]): DictionaryIndex {
  if (cachedIndex && cachedCount === rawWords.length) {
    return cachedIndex;
  }
  const wordSet = new Set<string>();
  const byLength = new Map<number, string[]>();

  const add = (w: string) => {
    const clean = w.replace(/[^A-Za-z]/g, '').toLowerCase();
    if (!clean || clean.length < 1 || clean.length > 26) return;
    if (wordSet.has(clean)) return;
    wordSet.add(clean);
    const list = byLength.get(clean.length);
    if (list) list.push(clean);
    else byLength.set(clean.length, [clean]);
  };

  for (const w of CORE_ENGLISH_WORDS) add(w);
  for (const raw of rawWords) {
    const parts = raw.split(/[\s\-_/(),.;:!?]+/);
    for (const p of parts) add(p);
  }

  cachedIndex = { wordSet, byLength, size: wordSet.size };
  cachedCount = rawWords.length;
  return cachedIndex;
}

/**
 * Looks up exact and fuzzy confusion-weighted English vocabulary matches for one word.
 */
export function lookupDictionarySuggestions(
  text: string,
  index: DictionaryIndex,
  maxSuggestions = 4
): DictionarySuggestion[] {
  const clean = text.trim().replace(/[^A-Za-z]/g, '');
  if (!clean) return [];
  const lower = clean.toLowerCase();

  const results: DictionarySuggestion[] = [];
  if (index.wordSet.has(lower)) {
    results.push({
      word: lower,
      distance: 0,
      exactMatch: true,
      score: 1,
    });
  }

  const maxLenDiff = lower.length <= 3 ? 1 : 2;
  const maxDist = lower.length <= 3 ? 1.0 : lower.length <= 6 ? 1.85 : 2.35;

  for (let dl = -maxLenDiff; dl <= maxLenDiff; dl++) {
    const bucket = index.byLength.get(lower.length + dl);
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i++) {
      const cand = bucket[i];
      if (cand === lower) continue;
      // Fast first-char/length pre-filter for speed on large dictionaries
      const dist = weightedEditDistance(lower, cand);
      if (dist <= maxDist) {
        const denom = Math.max(lower.length, cand.length, 1);
        results.push({
          word: cand,
          distance: Math.round(dist * 100) / 100,
          exactMatch: false,
          score: Math.max(0, Math.min(0.98, 1 - dist / (denom + 0.5))),
        });
      }
    }
  }

  results.sort((a, b) => a.distance - b.distance || b.score - a.score);
  return results.slice(0, maxSuggestions);
}

/**
 * Applies dictionary-assisted suggestion per whitespace-separated token in a phrase.
 * Only replaces an unrecognized token when a very close confusion-weighted match exists.
 */
export function getDictionaryAssistedText(
  rawText: string,
  index: DictionaryIndex,
  confidence: number
): {
  exactAll: boolean;
  suggestedText: string;
  changed: boolean;
  suggestions: DictionarySuggestion[];
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { exactAll: false, suggestedText: '', changed: false, suggestions: [] };
  }
  const tokens = trimmed.split(/\s+/);
  let exactAll = true;
  let changed = false;
  const outTokens: string[] = [];
  let primarySuggestions: DictionarySuggestion[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const alpha = tok.replace(/[^A-Za-z]/g, '');
    if (!alpha) {
      outTokens.push(tok);
      continue;
    }
    const list = lookupDictionarySuggestions(alpha, index, 4);
    if (i === 0) primarySuggestions = list;

    if (list.length > 0 && list[0].exactMatch) {
      outTokens.push(tok);
      continue;
    }
    exactAll = false;
    const best = list[0];
    // Preserve original leading capitalization when applying suggestion
    if (
      best &&
      ((best.distance <= 1.0 && confidence < 0.92) ||
        (best.distance <= 1.6 && confidence < 0.78 && alpha.length >= 4))
    ) {
      const cased =
        alpha[0] === alpha[0].toUpperCase() && alpha[0] !== alpha[0].toLowerCase()
          ? best.word[0].toUpperCase() + best.word.slice(1)
          : best.word;
      outTokens.push(cased);
      changed = true;
    } else {
      outTokens.push(tok);
    }
  }

  return {
    exactAll,
    suggestedText: outTokens.join(' '),
    changed,
    suggestions: primarySuggestions,
  };
}
