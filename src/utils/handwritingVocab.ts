import type { GrammarSentenceItem, WordItem } from '../types';
import { LEAP_LEXICON_BY_ID } from '../data/leapLexicon';
import { stripWordMarkup } from './wordFormat';
import type { LineGeometryProfile } from './handwritingPreprocess';
import type { HwCandidate, HwQuizVerdict } from './handwritingTypes';
import { scoreWordTopologyCompatibility } from './handwritingTopology';

interface VocabEntry {
  display: string;
  normalized: string;
  compact: string; // spaces stripped for cramped-handwriting matching
  shape: string; // ascender/x-height/descender signature
  hasAscender: boolean;
  hasDescender: boolean;
  tokenCount: number;
  priority: number; // slight boost for core headwords/idioms over rare example words
}

export interface HandwritingVocabIndex {
  signatureKey: string;
  /** Single words bucketed by string length */
  wordsByLen: Map<number, VocabEntry[]>;
  /** Phrases / idioms / short syntax patterns bucketed by compact length */
  phrasesByCompactLen: Map<number, VocabEntry[]>;
  /** Exact normalized lookup map */
  exactMap: Map<string, VocabEntry>;
  /** Exact compact (spaceless) lookup map for phrases */
  compactPhraseMap: Map<string, VocabEntry>;
  totalEntries: number;
}

const ASCENDERS = new Set(['b', 'd', 'f', 'h', 'k', 'l', 't']);
const DESCENDERS = new Set(['g', 'j', 'p', 'q', 'y']);

/** Convert an English string into a coarse 4-line height signature ('a', 'x', 'd') */
export function computeWordShapeSignature(word: string): string {
  let out = '';
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (ch === ' ' || ch === '-' || ch === "'") continue;
    let code = 'x';
    if (ch >= 'A' && ch <= 'Z') {
      code = 'a';
    } else {
      const lc = ch.toLowerCase();
      if (DESCENDERS.has(lc)) code = 'd';
      else if (ASCENDERS.has(lc)) code = 'a';
      else if (lc >= 'a' && lc <= 'z') code = 'x';
      else continue;
    }
    if (out.length === 0 || out[out.length - 1] !== code) {
      out += code;
    }
  }
  return out;
}

function hasAnyAscender(word: string): boolean {
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if ((ch >= 'A' && ch <= 'Z') || ASCENDERS.has(ch)) return true;
  }
  return false;
}

function hasAnyDescender(word: string): boolean {
  for (let i = 0; i < word.length; i++) {
    if (DESCENDERS.has(word[i])) return true;
  }
  return false;
}

function normalizeEnglish(raw: string): string {
  return raw
    .replace(/[’‘`]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[～〜~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanCandidatePhrase(raw: string): string {
  return normalizeEnglish(
    stripWordMarkup(raw)
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/〈[^〉]*〉/g, '')
      .replace(/◇.*$/, '')
      .replace(/[×].*$/, '')
      .replace(/\b(S\s*\+\s*V|A|B)\b/g, '')
      .replace(/\s*[.,?!:;]+\s*$/g, '')
  );
}

/** Visual handwriting confusion cost for substituting a -> b (0..1) */
const CHAR_CONFUSION_PAIRS: Array<[string, string, number]> = [
  ['a', 'o', 0.3],
  ['a', 'c', 0.48],
  ['a', 'e', 0.42],
  ['a', 'u', 0.48],
  ['a', 'd', 0.46],
  ['b', 'd', 0.42],
  ['b', 'h', 0.34],
  ['b', 'p', 0.5],
  ['b', '6', 0.45],
  ['c', 'e', 0.32],
  ['c', 'o', 0.36],
  ['c', 's', 0.52],
  ['d', 'g', 0.48],
  ['d', 'q', 0.48],
  ['e', 'o', 0.38],
  ['f', 't', 0.34],
  ['f', 'l', 0.45],
  ['g', 'q', 0.32],
  ['g', 'y', 0.36],
  ['g', 'j', 0.48],
  ['g', '9', 0.4],
  ['h', 'k', 0.4],
  ['h', 'n', 0.38],
  ['i', 'l', 0.28],
  ['i', 'j', 0.32],
  ['i', 't', 0.44],
  ['i', '1', 0.26],
  ['l', '1', 0.28],
  ['l', 't', 0.38],
  ['m', 'n', 0.36],
  ['m', 'w', 0.44],
  ['n', 'r', 0.38],
  ['n', 'u', 0.38],
  ['n', 'h', 0.38],
  ['o', '0', 0.28],
  ['o', 'u', 0.45],
  ['p', 'q', 0.42],
  ['r', 'v', 0.42],
  ['s', 'z', 0.42],
  ['s', '5', 0.36],
  ['u', 'v', 0.28],
  ['v', 'w', 0.38],
  ['v', 'y', 0.4],
  ['x', 'k', 0.46],
  ['z', '2', 0.36],
];

const CONFUSION_MAP = new Map<string, number>();
for (const [a, b, cost] of CHAR_CONFUSION_PAIRS) {
  CONFUSION_MAP.set(`${a}:${b}`, cost);
  CONFUSION_MAP.set(`${b}:${a}`, cost);
}

/** Common handwritten ligature / split-glyph confusions (2 chars <-> 1 char) */
const DIGRAPH_CONFUSIONS: Array<[string, string, number]> = [
  ['rn', 'm', 0.36],
  ['nn', 'm', 0.4],
  ['cl', 'd', 0.38],
  ['ol', 'd', 0.42],
  ['ci', 'a', 0.44],
  ['oi', 'a', 0.46],
  ['vv', 'w', 0.36],
  ['uu', 'w', 0.4],
  ['ri', 'n', 0.42],
  ['li', 'h', 0.42],
  ['lo', 'b', 0.44],
  ['lc', 'k', 0.42],
  ['ii', 'u', 0.38],
  ['in', 'm', 0.46],
  ['ni', 'm', 0.46],
  ['tt', 'h', 0.48],
];

const DIGRAPH_MAP = new Map<string, number>();
for (const [two, one, cost] of DIGRAPH_CONFUSIONS) {
  DIGRAPH_MAP.set(`${two}:${one}`, cost);
  DIGRAPH_MAP.set(`${one}:${two}`, cost);
}

/**
 * Weighted visual-confusion Damerau-Levenshtein distance with digraph transitions.
 * Operates on lowercase strings.
 */
export function confusionEditDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const INF = 1e6;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(INF));
  dp[0][0] = 0;
  for (let i = 1; i <= m; i++) dp[i][0] = i;
  for (let j = 1; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    const ca = a[i - 1];
    for (let j = 1; j <= n; j++) {
      const cb = b[j - 1];
      let best = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1);

      // Single-char match / confusion substitution
      const subCost = ca === cb ? 0 : (CONFUSION_MAP.get(`${ca}:${cb}`) ?? 1);
      if (dp[i - 1][j - 1] + subCost < best) best = dp[i - 1][j - 1] + subCost;

      // Adjacent transposition
      if (i > 1 && j > 1 && ca === b[j - 2] && a[i - 2] === cb) {
        if (dp[i - 2][j - 2] + 0.55 < best) best = dp[i - 2][j - 2] + 0.55;
      }

      // Handwritten digraph confusion: 2 chars in a -> 1 char in b
      if (i > 1) {
        const twoA = a[i - 2] + ca;
        const dc = DIGRAPH_MAP.get(`${twoA}:${cb}`);
        if (dc !== undefined && dp[i - 2][j - 1] + dc < best) {
          best = dp[i - 2][j - 1] + dc;
        }
      }

      // Handwritten digraph confusion: 1 char in a -> 2 chars in b
      if (j > 1) {
        const twoB = b[j - 2] + cb;
        const dc = DIGRAPH_MAP.get(`${ca}:${twoB}`);
        if (dc !== undefined && dp[i - 1][j - 2] + dc < best) {
          best = dp[i - 1][j - 2] + dc;
        }
      }

      dp[i][j] = best;
    }
  }

  return dp[m][n];
}

let cachedIndex: HandwritingVocabIndex | null = null;

/**
 * Build (or reuse cached) full-app English vocabulary index.
 * Strictly contains the ENTIRE dataset pool — NEVER receives a quiz target answer!
 */
export function getOrBuildVocabIndex(params: {
  words?: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  grammarItems?: GrammarSentenceItem[];
}): HandwritingVocabIndex {
  const words = params.words ?? [];
  const idioms = params.idioms ?? [];
  const syntaxItems = params.syntaxItems ?? [];
  const grammarItems = params.grammarItems ?? [];
  const sig = `${words.length}:${idioms.length}:${syntaxItems.length}:${grammarItems.length}`;
  if (cachedIndex && cachedIndex.signatureKey === sig) {
    return cachedIndex;
  }

  const wordsByLen = new Map<number, VocabEntry[]>();
  const phrasesByCompactLen = new Map<number, VocabEntry[]>();
  const exactMap = new Map<string, VocabEntry>();
  const compactPhraseMap = new Map<string, VocabEntry>();

  const registerEntry = (rawDisplay: string, priority: number) => {
    const cleaned = cleanCandidatePhrase(rawDisplay);
    if (!cleaned || cleaned.length < 1 || cleaned.length > 68) return;
    if (!/^[a-zA-Z][a-zA-Z\s'-]*$/.test(cleaned)) return;

    const normalized = cleaned.toLowerCase();
    const existing = exactMap.get(normalized);
    if (existing) {
      if (priority > existing.priority) existing.priority = priority;
      return;
    }

    const compact = normalized.replace(/[\s'-]+/g, '');
    if (compact.length < 1) return;
    const tokenCount = normalized.split(/\s+/).filter(Boolean).length;

    const entry: VocabEntry = {
      display: cleaned,
      normalized,
      compact,
      shape: computeWordShapeSignature(cleaned),
      hasAscender: hasAnyAscender(cleaned),
      hasDescender: hasAnyDescender(cleaned),
      tokenCount,
      priority,
    };

    exactMap.set(normalized, entry);

    if (tokenCount === 1) {
      const bucket = wordsByLen.get(normalized.length) ?? [];
      bucket.push(entry);
      wordsByLen.set(normalized.length, bucket);
    } else {
      const bucket = phrasesByCompactLen.get(compact.length) ?? [];
      bucket.push(entry);
      phrasesByCompactLen.set(compact.length, bucket);
      if (!compactPhraseMap.has(compact)) {
        compactPhraseMap.set(compact, entry);
      }
    }
  };

  // Core headwords (highest priority)
  for (const w of words) {
    registerEntry(w.word, 1.0);
  }
  for (const idm of idioms) {
    registerEntry(idm.word, 0.98);
    // Also index individual words inside idioms
    const parts = cleanCandidatePhrase(idm.word).split(/\s+/);
    for (const p of parts) {
      if (p.length >= 2) registerEntry(p, 0.65);
    }
  }
  for (const syn of syntaxItems) {
    registerEntry(syn.word, 0.95);
    const parts = cleanCandidatePhrase(syn.word).split(/\s+/);
    for (const p of parts) {
      if (p.length >= 2) registerEntry(p, 0.62);
    }
  }

  // Grammar sentences & words inside them
  for (const g of grammarItems) {
    const cleanedSentence = cleanCandidatePhrase(g.exampleEn);
    if (cleanedSentence.length <= 56) {
      registerEntry(cleanedSentence, 0.85);
    }
    const tokens = cleanedSentence.split(/\s+/);
    for (const tok of tokens) {
      if (tok.length >= 2) registerEntry(tok, 0.6);
    }
  }

  // Built-in derivatives & idioms from LEAP lexicon
  for (const key of Object.keys(LEAP_LEXICON_BY_ID)) {
    const lex = LEAP_LEXICON_BY_ID[Number(key)];
    if (!lex) continue;
    if (lex.d) {
      for (const [deriv] of lex.d) {
        if (deriv && deriv.length >= 2) registerEntry(deriv, 0.82);
      }
    }
    if (lex.i) {
      for (const [phrase] of lex.i) {
        const cleaned = cleanCandidatePhrase(phrase);
        if (cleaned.length >= 3 && cleaned.length <= 42 && !cleaned.includes('todo')) {
          registerEntry(cleaned, 0.78);
        }
      }
    }
  }

  // Add ultra-common English function words so multi-word sentences snap cleanly
  const commonFunctionWords = [
    'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'from', 'up', 'out',
    'off', 'over', 'into', 'onto', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
    'do', 'does', 'did', 'have', 'has', 'had', 'will', 'would', 'can', 'could', 'shall',
    'should', 'may', 'might', 'must', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me',
    'him', 'her', 'us', 'them', 'my', 'your', 'his', 'its', 'our', 'their', 'this', 'that',
    'these', 'those', 'and', 'or', 'but', 'if', 'as', 'so', 'not', 'no', 'very', 'than',
  ];
  for (const fw of commonFunctionWords) {
    registerEntry(fw, 0.72);
  }

  cachedIndex = {
    signatureKey: sig,
    wordsByLen,
    phrasesByCompactLen,
    exactMap,
    compactPhraseMap,
    totalEntries: exactMap.size,
  };
  return cachedIndex;
}

/** Lightly sanitize raw TrOCR/Tesseract output (remove trailing dots/noise quotes) */
export function sanitizeOcrText(raw: string): string {
  return raw
    .replace(/[“”"]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/[_|~^]+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:!?-]+/, '')
    .replace(/[\s.,;:!?]+$/, '')
    .trim();
}

function scoreGeometryAgreement(entry: VocabEntry, geometry?: LineGeometryProfile): number {
  if (!geometry) return 0;
  let bonus = 0;
  if (entry.hasAscender === geometry.hasAscender) bonus += 0.045;
  else if (geometry.hasAscender && !entry.hasAscender) bonus -= 0.035;

  if (entry.hasDescender === geometry.hasDescender) bonus += 0.05;
  else if (geometry.hasDescender && !entry.hasDescender) bonus -= 0.045;

  // Coarse shape signature overlap check
  if (geometry.lineSlicePattern.length >= 2 && entry.shape.length >= 2) {
    const aCount = (entry.shape.match(/a/g) || []).length;
    const gACount = (geometry.lineSlicePattern.match(/a/g) || []).length;
    if (aCount > 0 && gACount > 0) bonus += 0.025;
    const dCount = (entry.shape.match(/d/g) || []).length;
    const gDCount = (geometry.lineSlicePattern.match(/d/g) || []).length;
    if (dCount > 0 && gDCount > 0) bonus += 0.03;
  }

  // Integrate full stroke topology & character segmentation compatibility
  if (geometry.segmentation?.summary) {
    bonus += scoreWordTopologyCompatibility(entry.display, geometry.segmentation.summary);
  }
  return bonus;
}

function findBestWordMatches(
  rawToken: string,
  index: HandwritingVocabIndex,
  maxCandidates = 3,
  geometry?: LineGeometryProfile
): Array<{ entry: VocabEntry; score: number; dist: number }> {
  const lower = rawToken.toLowerCase().replace(/[^a-z'-]/g, '');
  if (!lower) return [];

  const exact = index.exactMap.get(lower);
  const scored: Array<{ entry: VocabEntry; score: number; dist: number }> = [];
  const seen = new Set<string>();

  if (exact) {
    const gBonus = scoreGeometryAgreement(exact, geometry);
    scored.push({ entry: exact, score: Math.min(1, 0.96 + exact.priority * 0.03 + gBonus), dist: 0 });
    seen.add(exact.normalized);
  }

  const maxLenDelta = lower.length <= 4 ? 1 : 2;
  const maxAllowedDist = lower.length <= 3 ? 1.15 : lower.length <= 6 ? 2.1 : Math.max(2.6, lower.length * 0.36);

  for (let len = Math.max(1, lower.length - maxLenDelta); len <= lower.length + maxLenDelta; len++) {
    const bucket = index.wordsByLen.get(len);
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i++) {
      const entry = bucket[i];
      if (seen.has(entry.normalized)) continue;
      // Quick first/last character reject only when length diff is big and word is long
      const dist = confusionEditDistance(lower, entry.normalized);
      if (dist > maxAllowedDist) continue;

      const normLen = Math.max(lower.length, entry.normalized.length);
      const sim = Math.max(0, 1 - dist / normLen);
      const gBonus = scoreGeometryAgreement(entry, geometry);
      const score = sim * 0.88 + entry.priority * 0.09 + gBonus;
      if (score >= 0.56) {
        scored.push({ entry, score: Math.min(0.99, score), dist });
        seen.add(entry.normalized);
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || a.dist - b.dist);
  return scored.slice(0, maxCandidates);
}

function findBestPhraseMatches(
  rawLine: string,
  index: HandwritingVocabIndex,
  maxCandidates = 3,
  geometry?: LineGeometryProfile
): Array<{ entry: VocabEntry; score: number; dist: number }> {
  const lower = rawLine.toLowerCase().trim();
  const compact = lower.replace(/[\s'-]+/g, '');
  if (!compact || compact.length < 3) return [];

  const scored: Array<{ entry: VocabEntry; score: number; dist: number }> = [];
  const seen = new Set<string>();

  const exact = index.exactMap.get(lower);
  if (exact) {
    scored.push({ entry: exact, score: 0.99, dist: 0 });
    seen.add(exact.normalized);
  }
  const exactCompact = index.compactPhraseMap.get(compact);
  if (exactCompact && !seen.has(exactCompact.normalized)) {
    scored.push({ entry: exactCompact, score: 0.95, dist: 0.15 });
    seen.add(exactCompact.normalized);
  }

  const maxDelta = compact.length <= 6 ? 1 : 3;
  const maxAllowedDist = Math.max(1.8, compact.length * 0.34);

  for (let len = Math.max(2, compact.length - maxDelta); len <= compact.length + maxDelta; len++) {
    const bucket = index.phrasesByCompactLen.get(len);
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i++) {
      const entry = bucket[i];
      if (seen.has(entry.normalized)) continue;
      const dist = confusionEditDistance(compact, entry.compact);
      if (dist > maxAllowedDist) continue;
      const normLen = Math.max(compact.length, entry.compact.length);
      const sim = Math.max(0, 1 - dist / normLen);
      const gBonus = scoreGeometryAgreement(entry, geometry);
      const score = sim * 0.89 + entry.priority * 0.08 + gBonus;
      if (score >= 0.62) {
        scored.push({ entry, score: Math.min(0.99, score), dist });
        seen.add(entry.normalized);
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || a.dist - b.dist);
  return scored.slice(0, maxCandidates);
}

/**
 * Aggressively rescore a single line's OCR text against the FULL app vocabulary index.
 */
export function rescoreLineWithVocab(params: {
  rawText: string;
  secondaryText?: string;
  index: HandwritingVocabIndex;
  geometry?: LineGeometryProfile;
}): {
  text: string;
  confidence: number;
  wasSnapped: boolean;
  candidates: HwCandidate[];
} {
  const cleanedRaw = sanitizeOcrText(params.rawText);
  const cleanedSecondary = params.secondaryText ? sanitizeOcrText(params.secondaryText) : '';
  const candidatePool = new Map<string, HwCandidate>();

  const pushCandidate = (text: string, score: number, source: HwCandidate['source']) => {
    const t = text.trim();
    if (!t) return;
    const key = t.toLowerCase();
    const prev = candidatePool.get(key);
    if (!prev || score > prev.score) {
      candidatePool.set(key, { text: t, score: Math.max(0, Math.min(1, score)), source });
    }
  };

  if (!cleanedRaw && !cleanedSecondary) {
    return { text: '', confidence: 0, wasSnapped: false, candidates: [] };
  }

  const probeTexts = [
    { text: cleanedRaw, weight: 1.0, source: 'raw' as const },
    ...(cleanedSecondary && cleanedSecondary.toLowerCase() !== cleanedRaw.toLowerCase()
      ? [{ text: cleanedSecondary, weight: 0.9, source: 'tesseract' as const }]
      : []),
  ];

  for (const probe of probeTexts) {
    if (!probe.text) continue;
    const tokens = probe.text.split(/\s+/).filter(Boolean);

    if (tokens.length === 1) {
      // Single token: check both single-word lexicon AND spaceless idioms (e.g. "giveup" -> "give up")
      const wordMatches = findBestWordMatches(tokens[0], params.index, 4, params.geometry);
      for (const m of wordMatches) {
        pushCandidate(m.entry.display, m.score * probe.weight, 'vocab');
      }
      const phraseMatches = findBestPhraseMatches(tokens[0], params.index, 2, params.geometry);
      for (const pm of phraseMatches) {
        // Require stronger match when snapping a single blob into a multi-word idiom
        if (pm.score >= 0.78) {
          pushCandidate(pm.entry.display, pm.score * probe.weight * 0.97, 'vocab');
        }
      }
      pushCandidate(probe.text, 0.52 * probe.weight, probe.source);
    } else {
      // Multi-word line: first check full-phrase matches (idioms / syntax / grammar sentences)
      const phraseMatches = findBestPhraseMatches(probe.text, params.index, 3, params.geometry);
      for (const pm of phraseMatches) {
        pushCandidate(pm.entry.display, pm.score * probe.weight * 1.02, 'vocab');
      }

      // Also rescore token-by-token so freeform phrases snap each word cleanly
      const snappedTokens: string[] = [];
      let sumScore = 0;
      let tokenChanged = false;
      for (const tok of tokens) {
        if (tok.length === 1 && !/^[aAiI]$/.test(tok)) {
          snappedTokens.push(tok);
          sumScore += 0.65;
          continue;
        }
        const matches = findBestWordMatches(tok, params.index, 1);
        if (matches[0] && matches[0].score >= 0.72) {
          snappedTokens.push(matches[0].entry.display);
          sumScore += matches[0].score;
          if (matches[0].entry.display.toLowerCase() !== tok.toLowerCase()) tokenChanged = true;
        } else {
          snappedTokens.push(tok);
          sumScore += 0.58;
        }
      }
      const joined = snappedTokens.join(' ');
      const avgScore = sumScore / Math.max(1, tokens.length);
      if (tokenChanged || !phraseMatches[0]) {
        pushCandidate(joined, avgScore * probe.weight, 'vocab');
      }
      pushCandidate(probe.text, 0.55 * probe.weight, probe.source);
    }
  }

  const sorted = Array.from(candidatePool.values()).sort((a, b) => b.score - a.score);
  const top = sorted[0] ?? { text: cleanedRaw, score: 0.5, source: 'raw' as const };

  // Preserve original all-caps or leading capitalization if user explicitly drew uppercase
  let finalText = top.text;
  if (params.geometry?.isLikelyAllCaps && /^[a-zA-Z\s'-]+$/.test(finalText)) {
    finalText = finalText.toUpperCase();
  }

  const wasSnapped = finalText.toLowerCase() !== cleanedRaw.toLowerCase();

  return {
    text: finalText,
    confidence: Math.round(top.score * 100) / 100,
    wasSnapped,
    candidates: sorted.slice(0, 3),
  };
}

/**
 * Honest quiz verdict comparison between recognized text and target answer.
 * Used ONLY after blind recognition finishes — never passed into the recognizer.
 */
export function evaluateQuizHandwriting(
  recognizedText: string,
  targetText: string
): {
  verdict: HwQuizVerdict;
  normalizedDistance: number;
} {
  const rec = normalizeEnglish(recognizedText);
  const tgt = normalizeEnglish(targetText);
  if (!rec) return { verdict: 'mismatch', normalizedDistance: 1 };

  if (rec === tgt) {
    return { verdict: 'exact', normalizedDistance: 0 };
  }

  const recLower = rec.toLowerCase();
  const tgtLower = tgt.toLowerCase();
  if (recLower === tgtLower) {
    return { verdict: 'case_diff', normalizedDistance: 0 };
  }

  // Collapse spacing differences (e.g. "giveup" vs "give up") as close
  const recCompact = recLower.replace(/[\s'-]+/g, '');
  const tgtCompact = tgtLower.replace(/[\s'-]+/g, '');
  if (recCompact === tgtCompact) {
    return { verdict: 'close', normalizedDistance: 0.1 };
  }

  const dist = confusionEditDistance(recCompact, tgtCompact);
  const normDist = dist / Math.max(1, tgtCompact.length);
  if (dist <= 1.2 || (tgtCompact.length >= 6 && normDist <= 0.22)) {
    return { verdict: 'close', normalizedDistance: Math.round(normDist * 100) / 100 };
  }

  return { verdict: 'mismatch', normalizedDistance: Math.round(Math.min(1, normDist) * 100) / 100 };
}

export interface CharBoxPredictionSlice {
  letter: string;
  prob: number;
  score: number;
}

export interface DecodedCharBoxesResult {
  /** Final blind vocabulary-rescored letter sequence (letters only) */
  letters: string[];
  /** Raw greedy top-1 letter sequence before vocab rescoring */
  rawLetters: string[];
  /** Final string */
  text: string;
  /** Raw string */
  rawText: string;
  /** 0..1 overall confidence */
  confidence: number;
  /** True if vocab rescoring adjusted one or more ambiguous letters */
  wasSnapped: boolean;
}

/**
 * Blind full-vocabulary decoder for one-character-per-box handwriting input.
 * Given per-box letter probability/score distributions and the FULL app lexicon
 * (NEVER the target quiz answer!), finds the highest-likelihood real word/phrase
 * of the exact box count. If no vocabulary word beats the raw top-1 reading
 * cleanly, falls back honestly to the raw top-1 letters.
 */
export function decodeCharBoxesWithVocab(
  boxPredictions: CharBoxPredictionSlice[][],
  index: HandwritingVocabIndex
): DecodedCharBoxesResult {
  const n = boxPredictions.length;
  if (n === 0) {
    return {
      letters: [],
      rawLetters: [],
      text: '',
      rawText: '',
      confidence: 0,
      wasSnapped: false,
    };
  }

  // Build fast lookup maps per box position: letter -> { prob, score }
  const maps = boxPredictions.map(preds => {
    const probMap = new Map<string, number>();
    const scoreMap = new Map<string, number>();
    let bestScore = -1e9;
    let worstScore = 1e9;
    for (const p of preds) {
      probMap.set(p.letter, p.prob);
      scoreMap.set(p.letter, p.score);
      if (p.score > bestScore) bestScore = p.score;
      if (p.score < worstScore) worstScore = p.score;
    }
    const span = Math.max(0.08, bestScore - worstScore);
    return { probMap, scoreMap, bestScore, span };
  });

  const rawLetters = boxPredictions.map(preds => preds[0]?.letter ?? '?');
  const rawText = rawLetters.join('');

  // Score raw top-1 reading (without vocab prior)
  let rawLogSum = 0;
  let rawConfSum = 0;
  for (let i = 0; i < n; i++) {
    const p = Math.max(1e-3, boxPredictions[i][0]?.prob ?? 1e-3);
    rawLogSum += Math.log(p);
    rawConfSum += p;
  }
  const rawMeanLog = rawLogSum / n;

  // Gather candidate entries of EXACT compact letter length from full lexicon
  const candidates: VocabEntry[] = [];
  const wordBucket = index.wordsByLen.get(n);
  if (wordBucket) {
    for (let i = 0; i < wordBucket.length; i++) candidates.push(wordBucket[i]);
  }
  const phraseBucket = index.phrasesByCompactLen.get(n);
  if (phraseBucket) {
    for (let i = 0; i < phraseBucket.length; i++) candidates.push(phraseBucket[i]);
  }

  let bestEntry: VocabEntry | null = null;
  let bestScore = -Infinity;
  let bestMeanLog = -Infinity;

  // Also keep track of whether raw top-1 itself is already in the lexicon
  const rawIsVocab =
    index.exactMap.has(rawText) || index.compactPhraseMap.has(rawText);

  for (let c = 0; c < candidates.length; c++) {
    const entry = candidates[c];
    const word = entry.compact;
    if (word.length !== n) continue;

    let logSum = 0;
    let relGapSum = 0;
    let strongMismatchCount = 0;

    for (let i = 0; i < n; i++) {
      const ch = word[i];
      const m = maps[i];
      const prob = Math.max(1e-3, m.probMap.get(ch) ?? 1e-3);
      const sc = m.scoreMap.get(ch) ?? (m.bestScore - m.span);
      const relGap = Math.max(0, m.bestScore - sc);
      logSum += Math.log(prob);
      relGapSum += relGap;
      if (relGap > 0.24) strongMismatchCount++;
    }

    // Reject vocabulary entries that strongly contradict multiple clearly written letters
    const maxAllowedStrong = Math.max(1, Math.floor(n * 0.34));
    if (strongMismatchCount > maxAllowedStrong) continue;

    const meanLog = logSum / n;
    const meanGap = relGapSum / n;
    // Slight preference for core vocabulary headwords over rare example fragments
    const combined = meanLog - meanGap * 1.45 + entry.priority * 0.14;

    if (combined > bestScore) {
      bestScore = combined;
      bestMeanLog = meanLog;
      bestEntry = entry;
    }
  }

  // Decide honestly between top vocabulary candidate vs raw greedy letters:
  // A vocab word can gently rescue ambiguous single-character flips (e.g. l/i, c/e, a/o, n/h)
  // without overriding clearly written wrong letters!
  const vocabBonusThreshold = rawIsVocab ? 0.04 : 0.72;
  const shouldSnap =
    bestEntry !== null &&
    bestEntry.compact !== rawText &&
    (rawMeanLog - bestMeanLog) <= vocabBonusThreshold;

  const finalLetters = shouldSnap && bestEntry ? bestEntry.compact.split('') : rawLetters;
  const finalText = finalLetters.join('');
  const avgConfidence = Math.round((rawConfSum / n) * 100) / 100;

  return {
    letters: finalLetters,
    rawLetters,
    text: finalText,
    rawText,
    confidence: avgConfidence,
    wasSnapped: shouldSnap,
  };
}

