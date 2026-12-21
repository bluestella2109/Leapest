/**
 * Instant, 100% offline, ZERO-AI English handwriting recognizer.
 * Uses English 4-line ruling geometry (ascender / midline / baseline / descender),
 * topological hole counting, aspect ratios, dot/crossbar grouping, and
 * aspect-preserving blurred raster template matching across multiple clean fonts.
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
  /** Best case-insensitive target alignment when a target hint is given */
  hasStrokes: boolean;
}

export interface TargetMatchEvaluation {
  expected: string;
  recognized: string;
  isExactMatch: boolean;
  isCandidateMatch: boolean;
  similarity: number; // 0..1
  charMatches: Array<{ expected: string; got: string; status: 'match' | 'close' | 'miss' }>;
}

const GRID = 20;
const GRID_LEN = GRID * GRID;

const ASCENDER_CHARS = new Set('bdfhkltABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
const DESCENDER_CHARS = new Set('gjpqy'.split(''));
const DOT_CHARS = new Set(['i', 'j']);
const CROSS_CHARS = new Set(['t', 'f', 'A', 'E', 'F', 'H', 'I', 'T', 'x', 'X']);
const WIDE_CHARS = new Set(['m', 'w', 'M', 'W']);
const NARROW_CHARS = new Set(['i', 'l', 'j', 'r', 't', 'f', 'I', "'"]);

/** Expected enclosed loop count for typical print letters */
const EXPECTED_HOLES: Record<string, number[]> = {
  a: [1, 0],
  b: [1],
  d: [1],
  e: [1, 0],
  g: [1, 2, 0],
  o: [1],
  p: [1],
  q: [1],
  A: [1],
  B: [2, 1],
  D: [1],
  O: [1],
  P: [1],
  Q: [1],
  R: [1],
  c: [0],
  f: [0],
  h: [0],
  i: [0],
  j: [0],
  k: [0],
  l: [0],
  m: [0],
  n: [0],
  r: [0],
  s: [0],
  t: [0],
  u: [0],
  v: [0],
  w: [0],
  x: [0],
  y: [0],
  z: [0],
  C: [0],
  E: [0],
  F: [0],
  G: [0],
  H: [0],
  I: [0],
  J: [0],
  K: [0],
  L: [0],
  M: [0],
  N: [0],
  S: [0],
  T: [0],
  U: [0],
  V: [0],
  W: [0],
  X: [0],
  Y: [0],
  Z: [0],
  '-': [0],
  "'": [0],
};

interface CharTemplate {
  char: string;
  aspectVec: Float32Array;
  aspectNorm: number;
  stretchVec: Float32Array;
  stretchNorm: number;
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
];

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

function vectorNorm(vec: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < vec.length; i++) sum += vec[i] * vec[i];
  return Math.sqrt(sum) || 1;
}

function cosineSim(a: Float32Array, aNorm: number, b: Float32Array, bNorm: number): number {
  let dot = 0;
  for (let i = 0; i < GRID_LEN; i++) dot += a[i] * b[i];
  return dot / (aNorm * bNorm);
}

/** Fast flood-fill hole detector on a 20×20 binary mask */
function countEnclosedHoles(raw: Float32Array): number {
  const threshold = 0.22;
  const visited = new Uint8Array(GRID_LEN);
  const queue = new Int32Array(GRID_LEN);

  // Mark exterior background connected to borders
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

  // Count interior white components of meaningful size (>= 4 cells)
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

      const sx = Math.min(
        GRID - 1,
        Math.max(0, Math.floor(pad + ((x - minX) / bw) * drawSize))
      );
      const sy = Math.min(
        GRID - 1,
        Math.max(0, Math.floor(pad + ((y - minY) / bh) * drawSize))
      );
      if (alpha > rawStretch[sy * GRID + sx]) rawStretch[sy * GRID + sx] = alpha;
    }
  }

  return { rawAspect, rawStretch, aspectRatio };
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
  for (const ch of CHARSET) {
    for (const font of TEMPLATE_FONTS) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = font;
      ctx.fillText(ch, canvas.width / 2, canvas.height / 2);

      const ras = rasterizeCanvasBounds(ctx, canvas.width, canvas.height);
      if (!ras) continue;

      const aspectVec = blurGrid(ras.rawAspect);
      const stretchVec = blurGrid(ras.rawStretch);
      list.push({
        char: ch,
        aspectVec,
        aspectNorm: vectorNorm(aspectVec),
        stretchVec,
        stretchNorm: vectorNorm(stretchVec),
        aspectRatio: ras.aspectRatio,
        holes: countEnclosedHoles(ras.rawStretch),
        hasAscender: ASCENDER_CHARS.has(ch),
        hasDescender: DESCENDER_CHARS.has(ch),
        isLower: ch >= 'a' && ch <= 'z',
      });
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
  const isDot = width < xHeight * 0.42 && height < xHeight * 0.42;
  const isHBar = width > height * 2.2 && width >= xHeight * 0.25 && height < xHeight * 0.52;

  return { stroke, minX, minY, maxX, maxY, width, height, cx, cy, rowIndex: bestRow, isDot, isHBar };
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
      return b.maxY <= otherTop + Math.max(4, (maxY - minY) * 0.28);
    });
  const hasCrossbar = boxes.length >= 2 && boxes.some(b => b.isHBar);
  return { boxes, minX, minY, maxX, maxY, rowIndex, hasUpperDot, hasCrossbar };
}

function segmentRowIntoClusters(rowBoxes: StrokeBox[], row: RulingRowGeometry): CharCluster[] {
  if (rowBoxes.length === 0) return [];
  const xHeight = Math.max(12, row.base - row.mid);

  // Separate tiny dots first so they attach accurately to i / j stems
  const dots: StrokeBox[] = [];
  const main: StrokeBox[] = [];
  for (const b of rowBoxes) {
    if (b.isDot && b.cy < row.base - xHeight * 0.55) {
      dots.push(b);
    } else {
      main.push(b);
    }
  }

  // Sort main strokes left-to-right
  main.sort((a, b) => a.minX - b.minX);

  const clusters: StrokeBox[][] = [];
  for (const box of main) {
    let targetCluster: StrokeBox[] | null = null;
    let bestOverlap = -Infinity;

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
      const touches = verticalOverlap > -xHeight * 0.18;

      const isCrossMerge =
        (box.isHBar || group.some(gb => gb.isHBar)) &&
        touches &&
        (overlapX > -xHeight * 0.12 || Math.abs(box.cx - (gMinX + gMaxX) / 2) < xHeight * 0.45);

      const isOverlapMerge =
        touches &&
        ((minW > 0 && overlapX > minW * 0.25) || overlapX > xHeight * 0.12);

      // Avoid merging two clearly separate wide letters that barely touch at baseline
      const combinedW = Math.max(gMaxX, box.maxX) - Math.min(gMinX, box.minX);
      const notTooWide = combinedW < xHeight * 1.95 || box.isHBar || group.some(gb => gb.isHBar);

      // Tiny adjacent stroke (like tail of k/R or slight pen lift on same letter)
      const isClosePart =
        touches &&
        xGap <= xHeight * 0.06 &&
        notTooWide &&
        combinedW < xHeight * 1.25;

      if ((isCrossMerge || isOverlapMerge || isClosePart) && notTooWide) {
        const score = overlapX - xGap;
        if (score > bestOverlap) {
          bestOverlap = score;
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

  // Re-attach dots to closest stem below them (for i / j)
  for (const dot of dots) {
    let bestGroup: StrokeBox[] | null = null;
    let bestDist = Infinity;
    for (const group of clusters) {
      const gMinX = Math.min(...group.map(g => g.minX));
      const gMaxX = Math.max(...group.map(g => g.maxX));
      const gMinY = Math.min(...group.map(g => g.minY));
      const gCx = (gMinX + gMaxX) / 2;
      const dx = Math.abs(dot.cx - gCx);
      const isNarrowStem = gMaxX - gMinX < xHeight * 0.72;
      if (isNarrowStem && dot.cy <= gMinY + xHeight * 0.42 && dx < xHeight * 0.55) {
        if (dx < bestDist) {
          bestDist = dx;
          bestGroup = group;
        }
      }
    }
    if (bestGroup) {
      bestGroup.push(dot);
    } else {
      // Treat standalone dot (e.g. apostrophe) as its own cluster
      clusters.push([dot]);
    }
  }

  // Convert & sort left-to-right
  return clusters
    .map(group => makeCluster(group, row.index))
    .sort((a, b) => a.minX - b.minX);
}

function rasterizeCluster(
  cluster: CharCluster
): { aspectVec: Float32Array; aspectNorm: number; stretchVec: Float32Array; stretchNorm: number; aspectRatio: number; holes: number } {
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
        const val = dx === 0 && dy === 0 ? 1.0 : dx === 0 || dy === 0 ? 0.55 : 0.25;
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
      const steps = Math.max(1, Math.min(40, Math.ceil((segLen / maxDim) * GRID * 2.5)));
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

  return {
    aspectVec,
    aspectNorm: vectorNorm(aspectVec),
    stretchVec,
    stretchNorm: vectorNorm(stretchVec),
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
  if (cluster.boxes.length === 1 && cluster.boxes[0].isHBar && cw > ch * 2.1 && ch < xHeight * 0.45) {
    return [
      { char: '-', score: 0.96 },
      { char: "'", score: 0.25 },
    ];
  }
  if (cluster.maxY < row.mid + xHeight * 0.35 && ch < xHeight * 0.65 && cw < xHeight * 0.55) {
    return [
      { char: "'", score: 0.92 },
      { char: '-', score: 0.25 },
    ];
  }

  // Extract 4-line ruling vertical zone features
  const hasAscender = cluster.minY < row.mid - xHeight * 0.28;
  const hasDescender = cluster.maxY > row.base + xHeight * 0.28;

  const features = rasterizeCluster(cluster);
  const bestByChar = new Map<string, number>();

  for (const tpl of templates) {
    const simAspect = cosineSim(features.aspectVec, features.aspectNorm, tpl.aspectVec, tpl.aspectNorm);
    const simStretch = cosineSim(
      features.stretchVec,
      features.stretchNorm,
      tpl.stretchVec,
      tpl.stretchNorm
    );

    let score = simAspect * 0.64 + simStretch * 0.36;

    // Aspect ratio agreement (very helpful for l/i vs m/w)
    const arDiff = Math.abs(Math.log((features.aspectRatio + 0.08) / (tpl.aspectRatio + 0.08)));
    score -= Math.min(0.28, arDiff * 0.16);

    // 4-line vertical zone scoring
    if (tpl.char !== '-' && tpl.char !== "'") {
      if (hasAscender === tpl.hasAscender) {
        score += 0.075;
      } else if (hasAscender && !tpl.hasAscender) {
        // User clearly went above midline: penalize pure x-height letters
        score -= 0.1;
      } else if (!hasAscender && tpl.hasAscender) {
        // User stayed inside x-height: strongly prefer lowercase x-height letters
        score -= 0.12;
      }

      if (hasDescender === tpl.hasDescender) {
        score += 0.085;
      } else if (hasDescender && !tpl.hasDescender) {
        score -= 0.12;
      } else if (!hasDescender && tpl.hasDescender) {
        score -= 0.13;
      }
    }

    // Topological hole bonus/penalty
    const allowedHoles = EXPECTED_HOLES[tpl.char] ?? [0];
    if (allowedHoles.includes(features.holes)) {
      score += 0.045;
    } else if (features.holes >= 1 && allowedHoles[0] === 0) {
      score -= 0.08;
    } else if (features.holes === 0 && !allowedHoles.includes(0)) {
      score -= 0.06;
    }

    // Dot & crossbar priors
    if (cluster.hasUpperDot) {
      if (DOT_CHARS.has(tpl.char)) score += 0.19;
      else if (tpl.char === 'l' || tpl.char === 'I' || tpl.char === 't') score -= 0.08;
    } else if (DOT_CHARS.has(tpl.char)) {
      score -= 0.07;
    }

    if (cluster.hasCrossbar) {
      if (CROSS_CHARS.has(tpl.char)) score += 0.07;
    }

    // Width sanity
    if (WIDE_CHARS.has(tpl.char) && features.aspectRatio < 0.72) score -= 0.12;
    if (NARROW_CHARS.has(tpl.char) && features.aspectRatio > 0.95) score -= 0.14;

    // Slight gentle preference for lowercase in English vocabulary study when tied
    if (tpl.isLower) score += 0.018;

    const prev = bestByChar.get(tpl.char);
    if (prev === undefined || score > prev) {
      bestByChar.set(tpl.char, score);
    }
  }

  return Array.from(bestByChar.entries())
    .map(([char, score]) => ({ char, score: Math.max(0, Math.min(1, score)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}

/**
 * Instantly recognize English handwriting strokes laid out on 4-line ruling rows.
 * Zero network calls, zero AI — pure in-browser geometry & template correlation.
 */
export function recognizeHandwriting(
  strokes: HandwritingStroke[],
  rows: RulingRowGeometry[]
): HandwritingRecognitionResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  // Exclude translucent marker highlights from OCR strokes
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
    const row = rows[rowId] || rows[0];
    const xHeight = Math.max(12, row.base - row.mid);
    const clusters = segmentRowIntoClusters(byRow.get(rowId)!, row);

    if (rIdx > 0 && clusters.length > 0 && textParts.length > 0) {
      textParts.push(' ');
    }

    let prevMaxX: number | null = null;
    for (let i = 0; i < clusters.length; i++) {
      const cluster = clusters[i];
      const gap = prevMaxX !== null ? cluster.minX - prevMaxX : 0;
      const isSpaceBefore = prevMaxX !== null && gap > xHeight * 0.62;
      if (isSpaceBefore) {
        textParts.push(' ');
      }

      const candidates = classifyCluster(cluster, row, templates);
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

function normalizeForCompare(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Evaluate recognized handwriting against the target English word/phrase.
 * Checks both exact match and top-candidate closeness so genuine handwriting is
 * judged fairly and transparently without AI.
 */
export function evaluateHandwritingAgainstTarget(
  result: HandwritingRecognitionResult,
  targetWord: string
): TargetMatchEvaluation {
  const expectedClean = targetWord.trim();
  const expectedNorm = normalizeForCompare(expectedClean);
  const recognizedNorm = normalizeForCompare(result.text);

  const isExactMatch = expectedNorm.length > 0 && recognizedNorm === expectedNorm;

  // Compact letter sequence without spaces for candidate-level check
  const expNoSpace = expectedNorm.replace(/\s+/g, '');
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
        const alt = rec.candidates.find(
          (c, idx) => idx > 0 && idx <= 3 && c.char.toLowerCase() === expCh && rec.confidence - c.score <= 0.16
        );
        if (alt) {
          candidateHits++;
          charMatches.push({ expected: expCh, got: alt.char, status: 'close' });
        } else {
          charMatches.push({ expected: expCh, got: rec.char, status: 'miss' });
        }
      }
    }
  } else {
    // Fallback alignment by index for visual diff feedback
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
          (c, idx) => idx > 0 && idx <= 2 && c.char.toLowerCase() === expCh && rec.confidence - c.score <= 0.13
        );
        if (alt) {
          candidateHits++;
          charMatches.push({ expected: expCh, got: alt.char, status: 'close' });
        } else {
          charMatches.push({ expected: expCh, got: gotCh, status: 'miss' });
        }
      } else if (expCh) {
        charMatches.push({ expected: expCh, got: '', status: 'miss' });
      }
    }
  }

  const maxLen = Math.max(1, expNoSpace.length, result.chars.length);
  const similarity = Math.max(0, Math.min(1, candidateHits / maxLen));
  const isCandidateMatch =
    !isExactMatch &&
    expNoSpace.length > 0 &&
    result.chars.length === expNoSpace.length &&
    candidateHits === expNoSpace.length &&
    exactCharHits >= Math.max(1, Math.floor(expNoSpace.length * 0.55));

  return {
    expected: expectedClean,
    recognized: result.text,
    isExactMatch,
    isCandidateMatch,
    similarity,
    charMatches,
  };
}
