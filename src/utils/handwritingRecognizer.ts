/**
 * Instant, 100% offline, ZERO-AI English handwriting recognizer (v2).
 *
 * Designed specifically for real human English handwriting habits:
 * - Authentic handwritten allograph templates (single-story 'a' & 'g', curved 't' & 'j',
 *   hooked 'l', arched 'r', fast 'e'/'k'/'s'/'y', etc.) PLUS upright & slanted font templates
 * - 4-line English ruling geometry blended with the writer's own median baseline rhythm
 * - Multi-feature matching: aspect-preserving blurred bitmap + 4x4 oriented stroke direction
 *   histogram (HOG) + stretched bitmap + gentle vertical-zone & soft loop priors
 * - Valley splitting for fast connected letter pairs & generous dot/crossbar grouping
 * - Generous, fair target evaluation: case-insensitive, stray-speck tolerant, ligature-aware
 *   ('rn'<->'m', 'vv'<->'w', 'cl'<->'d', 'li'<->'h'), lookalike confusion pairs,
 *   edit-distance tolerance, and top-K candidate alignment
 */

import { HandwritingStroke, HandwritingPoint } from './handwritingStorage';

export interface RulingRowGeometry {
  index: number;
  /** Top ascender line Y */
  top: number;
  /** Midline (x-height top) Y */
  mid: number;
  /** Baseline (red/rose solid line) Y */
  base: number;
  /** Bottom descender line Y */
  bottom: number;
  /** Full row height */
  height: number;
}

/** Standard English 4-line proportions inside a single row height */
export const RULING_RATIOS = {
  top: 0.14,
  mid: 0.42,
  base: 0.74,
  bottom: 0.94,
} as const;

export function buildRulingRows(rowCount: number, rowHeight: number, paddingTop = 0): RulingRowGeometry[] {
  const rows: RulingRowGeometry[] = [];
  for (let i = 0; i < rowCount; i++) {
    const rowStart = paddingTop + i * rowHeight;
    rows.push({
      index: i,
      top: rowStart + rowHeight * RULING_RATIOS.top,
      mid: rowStart + rowHeight * RULING_RATIOS.mid,
      base: rowStart + rowHeight * RULING_RATIOS.base,
      bottom: rowStart + rowHeight * RULING_RATIOS.bottom,
      height: rowHeight,
    });
  }
  return rows;
}

export interface CharacterCandidate {
  char: string;
  score: number;
}

export interface RecognizedCharBox {
  char: string;
  confidence: number;
  candidates: CharacterCandidate[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  rowIndex: number;
  isSpaceBefore: boolean;
}

export interface HandwritingRecognitionResult {
  text: string;
  chars: RecognizedCharBox[];
  durationMs: number;
  hasStrokes: boolean;
}

export interface TargetMatchEvaluation {
  expected: string;
  recognized: string;
  isExactMatch: boolean;
  isCandidateMatch: boolean;
  /** True when the handwriting is clearly close enough / forgivably recognized */
  isGenerousMatch: boolean;
  similarity: number; // 0..1
  charMatches: Array<{ expected: string; got: string; status: 'match' | 'close' | 'miss' }>;
}

const GRID = 20;
const GRID_LEN = GRID * GRID;
const HOG_CELLS = 4; // 4x4 grid * 4 orientation bins = 64 floats
const HOG_LEN = HOG_CELLS * HOG_CELLS * 4;

const ASCENDER_CHARS = new Set('bdfhkltABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
const DESCENDER_CHARS = new Set('gjpqy'.split(''));
const DOT_CHARS = new Set(['i', 'j']);
const CROSS_CHARS = new Set(['t', 'f', 'A', 'E', 'F', 'H', 'I', 'T', 'x', 'X', 'z', 'Z']);
const WIDE_CHARS = new Set(['m', 'w', 'M', 'W']);
const NARROW_CHARS = new Set(['i', 'l', 'j', 'r', 't', 'f', 'I', "'"]);
const LOOP_CHARS = new Set('abdegopqABDOPQR'.split(''));

interface CharTemplate {
  char: string;
  aspectVec: Float32Array;
  aspectNorm: number;
  stretchVec: Float32Array;
  stretchNorm: number;
  hogVec: Float32Array;
  hogNorm: number;
  aspectRatio: number;
  holes: number;
  hasAscender: boolean;
  hasDescender: boolean;
  isLower: boolean;
}

const CHARSET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-'".split('');

const TEMPLATE_FONTS = [
  '400 54px "Helvetica Neue", Arial, sans-serif',
  '500 52px Arial, Helvetica, sans-serif',
  '400 54px Verdana, Geneva, sans-serif',
  '400 54px Georgia, serif',
  '400 54px "Trebuchet MS", sans-serif',
  '400 54px "Comic Sans MS", "Bradley Hand", sans-serif',
];

/**
 * Hand-crafted human handwriting allograph polylines in normalized [0..1, 0..1] box coordinates.
 * Captures the shapes people ACTUALLY write (single-story a & g, hooked t & j & l, etc.).
 */
const HANDWRITTEN_ALLOGRAPHS: Record<string, Array<Array<Array<[number, number]>>>> = {
  a: [
    // Single-story round 'a' with straight right stem (most common handwritten form!)
    [
      [[0.72, 0.25], [0.5, 0.14], [0.24, 0.22], [0.14, 0.5], [0.24, 0.78], [0.5, 0.86], [0.72, 0.72], [0.76, 0.45]],
      [[0.76, 0.16], [0.76, 0.84], [0.84, 0.88]],
    ],
    // Single-stroke looped 'a'
    [
      [[0.72, 0.26], [0.46, 0.14], [0.2, 0.28], [0.15, 0.58], [0.3, 0.84], [0.58, 0.84], [0.76, 0.62], [0.78, 0.18], [0.78, 0.84], [0.88, 0.86]],
    ],
  ],
  b: [
    [
      [[0.22, 0.08], [0.22, 0.9]],
      [[0.22, 0.54], [0.42, 0.42], [0.68, 0.46], [0.82, 0.64], [0.76, 0.84], [0.5, 0.9], [0.22, 0.82]],
    ],
  ],
  c: [
    [
      [[0.8, 0.28], [0.62, 0.14], [0.34, 0.18], [0.18, 0.48], [0.28, 0.78], [0.56, 0.88], [0.82, 0.74]],
    ],
  ],
  d: [
    [
      [[0.76, 0.48], [0.54, 0.4], [0.26, 0.48], [0.18, 0.72], [0.3, 0.88], [0.58, 0.88], [0.78, 0.74]],
      [[0.78, 0.08], [0.78, 0.9]],
    ],
  ],
  e: [
    // Classic handwritten horizontal-start 'e'
    [
      [[0.18, 0.52], [0.82, 0.48], [0.78, 0.24], [0.54, 0.12], [0.26, 0.22], [0.16, 0.54], [0.28, 0.82], [0.6, 0.88], [0.84, 0.74]],
    ],
    // Quick tilted fast 'e'
    [
      [[0.24, 0.5], [0.76, 0.36], [0.62, 0.14], [0.3, 0.2], [0.18, 0.56], [0.32, 0.84], [0.68, 0.84], [0.84, 0.7]],
    ],
  ],
  f: [
    [
      [[0.76, 0.18], [0.62, 0.08], [0.46, 0.16], [0.44, 0.46], [0.44, 0.9]],
      [[0.2, 0.42], [0.76, 0.4]],
    ],
  ],
  g: [
    // Single-story 'g' with J-hook descender (90% of real handwriting!)
    [
      [[0.76, 0.2], [0.5, 0.12], [0.24, 0.24], [0.2, 0.48], [0.36, 0.6], [0.62, 0.58], [0.78, 0.42]],
      [[0.78, 0.14], [0.78, 0.72], [0.68, 0.9], [0.42, 0.94], [0.22, 0.82]],
    ],
    // Single-stroke 'g'
    [
      [[0.74, 0.22], [0.44, 0.12], [0.2, 0.28], [0.22, 0.54], [0.48, 0.6], [0.76, 0.46], [0.78, 0.16], [0.76, 0.74], [0.58, 0.94], [0.3, 0.92], [0.18, 0.78]],
    ],
  ],
  h: [
    [
      [[0.22, 0.08], [0.22, 0.9]],
      [[0.22, 0.58], [0.42, 0.42], [0.66, 0.44], [0.78, 0.62], [0.78, 0.9]],
    ],
  ],
  i: [
    [[[0.5, 0.34], [0.5, 0.9]]],
    [[[0.5, 0.36], [0.5, 0.84], [0.64, 0.88]]],
  ],
  j: [
    [[[0.62, 0.24], [0.62, 0.74], [0.48, 0.92], [0.24, 0.9], [0.18, 0.76]]],
  ],
  k: [
    [
      [[0.22, 0.08], [0.22, 0.9]],
      [[0.76, 0.38], [0.28, 0.64], [0.78, 0.9]],
    ],
  ],
  l: [
    [[[0.48, 0.08], [0.48, 0.9]]],
    [[[0.45, 0.08], [0.45, 0.82], [0.58, 0.9], [0.7, 0.86]]],
  ],
  m: [
    [
      [[0.1, 0.22], [0.1, 0.86]],
      [[0.1, 0.42], [0.26, 0.2], [0.44, 0.28], [0.48, 0.5], [0.48, 0.86]],
      [[0.48, 0.42], [0.66, 0.2], [0.84, 0.28], [0.88, 0.5], [0.88, 0.86]],
    ],
  ],
  n: [
    [
      [[0.2, 0.18], [0.2, 0.88]],
      [[0.2, 0.44], [0.42, 0.18], [0.68, 0.22], [0.8, 0.44], [0.8, 0.88]],
    ],
  ],
  o: [
    [
      [[0.52, 0.14], [0.26, 0.22], [0.14, 0.5], [0.26, 0.8], [0.54, 0.88], [0.8, 0.74], [0.84, 0.44], [0.7, 0.18], [0.52, 0.14]],
    ],
    // Slightly open top fast 'o'
    [
      [[0.42, 0.18], [0.2, 0.3], [0.14, 0.58], [0.3, 0.84], [0.6, 0.86], [0.84, 0.64], [0.8, 0.32], [0.58, 0.16]],
    ],
  ],
  p: [
    [
      [[0.22, 0.14], [0.22, 0.94]],
      [[0.22, 0.22], [0.52, 0.12], [0.78, 0.22], [0.82, 0.46], [0.64, 0.62], [0.22, 0.58]],
    ],
  ],
  q: [
    [
      [[0.76, 0.22], [0.48, 0.12], [0.22, 0.24], [0.18, 0.48], [0.38, 0.62], [0.72, 0.56]],
      [[0.76, 0.14], [0.76, 0.94]],
    ],
    [
      [[0.76, 0.22], [0.48, 0.12], [0.22, 0.24], [0.18, 0.48], [0.38, 0.62], [0.72, 0.56]],
      [[0.76, 0.14], [0.76, 0.94], [0.92, 0.78]],
    ],
  ],
  r: [
    // Classic quick handwritten 'r'
    [
      [[0.26, 0.18], [0.26, 0.88]],
      [[0.26, 0.44], [0.46, 0.2], [0.72, 0.18], [0.82, 0.28]],
    ],
    // Single-stroke curved 'r'
    [
      [[0.28, 0.88], [0.28, 0.22], [0.48, 0.18], [0.78, 0.24]],
    ],
  ],
  s: [
    [
      [[0.78, 0.26], [0.56, 0.14], [0.28, 0.22], [0.22, 0.4], [0.48, 0.52], [0.76, 0.62], [0.78, 0.8], [0.48, 0.9], [0.18, 0.78]],
    ],
  ],
  t: [
    // Hooked bottom 't' (very common handwritten form!)
    [
      [[0.46, 0.1], [0.46, 0.76], [0.58, 0.88], [0.78, 0.8]],
      [[0.22, 0.36], [0.76, 0.34]],
    ],
    // Straight 't'
    [
      [[0.5, 0.1], [0.5, 0.88]],
      [[0.22, 0.36], [0.78, 0.36]],
    ],
  ],
  u: [
    [
      [[0.2, 0.18], [0.2, 0.64], [0.32, 0.84], [0.58, 0.86], [0.78, 0.64], [0.8, 0.18], [0.82, 0.86]],
    ],
    [
      [[0.2, 0.18], [0.22, 0.68], [0.4, 0.86], [0.64, 0.84], [0.8, 0.6], [0.8, 0.18]],
    ],
  ],
  v: [
    [[[0.14, 0.18], [0.5, 0.88], [0.86, 0.18]]],
  ],
  w: [
    [[[0.08, 0.18], [0.26, 0.86], [0.5, 0.36], [0.74, 0.86], [0.92, 0.18]]],
    [[[0.08, 0.18], [0.22, 0.82], [0.38, 0.86], [0.5, 0.44], [0.64, 0.86], [0.82, 0.82], [0.92, 0.18]]],
  ],
  x: [
    [
      [[0.18, 0.18], [0.82, 0.86]],
      [[0.82, 0.18], [0.18, 0.86]],
    ],
  ],
  y: [
    // Rounded cup + descender hook
    [
      [[0.18, 0.16], [0.22, 0.46], [0.42, 0.58], [0.72, 0.48], [0.8, 0.16]],
      [[0.8, 0.16], [0.76, 0.72], [0.56, 0.92], [0.28, 0.9]],
    ],
    // Diagonal straight 'y'
    [
      [[0.18, 0.16], [0.5, 0.54]],
      [[0.82, 0.16], [0.32, 0.94]],
    ],
  ],
  z: [
    [[[0.18, 0.2], [0.82, 0.2], [0.18, 0.84], [0.84, 0.84]]],
    // Crossed 'z'
    [
      [[0.18, 0.2], [0.82, 0.2], [0.18, 0.84], [0.84, 0.84]],
      [[0.3, 0.52], [0.72, 0.52]],
    ],
  ],
};

let cachedTemplates: CharTemplate[] | null = null;

function blurGrid(src: Float32Array): Float32Array {
  const dst = new Float32Array(GRID_LEN);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      let sum = 0;
      let weight = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= GRID) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= GRID) continue;
          const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
          sum += src[ny * GRID + nx] * w;
          weight += w;
        }
      }
      dst[y * GRID + x] = sum / weight;
    }
  }
  return dst;
}

/**
 * Lightweight 4x4 spatial oriented gradient histogram (4 angle bins: 0, 45, 90, 135 deg).
 * Huge boost for distinguishing c/e/o, u/n/v, b/d/p/q, k/h/r, s/z!
 */
function computeHOG(grid: Float32Array): Float32Array {
  const hog = new Float32Array(HOG_LEN);
  const cellSize = GRID / HOG_CELLS;

  for (let y = 1; y < GRID - 1; y++) {
    const cy = Math.min(HOG_CELLS - 1, Math.floor(y / cellSize));
    for (let x = 1; x < GRID - 1; x++) {
      const gx = grid[y * GRID + (x + 1)] - grid[y * GRID + (x - 1)];
      const gy = grid[(y + 1) * GRID + x] - grid[(y - 1) * GRID + x];
      const mag = Math.hypot(gx, gy);
      if (mag < 0.04) continue;

      let angle = Math.atan2(gy, gx); // -pi..pi
      if (angle < 0) angle += Math.PI; // 0..pi (unsigned edge orientation)
      const bin = Math.min(3, Math.floor((angle / Math.PI) * 4));
      const cx = Math.min(HOG_CELLS - 1, Math.floor(x / cellSize));
      hog[(cy * HOG_CELLS + cx) * 4 + bin] += mag;
    }
  }
  return hog;
}

function vectorNorm(vec: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < vec.length; i++) sum += vec[i] * vec[i];
  return Math.sqrt(sum) || 1;
}

function cosineSim(a: Float32Array, aNorm: number, b: Float32Array, bNorm: number): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot / (aNorm * bNorm);
}

/** Fast flood-fill hole detector on a 20x20 mask */
function countEnclosedHoles(raw: Float32Array): number {
  const threshold = 0.22;
  const visited = new Uint8Array(GRID_LEN);
  const queue = new Int32Array(GRID_LEN);

  let head = 0;
  let tail = 0;
  const enqueue = (idx: number) => {
    if (!visited[idx] && raw[idx] < threshold) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < GRID; x++) {
    enqueue(x);
    enqueue((GRID - 1) * GRID + x);
  }
  for (let y = 0; y < GRID; y++) {
    enqueue(y * GRID);
    enqueue(y * GRID + (GRID - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % GRID;
    const y = (idx - x) / GRID;
    if (x > 0) enqueue(idx - 1);
    if (x < GRID - 1) enqueue(idx + 1);
    if (y > 0) enqueue(idx - GRID);
    if (y < GRID - 1) enqueue(idx + GRID);
  }

  let holes = 0;
  for (let i = 0; i < GRID_LEN; i++) {
    if (!visited[i] && raw[i] < threshold) {
      let count = 0;
      head = 0;
      tail = 0;
      visited[i] = 1;
      queue[tail++] = i;
      while (head < tail) {
        const idx = queue[head++];
        count++;
        const x = idx % GRID;
        const y = (idx - x) / GRID;
        if (x > 0 && !visited[idx - 1] && raw[idx - 1] < threshold) {
          visited[idx - 1] = 1;
          queue[tail++] = idx - 1;
        }
        if (x < GRID - 1 && !visited[idx + 1] && raw[idx + 1] < threshold) {
          visited[idx + 1] = 1;
          queue[tail++] = idx + 1;
        }
        if (y > 0 && !visited[idx - GRID] && raw[idx - GRID] < threshold) {
          visited[idx - GRID] = 1;
          queue[tail++] = idx - GRID;
        }
        if (y < GRID - 1 && !visited[idx + GRID] && raw[idx + GRID] < threshold) {
          visited[idx + GRID] = 1;
          queue[tail++] = idx + GRID;
        }
      }
      if (count >= 4) holes++;
    }
  }
  return holes;
}

function rasterizeCanvasBounds(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): { rawAspect: Float32Array; rawStretch: Float32Array; aspectRatio: number } | null {
  const img = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = img[(y * w + x) * 4 + 3];
      if (alpha > 24) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  const bw = Math.max(1, maxX - minX + 1);
  const bh = Math.max(1, maxY - minY + 1);
  const aspectRatio = bw / bh;

  const rawAspect = new Float32Array(GRID_LEN);
  const rawStretch = new Float32Array(GRID_LEN);
  const maxDim = Math.max(bw, bh);
  const pad = 2;
  const drawSize = GRID - pad * 2;
  const scaleA = drawSize / maxDim;
  const offsetX = pad + (drawSize - bw * scaleA) / 2;
  const offsetY = pad + (drawSize - bh * scaleA) / 2;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const alpha = img[(y * w + x) * 4 + 3] / 255;
      if (alpha < 0.08) continue;

      const ax = Math.min(GRID - 1, Math.max(0, Math.floor(offsetX + (x - minX) * scaleA)));
      const ay = Math.min(GRID - 1, Math.max(0, Math.floor(offsetY + (y - minY) * scaleA)));
      if (alpha > rawAspect[ay * GRID + ax]) rawAspect[ay * GRID + ax] = alpha;

      const sx = Math.min(GRID - 1, Math.max(0, Math.floor(pad + ((x - minX) / bw) * drawSize)));
      const sy = Math.min(GRID - 1, Math.max(0, Math.floor(pad + ((y - minY) / bh) * drawSize)));
      if (alpha > rawStretch[sy * GRID + sx]) rawStretch[sy * GRID + sx] = alpha;
    }
  }

  return { rawAspect, rawStretch, aspectRatio };
}

function pushTemplateFromCanvas(
  list: CharTemplate[],
  char: string,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  const ras = rasterizeCanvasBounds(ctx, w, h);
  if (!ras) return;
  const aspectVec = blurGrid(ras.rawAspect);
  const stretchVec = blurGrid(ras.rawStretch);
  const hogVec = computeHOG(aspectVec);
  list.push({
    char,
    aspectVec,
    aspectNorm: vectorNorm(aspectVec),
    stretchVec,
    stretchNorm: vectorNorm(stretchVec),
    hogVec,
    hogNorm: vectorNorm(hogVec),
    aspectRatio: ras.aspectRatio,
    holes: countEnclosedHoles(ras.rawStretch),
    hasAscender: ASCENDER_CHARS.has(char),
    hasDescender: DESCENDER_CHARS.has(char),
    isLower: char >= 'a' && char <= 'z',
  });
}

function getTemplates(): CharTemplate[] {
  if (cachedTemplates) return cachedTemplates;
  if (typeof document === 'undefined') return [];

  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  const list: CharTemplate[] = [];
  const slants = [0, -0.17]; // Upright + natural right-handwriting slant!

  // 1. Multi-font upright & slanted templates
  for (const ch of CHARSET) {
    for (let fIdx = 0; fIdx < TEMPLATE_FONTS.length; fIdx++) {
      const font = TEMPLATE_FONTS[fIdx];
      const angleList = fIdx <= 1 ? slants : [0];
      for (const shear of angleList) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = font;
        if (shear !== 0) {
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.transform(1, 0, shear, 1, 0, 0);
          ctx.fillText(ch, 0, 0);
        } else {
          ctx.fillText(ch, canvas.width / 2, canvas.height / 2);
        }
        ctx.restore();
        pushTemplateFromCanvas(list, ch, ctx, canvas.width, canvas.height);
      }
    }
  }

  // 2. Authentic human handwritten vector allographs (upright + slanted!)
  for (const [ch, variants] of Object.entries(HANDWRITTEN_ALLOGRAPHS)) {
    const isTall = ASCENDER_CHARS.has(ch) || DESCENDER_CHARS.has(ch);
    const boxW = WIDE_CHARS.has(ch) ? 62 : NARROW_CHARS.has(ch) ? 30 : 48;
    const boxH = isTall ? 68 : 48;
    const ox = (canvas.width - boxW) / 2;
    const oy = (canvas.height - boxH) / 2;

    for (const strokes of variants) {
      for (const shear of slants) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 5.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (shear !== 0) {
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.transform(1, 0, shear, 1, 0, 0);
          ctx.translate(-canvas.width / 2, -canvas.height / 2);
        }

        for (const poly of strokes) {
          if (poly.length === 0) continue;
          ctx.beginPath();
          ctx.moveTo(ox + poly[0][0] * boxW, oy + poly[0][1] * boxH);
          for (let i = 1; i < poly.length; i++) {
            ctx.lineTo(ox + poly[i][0] * boxW, oy + poly[i][1] * boxH);
          }
          ctx.stroke();
        }
        ctx.restore();
        pushTemplateFromCanvas(list, ch, ctx, canvas.width, canvas.height);
      }
    }
  }

  cachedTemplates = list;
  return list;
}

interface StrokeBox {
  stroke: HandwritingStroke;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  rowIndex: number;
  isDot: boolean;
  isHBar: boolean;
  isMicroSpeck: boolean;
}

function computeStrokeBox(stroke: HandwritingStroke, rows: RulingRowGeometry[]): StrokeBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const p of stroke.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const width = Math.max(0.5, maxX - minX);
  const height = Math.max(0.5, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  let bestRow = 0;
  let bestDist = Infinity;
  for (const r of rows) {
    const center = (r.mid + r.base) / 2;
    const dist = Math.abs(cy - center);
    if (dist < bestDist) {
      bestDist = dist;
      bestRow = r.index;
    }
  }

  const row = rows[bestRow] || rows[0];
  const xHeight = Math.max(12, row ? row.base - row.mid : 24);
  const isMicroSpeck = stroke.points.length <= 2 && width < 4 && height < 4;
  const isDot = width < xHeight * 0.48 && height < xHeight * 0.48;
  const isHBar = width > height * 1.9 && width >= xHeight * 0.22 && height < xHeight * 0.56;

  return {
    stroke,
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    cx,
    cy,
    rowIndex: bestRow,
    isDot,
    isHBar,
    isMicroSpeck,
  };
}

interface CharCluster {
  boxes: StrokeBox[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  rowIndex: number;
  hasUpperDot: boolean;
  hasCrossbar: boolean;
}

function makeCluster(boxes: StrokeBox[], rowIndex: number): CharCluster {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  const hasUpperDot =
    boxes.length >= 2 &&
    boxes.some(b => {
      if (!b.isDot) return false;
      const others = boxes.filter(o => o !== b);
      const otherTop = Math.min(...others.map(o => o.minY));
      return b.maxY <= otherTop + Math.max(6, (maxY - minY) * 0.34);
    });
  const hasCrossbar = boxes.length >= 2 && boxes.some(b => b.isHBar);
  return { boxes, minX, minY, maxX, maxY, rowIndex, hasUpperDot, hasCrossbar };
}

/**
 * Splits an unusually wide multi-stroke cluster at the deepest horizontal ink gap
 * (helps fast writers who accidentally let two neighboring letters touch!).
 */
function maybeSplitWideCluster(group: StrokeBox[], xHeight: number): StrokeBox[][] {
  if (group.length < 2) return [group];
  const gMinX = Math.min(...group.map(b => b.minX));
  const gMaxX = Math.max(...group.map(b => b.maxX));
  const totalW = gMaxX - gMinX;
  if (totalW <= xHeight * 1.75 || group.some(b => b.isHBar)) return [group];

  // Try partitioning sorted strokes into left/right where overlap is smallest
  const sorted = [...group].sort((a, b) => a.cx - b.cx);
  let bestSplit = -1;
  let bestScore = Infinity;
  for (let i = 1; i < sorted.length; i++) {
    const leftMax = Math.max(...sorted.slice(0, i).map(b => b.maxX));
    const rightMin = Math.min(...sorted.slice(i).map(b => b.minX));
    const overlap = leftMax - rightMin;
    if (overlap < xHeight * 0.08 && overlap < bestScore) {
      bestScore = overlap;
      bestSplit = i;
    }
  }
  if (bestSplit > 0) {
    return [sorted.slice(0, bestSplit), sorted.slice(bestSplit)];
  }
  return [group];
}

function segmentRowIntoClusters(rowBoxes: StrokeBox[], row: RulingRowGeometry): CharCluster[] {
  if (rowBoxes.length === 0) return [];
  const xHeight = Math.max(12, row.base - row.mid);

  // Drop accidental single-pixel dust specks unless they're the only strokes
  const nonSpecks = rowBoxes.filter(b => !b.isMicroSpeck || b.cy < row.mid + xHeight * 0.35);
  const working = nonSpecks.length > 0 ? nonSpecks : rowBoxes;

  // Separate dots sitting above midline so they reliably attach to i / j stems
  const dots: StrokeBox[] = [];
  const main: StrokeBox[] = [];
  for (const b of working) {
    if (b.isDot && b.cy < row.base - xHeight * 0.45) {
      dots.push(b);
    } else {
      main.push(b);
    }
  }

  main.sort((a, b) => a.minX - b.minX);

  const clusters: StrokeBox[][] = [];
  for (const box of main) {
    let targetCluster: StrokeBox[] | null = null;
    let bestScore = -Infinity;

    for (const group of clusters) {
      let gMinX = Infinity;
      let gMaxX = -Infinity;
      let gMinY = Infinity;
      let gMaxY = -Infinity;
      for (const gb of group) {
        if (gb.minX < gMinX) gMinX = gb.minX;
        if (gb.maxX > gMaxX) gMaxX = gb.maxX;
        if (gb.minY < gMinY) gMinY = gb.minY;
        if (gb.maxY > gMaxY) gMaxY = gb.maxY;
      }

      const overlapX = Math.min(gMaxX, box.maxX) - Math.max(gMinX, box.minX);
      const minW = Math.min(gMaxX - gMinX, box.width);
      const xGap = Math.max(0, Math.max(gMinX - box.maxX, box.minX - gMaxX));
      const verticalOverlap = Math.min(gMaxY, box.maxY) - Math.max(gMinY, box.minY);
      const touches = verticalOverlap > -xHeight * 0.24;

      const isCrossMerge =
        (box.isHBar || group.some(gb => gb.isHBar)) &&
        touches &&
        (overlapX > -xHeight * 0.16 || Math.abs(box.cx - (gMinX + gMaxX) / 2) < xHeight * 0.56);

      const isOverlapMerge =
        touches &&
        ((minW > 0 && overlapX > minW * 0.22) || overlapX > xHeight * 0.11);

      const combinedW = Math.max(gMaxX, box.maxX) - Math.min(gMinX, box.minX);
      const notTooWide = combinedW < xHeight * 1.95 || box.isHBar || group.some(gb => gb.isHBar);

      const isClosePart =
        touches &&
        xGap <= xHeight * 0.08 &&
        notTooWide &&
        combinedW < xHeight * 1.3;

      if ((isCrossMerge || isOverlapMerge || isClosePart) && notTooWide) {
        const score = overlapX - xGap;
        if (score > bestScore) {
          bestScore = score;
          targetCluster = group;
        }
      }
    }

    if (targetCluster) {
      targetCluster.push(box);
    } else {
      clusters.push([box]);
    }
  }

  // Re-attach dots (slightly right-biased for natural right-handed writing!)
  const orphanDots: StrokeBox[] = [];
  for (const dot of dots) {
    let bestGroup: StrokeBox[] | null = null;
    let bestDist = Infinity;
    for (const group of clusters) {
      const gMinX = Math.min(...group.map(g => g.minX));
      const gMaxX = Math.max(...group.map(g => g.maxX));
      const gMinY = Math.min(...group.map(g => g.minY));
      const gCx = (gMinX + gMaxX) / 2;
      // Right-handed writers tend to dot slightly to the right of the stem
      const dx = Math.abs(dot.cx - (gCx + xHeight * 0.08));
      const isNarrowStem = gMaxX - gMinX < xHeight * 0.78;
      if (isNarrowStem && dot.cy <= gMinY + xHeight * 0.45 && dx < xHeight * 0.78) {
        if (dx < bestDist) {
          bestDist = dx;
          bestGroup = group;
        }
      }
    }
    if (bestGroup) {
      bestGroup.push(dot);
    } else if (!dot.isMicroSpeck) {
      orphanDots.push(dot);
    }
  }

  // Only keep orphan dots if they aren't right next to the edge (avoid stray pinky/tip taps)
  for (const dot of orphanDots) {
    if (dot.width >= 3.5 || dot.height >= 3.5) {
      clusters.push([dot]);
    }
  }

  const finalGroups: StrokeBox[][] = [];
  for (const g of clusters) {
    finalGroups.push(...maybeSplitWideCluster(g, xHeight));
  }

  return finalGroups
    .map(group => makeCluster(group, row.index))
    .sort((a, b) => a.minX - b.minX);
}

/** Gently estimates the writer's actual baseline rhythm in a row blended with the 4-line guide */
function estimateAdaptiveRow(row: RulingRowGeometry, clusters: CharCluster[]): RulingRowGeometry {
  if (clusters.length < 2) return row;
  const xHeight = Math.max(12, row.base - row.mid);

  const bottoms = clusters
    .filter(c => c.maxY - c.minY > xHeight * 0.45 && c.maxY < row.bottom + xHeight * 0.25)
    .map(c => c.maxY)
    .sort((a, b) => a - b);

  if (bottoms.length < 2) return row;
  // Take 60th percentile (avoids descenders like g/y pulling the baseline down!)
  const estBase = bottoms[Math.min(bottoms.length - 1, Math.floor(bottoms.length * 0.52))];
  const drift = estBase - row.base;
  // Blend conservatively (max 25% shift) so 4-line ruling stays authoritative
  const clampedDrift = Math.max(-xHeight * 0.24, Math.min(xHeight * 0.24, drift * 0.55));
  return {
    ...row,
    mid: row.mid + clampedDrift,
    base: row.base + clampedDrift,
  };
}

function rasterizeCluster(cluster: CharCluster): {
  aspectVec: Float32Array;
  aspectNorm: number;
  stretchVec: Float32Array;
  stretchNorm: number;
  hogVec: Float32Array;
  hogNorm: number;
  aspectRatio: number;
  holes: number;
} {
  const rawAspect = new Float32Array(GRID_LEN);
  const rawStretch = new Float32Array(GRID_LEN);
  const bw = Math.max(1, cluster.maxX - cluster.minX);
  const bh = Math.max(1, cluster.maxY - cluster.minY);
  const aspectRatio = bw / bh;

  const pad = 2;
  const drawSize = GRID - pad * 2;
  const maxDim = Math.max(bw, bh);
  const scaleA = drawSize / maxDim;
  const offsetX = pad + (drawSize - bw * scaleA) / 2;
  const offsetY = pad + (drawSize - bh * scaleA) / 2;

  const stamp = (grid: Float32Array, gx: number, gy: number) => {
    const ix = Math.round(gx);
    const iy = Math.round(gy);
    for (let dy = -1; dy <= 1; dy++) {
      const ny = iy + dy;
      if (ny < 0 || ny >= GRID) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = ix + dx;
        if (nx < 0 || nx >= GRID) continue;
        const val = dx === 0 && dy === 0 ? 1.0 : dx === 0 || dy === 0 ? 0.58 : 0.28;
        const idx = ny * GRID + nx;
        if (val > grid[idx]) grid[idx] = val;
      }
    }
  };

  for (const box of cluster.boxes) {
    const pts: HandwritingPoint[] = box.stroke.points;
    if (pts.length === 0) continue;

    if (pts.length === 1) {
      const p = pts[0];
      stamp(rawAspect, offsetX + (p.x - cluster.minX) * scaleA, offsetY + (p.y - cluster.minY) * scaleA);
      stamp(
        rawStretch,
        pad + ((p.x - cluster.minX) / bw) * drawSize,
        pad + ((p.y - cluster.minY) / bh) * drawSize
      );
      continue;
    }

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.min(48, Math.ceil((segLen / maxDim) * GRID * 2.8)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        stamp(rawAspect, offsetX + (x - cluster.minX) * scaleA, offsetY + (y - cluster.minY) * scaleA);
        stamp(
          rawStretch,
          pad + ((x - cluster.minX) / bw) * drawSize,
          pad + ((y - cluster.minY) / bh) * drawSize
        );
      }
    }
  }

  const holes = countEnclosedHoles(rawStretch);
  const aspectVec = blurGrid(rawAspect);
  const stretchVec = blurGrid(rawStretch);
  const hogVec = computeHOG(aspectVec);

  return {
    aspectVec,
    aspectNorm: vectorNorm(aspectVec),
    stretchVec,
    stretchNorm: vectorNorm(stretchVec),
    hogVec,
    hogNorm: vectorNorm(hogVec),
    aspectRatio,
    holes,
  };
}

function classifyCluster(
  cluster: CharCluster,
  row: RulingRowGeometry,
  templates: CharTemplate[]
): CharacterCandidate[] {
  const xHeight = Math.max(12, row.base - row.mid);
  const cw = Math.max(1, cluster.maxX - cluster.minX);
  const ch = Math.max(1, cluster.maxY - cluster.minY);

  // Fast-path punctuation detection from 4-line position
  if (cluster.boxes.length === 1 && cluster.boxes[0].isHBar && cw > ch * 1.9 && ch < xHeight * 0.48) {
    return [
      { char: '-', score: 0.96 },
      { char: "'", score: 0.2 },
    ];
  }
  if (cluster.maxY < row.mid + xHeight * 0.35 && ch < xHeight * 0.65 && cw < xHeight * 0.55) {
    return [
      { char: "'", score: 0.9 },
      { char: '-', score: 0.2 },
    ];
  }

  // Tolerant 4-line vertical zone detection (real handwriting drifts slightly!)
  const hasAscender = cluster.minY < row.mid - xHeight * 0.22;
  const hasDescender = cluster.maxY > row.base + xHeight * 0.24;

  const features = rasterizeCluster(cluster);
  const bestByChar = new Map<string, number>();

  for (const tpl of templates) {
    const simAspect = cosineSim(features.aspectVec, features.aspectNorm, tpl.aspectVec, tpl.aspectNorm);
    const simStretch = cosineSim(features.stretchVec, features.stretchNorm, tpl.stretchVec, tpl.stretchNorm);
    const simHog = cosineSim(features.hogVec, features.hogNorm, tpl.hogVec, tpl.hogNorm);

    let score = simAspect * 0.42 + simHog * 0.36 + simStretch * 0.22;

    // Gentle aspect ratio agreement
    const arDiff = Math.abs(Math.log((features.aspectRatio + 0.1) / (tpl.aspectRatio + 0.1)));
    score -= Math.min(0.2, arDiff * 0.11);

    // Tolerant 4-line vertical zone scoring (softened so slightly short/tall strokes stay competitive!)
    if (tpl.char !== '-' && tpl.char !== "'") {
      if (hasAscender === tpl.hasAscender) {
        score += 0.055;
      } else if (hasAscender && !tpl.hasAscender) {
        score -= 0.065;
      } else if (!hasAscender && tpl.hasAscender) {
        score -= 0.07;
      }

      if (hasDescender === tpl.hasDescender) {
        score += 0.065;
      } else if (hasDescender && !tpl.hasDescender) {
        score -= 0.075;
      } else if (!hasDescender && tpl.hasDescender) {
        score -= 0.085;
      }
    }

    // Generous topological loop bonus (NEVER heavily penalize slightly unclosed handwritten loops!)
    if (features.holes >= 1 && LOOP_CHARS.has(tpl.char)) {
      score += 0.05;
    } else if (features.holes >= 1 && !LOOP_CHARS.has(tpl.char)) {
      score -= 0.05;
    }

    // Dot & crossbar priors
    if (cluster.hasUpperDot) {
      if (DOT_CHARS.has(tpl.char)) score += 0.18;
      else if (tpl.char === 'l' || tpl.char === 'I' || tpl.char === 't') score -= 0.06;
    } else if (DOT_CHARS.has(tpl.char)) {
      score -= 0.04;
    }

    if (cluster.hasCrossbar && CROSS_CHARS.has(tpl.char)) {
      score += 0.075;
    }

    // Sanity width adjustment
    if (WIDE_CHARS.has(tpl.char) && features.aspectRatio < 0.65) score -= 0.1;
    if (NARROW_CHARS.has(tpl.char) && features.aspectRatio > 1.05) score -= 0.12;

    // Gentle lowercase bias for vocabulary practice
    if (tpl.isLower) score += 0.022;

    const prev = bestByChar.get(tpl.char);
    if (prev === undefined || score > prev) {
      bestByChar.set(tpl.char, score);
    }
  }

  return Array.from(bestByChar.entries())
    .map(([char, score]) => ({ char, score: Math.max(0, Math.min(1, score)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}

/**
 * Instantly recognize English handwriting strokes laid out on 4-line ruling rows.
 * Zero network calls, zero AI — pure in-browser handwriting math.
 */
export function recognizeHandwriting(
  strokes: HandwritingStroke[],
  rows: RulingRowGeometry[]
): HandwritingRecognitionResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0 || rows.length === 0) {
    return { text: '', chars: [], durationMs: 0, hasStrokes: false };
  }

  const templates = getTemplates();
  if (templates.length === 0) {
    return { text: '', chars: [], durationMs: 0, hasStrokes: true };
  }

  const strokeBoxes = inkStrokes.map(s => computeStrokeBox(s, rows));
  const byRow = new Map<number, StrokeBox[]>();
  for (const sb of strokeBoxes) {
    const arr = byRow.get(sb.rowIndex);
    if (arr) arr.push(sb);
    else byRow.set(sb.rowIndex, [sb]);
  }

  const sortedRowIds = Array.from(byRow.keys()).sort((a, b) => a - b);
  const recognizedChars: RecognizedCharBox[] = [];
  const textParts: string[] = [];

  for (let rIdx = 0; rIdx < sortedRowIds.length; rIdx++) {
    const rowId = sortedRowIds[rIdx];
    const baseRow = rows[rowId] || rows[0];
    const xHeight = Math.max(12, baseRow.base - baseRow.mid);
    const clusters = segmentRowIntoClusters(byRow.get(rowId)!, baseRow);
    const adaptiveRow = estimateAdaptiveRow(baseRow, clusters);

    if (rIdx > 0 && clusters.length > 0 && textParts.length > 0) {
      textParts.push(' ');
    }

    let prevMaxX: number | null = null;
    for (let i = 0; i < clusters.length; i++) {
      const cluster = clusters[i];
      const gap = prevMaxX !== null ? cluster.minX - prevMaxX : 0;
      const isSpaceBefore = prevMaxX !== null && gap > xHeight * 0.68;
      if (isSpaceBefore) {
        textParts.push(' ');
      }

      const candidates = classifyCluster(cluster, adaptiveRow, templates);
      const top = candidates[0] || { char: '?', score: 0 };
      recognizedChars.push({
        char: top.char,
        confidence: top.score,
        candidates,
        minX: cluster.minX,
        minY: cluster.minY,
        maxX: cluster.maxX,
        maxY: cluster.maxY,
        rowIndex: rowId,
        isSpaceBefore,
      });
      textParts.push(top.char);
      prevMaxX = cluster.maxX;
    }
  }

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    text: textParts.join('').trim(),
    chars: recognizedChars,
    durationMs: Math.round((end - start) * 10) / 10,
    hasStrokes: true,
  };
}

/** Common real-world handwritten confusion equivalence groups */
const LOOKALIKE_GROUPS: string[] = [
  'liI',
  'oO0ce',
  'aou',
  'gqy',
  'hn',
  'uv',
  'rn',
  'bd',
  'pq',
  'ft',
  'sz',
  'kx',
];

function areHandwritingLookalikes(a: string, b: string): boolean {
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  if (la === lb) return true;
  for (const g of LOOKALIKE_GROUPS) {
    if (g.includes(la) && g.includes(lb)) return true;
  }
  return false;
}

/** Canonicalizes common multi-stroke ligature splits for tolerant comparison */
function foldLigatures(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s'-]+/g, '')
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/cl/g, 'd')
    .replace(/li/g, 'h');
}

function weightedEditDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const ca = a[i - 1];
      const cb = b[j - 1];
      let subCost = 1;
      if (ca === cb) subCost = 0;
      else if (areHandwritingLookalikes(ca, cb)) subCost = 0.42;

      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + subCost
      );
    }
  }
  return dp[m][n];
}

function normalizeForCompare(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Evaluates handwritten input against the target word/phrase with GENEROUS,
 * real-world human handwriting fairness (100% zero-AI, instant).
 */
export function evaluateHandwritingAgainstTarget(
  result: HandwritingRecognitionResult,
  targetWord: string
): TargetMatchEvaluation {
  const expectedClean = targetWord.trim();
  const expectedNorm = normalizeForCompare(expectedClean);
  const recognizedNorm = normalizeForCompare(result.text);

  const expNoSpace = expectedNorm.replace(/[\s]+/g, '');
  const recNoSpace = recognizedNorm.replace(/[\s]+/g, '');

  const isExactMatch =
    expNoSpace.length > 0 &&
    (recognizedNorm === expectedNorm || recNoSpace === expNoSpace);

  const charMatches: Array<{ expected: string; got: string; status: 'match' | 'close' | 'miss' }> = [];

  let exactCharHits = 0;
  let candidateHits = 0;

  if (result.chars.length === expNoSpace.length && expNoSpace.length > 0) {
    for (let i = 0; i < expNoSpace.length; i++) {
      const expCh = expNoSpace[i];
      const rec = result.chars[i];
      const gotCh = rec.char.toLowerCase();
      if (gotCh === expCh) {
        exactCharHits++;
        candidateHits++;
        charMatches.push({ expected: expCh, got: rec.char, status: 'match' });
      } else {
        // Generous top-8 candidate window!
        const alt = rec.candidates.find(
          (c, idx) =>
            idx > 0 &&
            idx <= 7 &&
            c.char.toLowerCase() === expCh &&
            (c.score >= 0.42 || rec.confidence - c.score <= 0.28)
        );
        if (alt || areHandwritingLookalikes(expCh, gotCh)) {
          candidateHits++;
          charMatches.push({ expected: expCh, got: alt ? alt.char : rec.char, status: 'close' });
        } else {
          charMatches.push({ expected: expCh, got: rec.char, status: 'miss' });
        }
      }
    }
  } else {
    const len = Math.max(expNoSpace.length, result.chars.length);
    for (let i = 0; i < len; i++) {
      const expCh = expNoSpace[i] || '';
      const rec = result.chars[i];
      const gotCh = rec ? rec.char : '';
      if (expCh && gotCh && expCh === gotCh.toLowerCase()) {
        exactCharHits++;
        candidateHits++;
        charMatches.push({ expected: expCh, got: gotCh, status: 'match' });
      } else if (expCh && rec) {
        const alt = rec.candidates.find(
          (c, idx) =>
            idx > 0 &&
            idx <= 6 &&
            c.char.toLowerCase() === expCh &&
            (c.score >= 0.4 || rec.confidence - c.score <= 0.25)
        );
        if (alt || areHandwritingLookalikes(expCh, gotCh)) {
          candidateHits++;
          charMatches.push({ expected: expCh, got: alt ? alt.char : gotCh, status: 'close' });
        } else {
          charMatches.push({ expected: expCh, got: gotCh, status: 'miss' });
        }
      } else if (expCh) {
        charMatches.push({ expected: expCh, got: '', status: 'miss' });
      }
    }
  }

  // Ligature-folded edit distance (forgives 'rn' for 'm', 'vv' for 'w', 'cl' for 'd', etc.)
  const foldedExp = foldLigatures(expNoSpace);
  const foldedRec = foldLigatures(recNoSpace);
  const wDist = weightedEditDistance(foldedExp, foldedRec);
  const foldedMax = Math.max(1, foldedExp.length, foldedRec.length);
  const editSimilarity = Math.max(0, 1 - wDist / foldedMax);

  const rawMax = Math.max(1, expNoSpace.length, result.chars.length);
  const candidateSimilarity = Math.max(0, Math.min(1, candidateHits / rawMax));
  const similarity = Math.max(editSimilarity, candidateSimilarity);

  // Check generous candidate-level match (exact length or off-by-1 with strong candidate support)
  const isCandidateMatch =
    !isExactMatch &&
    expNoSpace.length > 0 &&
    ((result.chars.length === expNoSpace.length && candidateHits >= Math.ceil(expNoSpace.length * 0.72)) ||
      (Math.abs(result.chars.length - expNoSpace.length) <= 1 && foldedExp === foldedRec));

  // Generous overall pass: forgives natural messy handwriting when structure clearly matches!
  const requiredSim =
    expNoSpace.length <= 2 ? 0.85 : expNoSpace.length <= 4 ? 0.65 : expNoSpace.length <= 7 ? 0.58 : 0.54;
  const hasEnoughInput = result.chars.length >= Math.max(1, Math.floor(expNoSpace.length * 0.6));
  const isGenerousMatch =
    !isExactMatch &&
    !isCandidateMatch &&
    expNoSpace.length > 0 &&
    hasEnoughInput &&
    (similarity >= requiredSim ||
      (exactCharHits >= Math.ceil(expNoSpace.length * 0.5) &&
        candidateHits >= Math.ceil(expNoSpace.length * 0.75)));

  return {
    expected: expectedClean,
    recognized: result.text,
    isExactMatch,
    isCandidateMatch,
    isGenerousMatch,
    similarity,
    charMatches,
  };
}
