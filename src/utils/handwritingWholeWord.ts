/**
 * Engine ③: Holistic Whole-Word / Idiom / Sentence Silhouette Engine.
 *
 * Complements Engine ① (per-character custom stroke/shape + 4-line ruling) and
 * Engine ② (in-browser MLP deep learning + Gemini AI-OCR) by looking at the
 * ENTIRE word, idiom, or sentence as a unified visual shape:
 *   - 32-bin upper/lower 4-line Bouma envelope (Line1_top=0, Line2_mid=0.35, Line3_base=0.75, Line4_bottom=1.0)
 *   - Horizontal ink density curve (32 bins) & aspect-preserved 48×16 whole bitmap
 *   - Word count, letter count, ascender peaks, descender dips, and zone ink ratios
 *
 * Two honest whole-shape reference sources:
 *   1. Real user-collected whole-word/idiom/sentence handwriting samples saved locally.
 *   2. Loaded vocabulary lexicon (words, idioms, syntax, grammar sentences) scored
 *      strictly by BOTH whole-shape 4-line envelope similarity AND per-character candidate support.
 *      Never blindly forces an answer when spelling actually differs!
 */
import { HandwritingStroke } from './handwritingStorage';

export interface WholeShapeRulingRow {
  index: number;
  top: number;
  mid: number;
  base: number;
  bottom: number;
  height: number;
}

export interface WholeShapeCharCandidateLike {
  char: string;
  score: number;
}

export interface WholeShapeCharLike {
  char: string;
  confidence: number;
  candidates: WholeShapeCharCandidateLike[];
  isSpaceBefore: boolean;
  rulingZone?: string;
  normTop?: number;
  normBot?: number;
}

export interface WholeShapeDescriptor {
  topEnv: number[]; // 32 bins mapped onto 4-line landmarks (0..1)
  botEnv: number[]; // 32 bins mapped onto 4-line landmarks (0..1)
  xDensity: number[]; // 32 bins normalized 0..1
  bitmap: number[]; // 48x16 grayscale silhouette (768 values, quantized 0..1)
  aspectRatio: number;
  wordCount: number;
  upperInkRatio: number;
  midInkRatio: number;
  descInkRatio: number;
  ascenderCount: number;
  descenderCount: number;
  envelopeCode: string; // e.g. "↑··↓↓↑"
}

export interface StoredWholeWordSample {
  text: string;
  normKey: string;
  createdAt: number;
  descriptor: WholeShapeDescriptor;
}

export interface WholeShapeEvaluation {
  /** Best whole-shape matched text (from collected sample or lexicon), or null if no strong match */
  matchedText: string | null;
  /** Confidence/similarity score 0..1 of the best whole-shape match */
  score: number;
  /** Source of the match */
  source: 'user_sample' | 'lexicon_envelope' | 'silhouette_only';
  /** Whether the match is strong & safe enough to refine ambiguous single characters in final text */
  shouldOverrideText: boolean;
  /** Whole-phrase 4-line envelope glyph string (e.g. "↑··↓") */
  envelopeCode: string;
  wordCount: number;
  ascenderCount: number;
  descenderCount: number;
  envelopeFit: number; // 0..1 visual silhouette match score
  durationMs: number;
  storedSampleMatches: number;
}

const ENV_BINS = 32;
const BM_W = 48;
const BM_H = 16;
const WHOLE_SAMPLES_KEY = 'leapest_hw_whole_samples_v1';
const MAX_STORED_WHOLE_SAMPLES = 220;

const ASC_LOWER = new Set('bdfhklti'.split(''));
const DESC_LOWER = new Set('gjpqy'.split(''));
const FULL_DESC = new Set('fj'.split(''));
const NARROW_CHARS = new Set('iljtfrI'.split(''));
const WIDE_CHARS = new Set('mwMW'.split(''));

interface LexiconEntry {
  text: string;
  clean: string;
  letters: string; // no spaces
  wordCount: number;
  wordLengths: number[];
  topEnv: Float32Array;
  botEnv: Float32Array;
  ascCount: number;
  descCount: number;
  expectedAspect: number;
}

// In-memory compiled lexicon indexed by letter count for ultra-fast O(bucket) matching
let lexiconByLen = new Map<number, LexiconEntry[]>();
let lexiconLoadedSig = '';
let cachedStoredSamples: StoredWholeWordSample[] | null = null;

function mapYToLandmark(y: number, row: WholeShapeRulingRow): number {
  const topSpan = Math.max(4, row.mid - row.top);
  const midSpan = Math.max(6, row.base - row.mid);
  const botSpan = Math.max(4, row.bottom - row.base);
  if (y <= row.mid) return Math.max(-0.15, Math.min(0.35, ((y - row.top) / topSpan) * 0.35));
  if (y <= row.base) return 0.35 + ((y - row.mid) / midSpan) * 0.4;
  return Math.max(0.75, Math.min(1.15, 0.75 + ((y - row.base) / botSpan) * 0.25));
}

function charCanonicalRange(ch: string): { top: number; bot: number; width: number; sym: string } {
  const isUpper = ch >= 'A' && ch <= 'Z';
  const width = WIDE_CHARS.has(ch) ? 1.38 : NARROW_CHARS.has(ch) ? 0.56 : 1.0;
  if (isUpper) return { top: 0.02, bot: 0.75, width: width * 1.15, sym: '↑' };
  if (ch === 't') return { top: 0.14, bot: 0.75, width: 0.65, sym: '↑' };
  if (ch === 'f') return { top: 0.03, bot: 0.82, width: 0.62, sym: '↑' };
  if (ch === 'j') return { top: 0.15, bot: 0.99, width: 0.56, sym: '↕' };
  if (ch === 'i') return { top: 0.16, bot: 0.75, width: 0.52, sym: '↑' };
  if (DESC_LOWER.has(ch)) return { top: 0.35, bot: 0.99, width, sym: '↓' };
  if (ASC_LOWER.has(ch) || FULL_DESC.has(ch)) return { top: 0.02, bot: 0.75, width, sym: '↑' };
  return { top: 0.35, bot: 0.75, width, sym: '·' };
}

function cleanPhraseForLexicon(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[～〜~_*`"]/g, '')
    .replace(/[^A-Za-z\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildLexiconEntry(raw: string): LexiconEntry | null {
  const clean = cleanPhraseForLexicon(raw);
  if (clean.length < 2 || clean.length > 64) return null;
  const words = clean.split(' ').filter(Boolean);
  if (words.length === 0) return null;
  const letters = clean.replace(/[^A-Za-z]/g, '');
  if (letters.length < 2 || letters.length > 48) return null;

  // Compute proportional horizontal positions across the full phrase
  const segments: Array<{ x0: number; x1: number; top: number; bot: number }> = [];
  let cursor = 0;
  let ascCount = 0;
  let descCount = 0;

  for (let wIdx = 0; wIdx < words.length; wIdx++) {
    if (wIdx > 0) cursor += 0.85; // word space width
    const word = words[wIdx];
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      if (!/[A-Za-z]/.test(ch)) {
        cursor += 0.35;
        continue;
      }
      const c = charCanonicalRange(ch);
      segments.push({ x0: cursor, x1: cursor + c.width, top: c.top, bot: c.bot });
      if (c.top < 0.24) ascCount++;
      if (c.bot > 0.84) descCount++;
      cursor += c.width + 0.14;
    }
  }

  const totalW = Math.max(0.5, cursor);
  const topEnv = new Float32Array(ENV_BINS);
  const botEnv = new Float32Array(ENV_BINS);
  topEnv.fill(0.35);
  botEnv.fill(0.75);

  for (let b = 0; b < ENV_BINS; b++) {
    const bx = ((b + 0.5) / ENV_BINS) * totalW;
    let hit = false;
    let minT = 1;
    let maxB = 0;
    for (const seg of segments) {
      if (bx >= seg.x0 && bx <= seg.x1) {
        hit = true;
        if (seg.top < minT) minT = seg.top;
        if (seg.bot > maxB) maxB = seg.bot;
      }
    }
    if (hit) {
      topEnv[b] = minT;
      botEnv[b] = maxB;
    } else {
      topEnv[b] = 0.55; // gap marker
      botEnv[b] = 0.55;
    }
  }

  return {
    text: raw.trim(),
    clean,
    letters,
    wordCount: words.length,
    wordLengths: words.map(w => w.replace(/[^A-Za-z]/g, '').length),
    topEnv,
    botEnv,
    ascCount,
    descCount,
    expectedAspect: totalW / 1.0,
  };
}

/**
 * Register the app's loaded words, idioms, syntax patterns, and grammar sentences
 * so Engine ③ can evaluate whole-word / whole-phrase silhouettes automatically.
 */
export function registerHandwritingLexicon(phrases: string[]): void {
  const sig = `${phrases.length}:${phrases[0] || ''}:${phrases[phrases.length - 1] || ''}`;
  if (sig === lexiconLoadedSig && lexiconByLen.size > 0) return;
  lexiconLoadedSig = sig;

  const seen = new Set<string>();
  const nextMap = new Map<number, LexiconEntry[]>();

  for (const raw of phrases) {
    const clean = cleanPhraseForLexicon(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const entry = buildLexiconEntry(clean);
    if (!entry) continue;
    const bucketLen = entry.letters.length;
    const arr = nextMap.get(bucketLen);
    if (arr) arr.push(entry);
    else nextMap.set(bucketLen, [entry]);
  }
  lexiconByLen = nextMap;
}

export function getRegisteredLexiconCount(): number {
  let total = 0;
  for (const arr of lexiconByLen.values()) total += arr.length;
  return total;
}

function loadStoredWholeSamples(): StoredWholeWordSample[] {
  if (cachedStoredSamples !== null) return cachedStoredSamples;
  if (typeof localStorage === 'undefined') {
    cachedStoredSamples = [];
    return cachedStoredSamples;
  }
  try {
    const raw = localStorage.getItem(WHOLE_SAMPLES_KEY);
    if (!raw) {
      cachedStoredSamples = [];
      return cachedStoredSamples;
    }
    const parsed = JSON.parse(raw);
    cachedStoredSamples = Array.isArray(parsed) ? parsed : [];
  } catch {
    cachedStoredSamples = [];
  }
  return cachedStoredSamples;
}

export function getStoredWholeSampleCount(): number {
  return loadStoredWholeSamples().length;
}

/** Compute a compact visual whole-shape descriptor across all strokes in the word/phrase/sentence. */
export function extractWholeShapeFeatures(
  strokes: HandwritingStroke[],
  rows: WholeShapeRulingRow[],
  chars?: WholeShapeCharLike[]
): WholeShapeDescriptor | null {
  const ink = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (ink.length === 0 || rows.length === 0) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let upperPts = 0;
  let midPts = 0;
  let descPts = 0;
  let totalPts = 0;

  const findRow = (y: number): WholeShapeRulingRow => {
    let best = rows[0];
    let bestDist = Infinity;
    for (const r of rows) {
      const c = (r.top + r.bottom) * 0.5;
      const d = Math.abs(y - c);
      if (d < bestDist) {
        bestDist = d;
        best = r;
      }
    }
    return best;
  };

  for (const s of ink) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      const r = findRow(p.y);
      totalPts++;
      if (p.y < r.mid) upperPts++;
      else if (p.y <= r.base) midPts++;
      else descPts++;
    }
  }
  if (!Number.isFinite(minX) || totalPts === 0) return null;

  const width = Math.max(8, maxX - minX);
  const height = Math.max(8, maxY - minY);
  const rowRef = findRow((minY + maxY) * 0.5);
  const rowSpan = Math.max(12, rowRef.bottom - rowRef.top);
  const aspectRatio = width / rowSpan;

  // Build 32-bin horizontal 4-line upper/lower envelopes + density curve
  const topEnv = new Array<number>(ENV_BINS).fill(1.0);
  const botEnv = new Array<number>(ENV_BINS).fill(0.0);
  const binHas = new Array<boolean>(ENV_BINS).fill(false);
  const rawDens = new Array<number>(ENV_BINS).fill(0);

  // Build 48x16 aspect-preserved whole-word bitmap
  const bm = new Array<number>(BM_W * BM_H).fill(0);

  for (const s of ink) {
    for (let i = 0; i < s.points.length; i++) {
      const p = s.points[i];
      const nx = Math.max(0, Math.min(0.9999, (p.x - minX) / width));
      const bin = Math.floor(nx * ENV_BINS);
      const r = findRow(p.y);
      const lm = mapYToLandmark(p.y, r);
      binHas[bin] = true;
      if (lm < topEnv[bin]) topEnv[bin] = lm;
      if (lm > botEnv[bin]) botEnv[bin] = lm;
      rawDens[bin] += 1;

      const bx = Math.floor(nx * BM_W);
      const by = Math.max(0, Math.min(BM_H - 1, Math.floor(Math.max(0, Math.min(1, lm)) * BM_H)));
      bm[by * BM_W + bx] = Math.min(1, bm[by * BM_W + bx] + 0.55);
      // Slight neighbor bleed so thin strokes overlap cleanly in cosine comparison
      if (bx > 0) bm[by * BM_W + (bx - 1)] = Math.min(1, bm[by * BM_W + (bx - 1)] + 0.22);
      if (bx + 1 < BM_W) bm[by * BM_W + (bx + 1)] = Math.min(1, bm[by * BM_W + (bx + 1)] + 0.22);
      if (by > 0) bm[(by - 1) * BM_W + bx] = Math.min(1, bm[(by - 1) * BM_W + bx] + 0.18);
      if (by + 1 < BM_H) bm[(by + 1) * BM_W + bx] = Math.min(1, bm[(by + 1) * BM_W + bx] + 0.18);
    }
  }

  let maxDens = 1;
  for (let b = 0; b < ENV_BINS; b++) {
    if (!binHas[b]) {
      topEnv[b] = 0.55;
      botEnv[b] = 0.55;
    } else if (rawDens[b] > maxDens) {
      maxDens = rawDens[b];
    }
  }
  const xDensity = rawDens.map(d => Math.round((d / maxDens) * 100) / 100);
  const topRounded = topEnv.map(v => Math.round(v * 100) / 100);
  const botRounded = botEnv.map(v => Math.round(v * 100) / 100);
  const bmRounded = bm.map(v => Math.round(v * 100) / 100);

  // Derive compact envelope code & asc/desc counts from recognized char boxes if provided
  let ascenderCount = 0;
  let descenderCount = 0;
  let wordCount = 1;
  let envelopeCode = '';

  if (chars && chars.length > 0) {
    const parts: string[] = [];
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (c.isSpaceBefore && i > 0) {
        parts.push(' ');
        wordCount++;
      }
      const nt = c.normTop ?? 0.35;
      const nb = c.normBot ?? 0.75;
      const isAsc = nt < 0.24;
      const isDesc = nb > 0.85;
      if (isAsc) ascenderCount++;
      if (isDesc) descenderCount++;
      parts.push(isAsc && isDesc ? '↕' : isAsc ? '↑' : isDesc ? '↓' : '·');
    }
    envelopeCode = parts.join('');
  } else {
    // Fallback peak estimation directly from envelope bins
    let inAsc = false;
    let inDesc = false;
    for (let b = 0; b < ENV_BINS; b++) {
      if (!binHas[b]) {
        inAsc = false;
        inDesc = false;
        continue;
      }
      if (topEnv[b] < 0.24) {
        if (!inAsc) ascenderCount++;
        inAsc = true;
      } else inAsc = false;
      if (botEnv[b] > 0.85) {
        if (!inDesc) descenderCount++;
        inDesc = true;
      } else inDesc = false;
    }
    envelopeCode = `上${ascenderCount}/下${descenderCount}`;
  }

  return {
    topEnv: topRounded,
    botEnv: botRounded,
    xDensity,
    bitmap: bmRounded,
    aspectRatio: Math.round((width / Math.max(12, height)) * 100) / 100 || Math.round(aspectRatio * 100) / 100,
    wordCount,
    upperInkRatio: upperPts / totalPts,
    midInkRatio: midPts / totalPts,
    descInkRatio: descPts / totalPts,
    ascenderCount,
    descenderCount,
    envelopeCode,
  };
}

/** Persist a real learner-submitted whole-word / idiom / sentence silhouette for Engine ③. */
export function saveWholeWordSample(
  text: string,
  strokes: HandwritingStroke[],
  rows: WholeShapeRulingRow[]
): boolean {
  const clean = cleanPhraseForLexicon(text);
  if (clean.replace(/[^A-Za-z]/g, '').length < 2) return false;
  const descriptor = extractWholeShapeFeatures(strokes, rows);
  if (!descriptor) return false;

  const list = [...loadStoredWholeSamples()];
  list.unshift({
    text: clean,
    normKey: clean.toLowerCase(),
    createdAt: Date.now(),
    descriptor,
  });
  // Keep latest MAX_STORED_WHOLE_SAMPLES (max ~3 per unique phrase so storage stays lean)
  const counts = new Map<string, number>();
  const trimmed: StoredWholeWordSample[] = [];
  for (const item of list) {
    const c = counts.get(item.normKey) ?? 0;
    if (c >= 3) continue;
    counts.set(item.normKey, c + 1);
    trimmed.push(item);
    if (trimmed.length >= MAX_STORED_WHOLE_SAMPLES) break;
  }

  cachedStoredSamples = trimmed;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(WHOLE_SAMPLES_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore quota errors cleanly
    }
  }
  return true;
}

function cosineArray(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const av = a[i];
    const bv = b[i];
    dot += av * bv;
    na += av * av;
    nb += bv * bv;
  }
  const denom = Math.sqrt(na * nb);
  return denom > 1e-6 ? dot / denom : 0;
}

function envelopeSimilarity(
  topA: ArrayLike<number>,
  botA: ArrayLike<number>,
  topB: ArrayLike<number>,
  botB: ArrayLike<number>
): number {
  let errSum = 0;
  let active = 0;
  for (let i = 0; i < ENV_BINS; i++) {
    const aGap = Math.abs(botA[i] - topA[i]) < 0.04;
    const bGap = Math.abs(botB[i] - topB[i]) < 0.04;
    if (aGap && bGap) continue;
    active++;
    if (aGap !== bGap) {
      errSum += 0.28;
    } else {
      errSum += Math.abs(topA[i] - topB[i]) * 0.52 + Math.abs(botA[i] - botB[i]) * 0.48;
    }
  }
  if (active === 0) return 0;
  return Math.max(0, 1 - errSum / (active * 0.52));
}

function scoreCandidatesAgainstPhrase(
  letters: string,
  chars: WholeShapeCharLike[]
): { support: number; exactTopMatches: number } {
  const n = letters.length;
  if (n !== chars.length || n === 0) return { support: 0, exactTopMatches: 0 };
  let sum = 0;
  let exactTopMatches = 0;
  for (let i = 0; i < n; i++) {
    const target = letters[i];
    const targetLo = target.toLowerCase();
    const box = chars[i];
    if (box.char === target) {
      sum += Math.max(0.65, box.confidence);
      exactTopMatches++;
      continue;
    }
    if (box.char.toLowerCase() === targetLo) {
      sum += Math.max(0.55, box.confidence * 0.9);
      exactTopMatches += 0.8;
      continue;
    }
    let found = 0;
    for (let k = 0; k < Math.min(8, box.candidates.length); k++) {
      const cand = box.candidates[k];
      if (cand.char === target) {
        found = Math.max(found, cand.score);
        break;
      }
      if (cand.char.toLowerCase() === targetLo) {
        found = Math.max(found, cand.score * 0.88);
      }
    }
    sum += found;
  }
  return { support: sum / n, exactTopMatches };
}

/**
 * Engine ③ holistic evaluation for words, idioms, and sentences.
 * Combines:
 *   1) Real user-collected whole-word/phrase silhouettes (48x16 bitmap + 4-line envelope + zone ratios)
 *   2) Registered vocabulary lexicon 4-line Bouma envelope + per-character candidate beam support
 */
export function evaluateWholeShape(params: {
  strokes: HandwritingStroke[];
  rows: WholeShapeRulingRow[];
  chars: WholeShapeCharLike[];
  baseText: string;
}): WholeShapeEvaluation | null {
  const { strokes, rows, chars, baseText } = params;
  if (chars.length < 2) return null;
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const desc = extractWholeShapeFeatures(strokes, rows, chars);
  if (!desc) return null;

  const letterCount = chars.length;
  const avgCharConf = chars.reduce((s, c) => s + c.confidence, 0) / Math.max(1, letterCount);
  const storedSamples = loadStoredWholeSamples();

  // 1. Check real user-collected whole-word/idiom/sentence samples first!
  let bestSampleText: string | null = null;
  let bestSampleScore = 0;
  let bestSampleEnv = 0;
  let matchedSampleCount = 0;

  for (const s of storedSamples) {
    if (Math.abs(s.descriptor.wordCount - desc.wordCount) > 1) continue;
    const arDiff = Math.abs(
      Math.log((desc.aspectRatio + 0.2) / (s.descriptor.aspectRatio + 0.2))
    );
    if (arDiff > 0.7) continue;

    matchedSampleCount++;
    const bmSim = cosineArray(desc.bitmap, s.descriptor.bitmap);
    const envSim = envelopeSimilarity(
      desc.topEnv,
      desc.botEnv,
      s.descriptor.topEnv,
      s.descriptor.botEnv
    );
    const densSim = cosineArray(desc.xDensity, s.descriptor.xDensity);
    const zoneErr =
      Math.abs(desc.upperInkRatio - s.descriptor.upperInkRatio) +
      Math.abs(desc.midInkRatio - s.descriptor.midInkRatio) +
      Math.abs(desc.descInkRatio - s.descriptor.descInkRatio);
    const zoneSim = Math.max(0, 1 - zoneErr * 0.85);
    const rawVisual = bmSim * 0.38 + envSim * 0.32 + densSim * 0.16 + zoneSim * 0.14;

    const cleanLetters = s.text.replace(/[^A-Za-z]/g, '');
    const charCheck =
      cleanLetters.length === letterCount
        ? scoreCandidatesAgainstPhrase(cleanLetters, chars).support
        : rawVisual * 0.75;
    const combined = rawVisual * 0.56 + charCheck * 0.44;
    if (combined > bestSampleScore) {
      bestSampleScore = combined;
      bestSampleText = s.text;
      bestSampleEnv = envSim;
    }
  }

  // 2. Check registered vocabulary lexicon via 4-line Bouma envelope + char-candidate support
  const bucket = lexiconByLen.get(letterCount) || [];
  let bestLexText: string | null = null;
  let bestLexScore = 0;
  let bestLexEnv = 0;
  let baseTextLexScore = 0;
  const baseNorm = baseText.replace(/\s+/g, ' ').trim().toLowerCase();

  for (const entry of bucket) {
    // Fast word count filter
    if (Math.abs(entry.wordCount - desc.wordCount) > 1) continue;
    // Fast asc/desc count sanity filter
    if (Math.abs(entry.ascCount - desc.ascenderCount) > Math.max(2, Math.ceil(letterCount * 0.35))) {
      continue;
    }
    if (Math.abs(entry.descCount - desc.descenderCount) > Math.max(2, Math.ceil(letterCount * 0.35))) {
      continue;
    }

    const { support } = scoreCandidatesAgainstPhrase(entry.letters, chars);
    if (support < 0.34) continue;

    const envSim = envelopeSimilarity(desc.topEnv, desc.botEnv, entry.topEnv, entry.botEnv);
    const wordMatchBonus = entry.wordCount === desc.wordCount ? 0.04 : -0.05;
    const score = support * 0.68 + envSim * 0.32 + wordMatchBonus;

    if (entry.clean.toLowerCase() === baseNorm) {
      baseTextLexScore = Math.max(baseTextLexScore, score);
    }
    if (score > bestLexScore) {
      bestLexScore = score;
      bestLexText = entry.clean;
      bestLexEnv = envSim;
    }
  }

  const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const durationMs = Math.round((ended - started) * 10) / 10;

  // Decide transparently between user whole-word sample vs lexicon envelope vs silhouette-only
  if (bestSampleText && bestSampleScore >= 0.72 && bestSampleScore >= bestLexScore + 0.03) {
    const canOverride =
      bestSampleText.toLowerCase() !== baseNorm &&
      bestSampleScore >= 0.78 &&
      bestSampleEnv >= 0.62;
    return {
      matchedText: bestSampleText,
      score: Math.max(0, Math.min(0.99, bestSampleScore)),
      source: 'user_sample',
      shouldOverrideText: canOverride,
      envelopeCode: desc.envelopeCode,
      wordCount: desc.wordCount,
      ascenderCount: desc.ascenderCount,
      descenderCount: desc.descenderCount,
      envelopeFit: bestSampleEnv,
      durationMs,
      storedSampleMatches: matchedSampleCount,
    };
  }

  if (bestLexText && bestLexScore >= 0.60) {
    // Only refine final text when lexicon+envelope evidence is solid AND improves over raw low-confidence chars
    const improvesAmbiguous =
      bestLexText.toLowerCase() !== baseNorm &&
      bestLexScore >= 0.70 &&
      (avgCharConf < 0.84 || bestLexScore > baseTextLexScore + 0.06);
    return {
      matchedText: bestLexText,
      score: Math.max(0, Math.min(0.98, bestLexScore)),
      source: 'lexicon_envelope',
      shouldOverrideText: improvesAmbiguous,
      envelopeCode: desc.envelopeCode,
      wordCount: desc.wordCount,
      ascenderCount: desc.ascenderCount,
      descenderCount: desc.descenderCount,
      envelopeFit: bestLexEnv,
      durationMs,
      storedSampleMatches: matchedSampleCount,
    };
  }

  return {
    matchedText: null,
    score: 0,
    source: 'silhouette_only',
    shouldOverrideText: false,
    envelopeCode: desc.envelopeCode,
    wordCount: desc.wordCount,
    ascenderCount: desc.ascenderCount,
    descenderCount: desc.descenderCount,
    envelopeFit: 0,
    durationMs,
    storedSampleMatches: matchedSampleCount,
  };
}

/** Compact whole-phrase 4-line silhouette hint for AI-OCR (mode: 'text'). */
export function describeWholeShapeForOcr(
  strokes: HandwritingStroke[],
  rows: WholeShapeRulingRow[]
): string | undefined {
  const desc = extractWholeShapeFeatures(strokes, rows);
  if (!desc) return undefined;
  return `Whole-phrase 4-line silhouette: words~${desc.wordCount}, ascenders~${desc.ascenderCount}, descenders~${desc.descenderCount}, aspect=${desc.aspectRatio}, ink(upper=${Math.round(desc.upperInkRatio * 100)}%, mid=${Math.round(desc.midInkRatio * 100)}%, desc=${Math.round(desc.descInkRatio * 100)}%).`;
}
