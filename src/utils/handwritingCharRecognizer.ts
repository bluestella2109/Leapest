import type {
  HandwritingStroke,
  RulingRowGeometry,
} from './handwritingStorage';
import {
  CharacterTopology,
  extractCharacterTopology,
  isDotStroke,
  resamplePolyline,
} from './handwritingTopology';

export interface CharPrediction {
  /** Lowercase normalized letter a-z */
  letter: string;
  /** Best matched case variant (e.g. 'a' or 'A') */
  rawChar: string;
  /** Raw ensemble similarity score */
  score: number;
  /** Calibrated probability 0..1 across all 26 letters */
  prob: number;
}

export interface SingleCharRecognitionResult {
  topLetter: string;
  topChar: string;
  confidence: number;
  /** Sorted descending predictions (all 26 letters or top-K) */
  predictions: CharPrediction[];
  topology: CharacterTopology;
  /** True if the strokes look like an incomplete first stroke of a multi-stroke letter (e.g. bare stem of t/i/f or single diagonal of x) */
  mightAwaitSecondStroke: boolean;
  elapsedMs: number;
}

const GRID = 24;
const GRID_LEN = GRID * GRID;
const ORIENT_CELLS = 4; // 4x4 spatial cells
const ORIENT_BINS = 8; // 8 unsigned orientations in [0, PI)
const ORIENT_LEN = ORIENT_CELLS * ORIENT_CELLS * ORIENT_BINS;
const PROJ_BINS = 8;

interface GlyphFeatureVec {
  tightBmp: Float32Array;
  rulingBmp: Float32Array;
  orientVec: Float32Array;
  hProj: Float32Array;
  vProj: Float32Array;
  aspectRatio: number; // height / max(1, width)
}

interface GlyphTemplate extends GlyphFeatureVec {
  rawChar: string;
  letter: string;
  isUpper: boolean;
  source: 'font' | 'vector';
}

function normalizeL2(vec: Float32Array): Float32Array {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq);
  if (norm > 1e-6) {
    const inv = 1 / norm;
    for (let i = 0; i < vec.length; i++) vec[i] *= inv;
  }
  return vec;
}

function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** 1-pass separable [1, 2, 1] blur so slightly shifted strokes match templates smoothly */
function blurGrid(src: Float32Array): Float32Array {
  const tmp = new Float32Array(GRID_LEN);
  const dst = new Float32Array(GRID_LEN);

  // Horizontal
  for (let y = 0; y < GRID; y++) {
    const rowOff = y * GRID;
    for (let x = 0; x < GRID; x++) {
      const l = x > 0 ? src[rowOff + x - 1] : 0;
      const c = src[rowOff + x];
      const r = x < GRID - 1 ? src[rowOff + x + 1] : 0;
      tmp[rowOff + x] = (l + c * 2 + r) * 0.25;
    }
  }
  // Vertical
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const u = y > 0 ? tmp[(y - 1) * GRID + x] : 0;
      const c = tmp[y * GRID + x];
      const d = y < GRID - 1 ? tmp[(y + 1) * GRID + x] : 0;
      dst[y * GRID + x] = (u + c * 2 + d) * 0.25;
    }
  }
  return dst;
}

function drawDotOnGrid(grid: Float32Array, cx: number, cy: number, radius: number): void {
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(GRID - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(GRID - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d2 <= r2) {
        const val = 1 - Math.sqrt(d2) / (radius + 0.35);
        const idx = y * GRID + x;
        if (val > grid[idx]) grid[idx] = val;
      }
    }
  }
}

function drawSegmentOnGrid(
  grid: Float32Array,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number
): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(len * 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    drawDotOnGrid(grid, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radius);
  }
}

function computeProjections(bmp: Float32Array): { hProj: Float32Array; vProj: Float32Array } {
  const hProj = new Float32Array(PROJ_BINS);
  const vProj = new Float32Array(PROJ_BINS);
  const binSize = GRID / PROJ_BINS;
  for (let y = 0; y < GRID; y++) {
    const yb = Math.min(PROJ_BINS - 1, Math.floor(y / binSize));
    for (let x = 0; x < GRID; x++) {
      const val = bmp[y * GRID + x];
      if (val <= 0) continue;
      const xb = Math.min(PROJ_BINS - 1, Math.floor(x / binSize));
      hProj[xb] += val;
      vProj[yb] += val;
    }
  }
  return { hProj: normalizeL2(hProj), vProj: normalizeL2(vProj) };
}

/**
 * Compute 4x4x8 unsigned orientation field (HOG-like) from polylines already normalized to [0..GRID].
 */
function computeOrientationFieldFromPolylines(
  polylines: Array<Array<{ x: number; y: number }>>
): Float32Array {
  const vec = new Float32Array(ORIENT_LEN);
  const cellSize = GRID / ORIENT_CELLS;

  for (const pts of polylines) {
    if (pts.length === 1) continue;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.15) continue;

      // Unsigned angle in [0, PI) so stroke drawing direction never breaks matching
      let angle = Math.atan2(dy, dx);
      if (angle < 0) angle += Math.PI;
      if (angle >= Math.PI) angle -= Math.PI;

      const binFloat = (angle / Math.PI) * ORIENT_BINS;
      const b0 = Math.floor(binFloat) % ORIENT_BINS;
      const b1 = (b0 + 1) % ORIENT_BINS;
      const w1 = binFloat - Math.floor(binFloat);
      const w0 = 1 - w1;

      const mx = Math.max(0, Math.min(GRID - 0.01, (p0.x + p1.x) * 0.5));
      const my = Math.max(0, Math.min(GRID - 0.01, (p0.y + p1.y) * 0.5));

      const cxFloat = mx / cellSize - 0.5;
      const cyFloat = my / cellSize - 0.5;
      const c0x = Math.floor(cxFloat);
      const c0y = Math.floor(cyFloat);
      const fx = cxFloat - c0x;
      const fy = cyFloat - c0y;

      for (let oy = 0; oy <= 1; oy++) {
        const cy = c0y + oy;
        if (cy < 0 || cy >= ORIENT_CELLS) continue;
        const wy = oy === 0 ? 1 - fy : fy;
        for (let ox = 0; ox <= 1; ox++) {
          const cx = c0x + ox;
          if (cx < 0 || cx >= ORIENT_CELLS) continue;
          const wx = ox === 0 ? 1 - fx : fx;
          const spatialW = wx * wy * len;
          const baseIdx = (cy * ORIENT_CELLS + cx) * ORIENT_BINS;
          vec[baseIdx + b0] += spatialW * w0;
          vec[baseIdx + b1] += spatialW * w1;
        }
      }
    }
  }

  return normalizeL2(vec);
}

/**
 * Compute 4x4x8 orientation field directly from a rasterized canvas grayscale grid (Sobel gradients).
 */
function computeOrientationFieldFromBitmap(bmp: Float32Array): Float32Array {
  const vec = new Float32Array(ORIENT_LEN);
  const cellSize = GRID / ORIENT_CELLS;

  for (let y = 1; y < GRID - 1; y++) {
    for (let x = 1; x < GRID - 1; x++) {
      const gx =
        -bmp[(y - 1) * GRID + (x - 1)] + bmp[(y - 1) * GRID + (x + 1)] +
        -2 * bmp[y * GRID + (x - 1)] + 2 * bmp[y * GRID + (x + 1)] +
        -bmp[(y + 1) * GRID + (x - 1)] + bmp[(y + 1) * GRID + (x + 1)];
      const gy =
        -bmp[(y - 1) * GRID + (x - 1)] - 2 * bmp[(y - 1) * GRID + x] - bmp[(y - 1) * GRID + (x + 1)] +
        bmp[(y + 1) * GRID + (x - 1)] + 2 * bmp[(y + 1) * GRID + x] + bmp[(y + 1) * GRID + (x + 1)];
      const mag = Math.hypot(gx, gy);
      if (mag < 0.08) continue;

      // Tangent angle perpendicular to gradient = stroke orientation
      let angle = Math.atan2(gx, -gy);
      if (angle < 0) angle += Math.PI;
      if (angle >= Math.PI) angle -= Math.PI;

      const binFloat = (angle / Math.PI) * ORIENT_BINS;
      const b0 = Math.floor(binFloat) % ORIENT_BINS;
      const b1 = (b0 + 1) % ORIENT_BINS;
      const w1 = binFloat - Math.floor(binFloat);
      const w0 = 1 - w1;

      const cxFloat = x / cellSize - 0.5;
      const cyFloat = y / cellSize - 0.5;
      const c0x = Math.floor(cxFloat);
      const c0y = Math.floor(cyFloat);
      const fx = cxFloat - c0x;
      const fy = cyFloat - c0y;

      for (let oy = 0; oy <= 1; oy++) {
        const cy = c0y + oy;
        if (cy < 0 || cy >= ORIENT_CELLS) continue;
        const wy = oy === 0 ? 1 - fy : fy;
        for (let ox = 0; ox <= 1; ox++) {
          const cx = c0x + ox;
          if (cx < 0 || cx >= ORIENT_CELLS) continue;
          const wx = ox === 0 ? 1 - fx : fx;
          const w = wx * wy * mag;
          const baseIdx = (cy * ORIENT_CELLS + cx) * ORIENT_BINS;
          vec[baseIdx + b0] += w * w0;
          vec[baseIdx + b1] += w * w1;
        }
      }
    }
  }

  return normalizeL2(vec);
}

/**
 * Extract features from polylines defined in normalized 4-line coordinates:
 * y=0 is row.top, y=0.35 is row.mid, y=0.75 is row.base, y=1.0 is row.bottom.
 * x is centered around 0.5 (typical letter width ~0.35..0.75).
 */
function buildFeaturesFromNormalizedStrokes(
  rawPolylines: Array<Array<{ x: number; y: number }>>,
  rowTop: number,
  rowBottom: number
): GlyphFeatureVec {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pl of rawPolylines) {
    for (const p of pl) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }
  if (!Number.isFinite(minX)) {
    return {
      tightBmp: new Float32Array(GRID_LEN),
      rulingBmp: new Float32Array(GRID_LEN),
      orientVec: new Float32Array(ORIENT_LEN),
      hProj: new Float32Array(PROJ_BINS),
      vProj: new Float32Array(PROJ_BINS),
      aspectRatio: 1,
    };
  }

  const w = Math.max(1e-3, maxX - minX);
  const h = Math.max(1e-3, maxY - minY);
  const aspectRatio = h / w;

  // 1) Tight aspect-preserving normalized bitmap + orientation field
  const tightPad = 3.0;
  const tightSpan = GRID - tightPad * 2;
  const tightScale = tightSpan / Math.max(w, h);
  const txOff = (GRID - w * tightScale) * 0.5;
  const tyOff = (GRID - h * tightScale) * 0.5;

  const tightRaw = new Float32Array(GRID_LEN);
  const tightPolylines: Array<Array<{ x: number; y: number }>> = [];
  const strokeRadius = 1.15;

  for (const pl of rawPolylines) {
    const mapped = pl.map(p => ({
      x: txOff + (p.x - minX) * tightScale,
      y: tyOff + (p.y - minY) * tightScale,
    }));
    tightPolylines.push(mapped);
    if (mapped.length === 1) {
      drawDotOnGrid(tightRaw, mapped[0].x, mapped[0].y, strokeRadius * 1.15);
    } else {
      for (let i = 1; i < mapped.length; i++) {
        drawSegmentOnGrid(
          tightRaw,
          mapped[i - 1].x,
          mapped[i - 1].y,
          mapped[i].x,
          mapped[i].y,
          strokeRadius
        );
      }
    }
  }

  const tightBmp = normalizeL2(blurGrid(tightRaw));
  const orientVec = computeOrientationFieldFromPolylines(tightPolylines);
  const { hProj, vProj } = computeProjections(tightBmp);

  // 2) 4-line ruling-anchored bitmap (y anchored directly to row.top..row.bottom)
  const rulingPadY = 2.0;
  const rulingSpanY = GRID - rulingPadY * 2;
  const rowSpan = Math.max(1e-3, rowBottom - rowTop);
  const rulingScale = rulingSpanY / rowSpan;
  const rwScaled = w * rulingScale;
  const horizScale = rwScaled > GRID - 4 ? (GRID - 4) / Math.max(1e-3, rwScaled) : 1;
  const rxOff = (GRID - rwScaled * horizScale) * 0.5;

  const rulingRaw = new Float32Array(GRID_LEN);
  for (const pl of rawPolylines) {
    const mapped = pl.map(p => ({
      x: rxOff + (p.x - minX) * rulingScale * horizScale,
      y: rulingPadY + (p.y - rowTop) * rulingScale,
    }));
    if (mapped.length === 1) {
      drawDotOnGrid(rulingRaw, mapped[0].x, mapped[0].y, 1.05);
    } else {
      for (let i = 1; i < mapped.length; i++) {
        drawSegmentOnGrid(
          rulingRaw,
          mapped[i - 1].x,
          mapped[i - 1].y,
          mapped[i].x,
          mapped[i].y,
          1.0
        );
      }
    }
  }
  const rulingBmp = normalizeL2(blurGrid(rulingRaw));

  return {
    tightBmp,
    rulingBmp,
    orientVec,
    hProj,
    vProj,
    aspectRatio,
  };
}

/** Smooth polyline helper for vector glyph skeletons (arc of ellipse) */
function arcPts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startDeg: number,
  endDeg: number,
  steps = 14
): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const deg = startDeg + ((endDeg - startDeg) * i) / steps;
    const rad = (deg * Math.PI) / 180;
    out.push({ x: cx + Math.cos(rad) * rx, y: cy + Math.sin(rad) * ry });
  }
  return out;
}

/**
 * Handcrafted canonical handwritten block-letter skeletons in 4-line coordinates:
 *   top = 0.0, mid = 0.35, base = 0.75, bottom = 1.0
 * Covers common real handwriting shapes that printed sans fonts differ from!
 */
const HANDWRITTEN_VECTOR_TEMPLATES: Array<{
  rawChar: string;
  strokes: Array<Array<{ x: number; y: number }>>;
}> = [
  // Single-storey handwritten 'a' (circle + vertical right stem)
  {
    rawChar: 'a',
    strokes: [
      arcPts(0.45, 0.55, 0.19, 0.2, 320, -40, 18),
      [{ x: 0.64, y: 0.36 }, { x: 0.64, y: 0.75 }],
    ],
  },
  // Single-storey 'a' with slight right tail
  {
    rawChar: 'a',
    strokes: [
      [...arcPts(0.45, 0.55, 0.18, 0.2, 320, -30, 16), { x: 0.63, y: 0.36 }, { x: 0.63, y: 0.72 }, { x: 0.69, y: 0.75 }],
    ],
  },
  // Handwritten 'b'
  {
    rawChar: 'b',
    strokes: [
      [{ x: 0.32, y: 0.02 }, { x: 0.32, y: 0.75 }],
      arcPts(0.49, 0.55, 0.18, 0.2, 200, -160, 16),
    ],
  },
  // Handwritten 'c'
  {
    rawChar: 'c',
    strokes: [arcPts(0.52, 0.55, 0.18, 0.2, 315, 45, 16)],
  },
  // Handwritten 'd'
  {
    rawChar: 'd',
    strokes: [
      arcPts(0.44, 0.55, 0.18, 0.2, 330, -30, 16),
      [{ x: 0.62, y: 0.02 }, { x: 0.62, y: 0.75 }],
    ],
  },
  // Handwritten 'e'
  {
    rawChar: 'e',
    strokes: [
      [{ x: 0.31, y: 0.55 }, { x: 0.68, y: 0.55 }, ...arcPts(0.5, 0.55, 0.18, 0.2, 0, -310, 18)],
    ],
  },
  // Handwritten 'f'
  {
    rawChar: 'f',
    strokes: [
      [...arcPts(0.56, 0.16, 0.12, 0.14, 330, 180, 10), { x: 0.44, y: 0.75 }],
      [{ x: 0.31, y: 0.36 }, { x: 0.62, y: 0.36 }],
    ],
  },
  // Handwritten single-storey 'g' (oval + curved descender hook)
  {
    rawChar: 'g',
    strokes: [
      arcPts(0.46, 0.55, 0.18, 0.2, 320, -40, 16),
      [{ x: 0.64, y: 0.36 }, { x: 0.64, y: 0.84 }, ...arcPts(0.48, 0.84, 0.16, 0.14, 0, 165, 10)],
    ],
  },
  // Handwritten 'h'
  {
    rawChar: 'h',
    strokes: [
      [{ x: 0.32, y: 0.02 }, { x: 0.32, y: 0.75 }],
      [{ x: 0.32, y: 0.5 }, ...arcPts(0.48, 0.48, 0.16, 0.13, 180, 360, 10), { x: 0.64, y: 0.75 }],
    ],
  },
  // Handwritten 'i' (stem + dot)
  {
    rawChar: 'i',
    strokes: [
      [{ x: 0.5, y: 0.37 }, { x: 0.5, y: 0.75 }],
      [{ x: 0.5, y: 0.18 }],
    ],
  },
  // Handwritten 'j' (descending hook + dot)
  {
    rawChar: 'j',
    strokes: [
      [{ x: 0.54, y: 0.37 }, { x: 0.54, y: 0.84 }, ...arcPts(0.41, 0.84, 0.13, 0.14, 0, 165, 9)],
      [{ x: 0.54, y: 0.18 }],
    ],
  },
  // Handwritten 'k'
  {
    rawChar: 'k',
    strokes: [
      [{ x: 0.34, y: 0.02 }, { x: 0.34, y: 0.75 }],
      [{ x: 0.64, y: 0.36 }, { x: 0.35, y: 0.56 }, { x: 0.66, y: 0.75 }],
    ],
  },
  // Handwritten 'l' (straight vertical stem)
  {
    rawChar: 'l',
    strokes: [[{ x: 0.5, y: 0.02 }, { x: 0.5, y: 0.75 }]],
  },
  // Handwritten 'l' (with slight bottom curve)
  {
    rawChar: 'l',
    strokes: [[{ x: 0.48, y: 0.02 }, { x: 0.48, y: 0.7 }, { x: 0.54, y: 0.75 }, { x: 0.6, y: 0.73 }]],
  },
  // Handwritten 'm'
  {
    rawChar: 'm',
    strokes: [
      [
        { x: 0.16, y: 0.36 },
        { x: 0.16, y: 0.75 },
        { x: 0.16, y: 0.48 },
        ...arcPts(0.32, 0.48, 0.16, 0.12, 180, 360, 8),
        { x: 0.48, y: 0.75 },
        { x: 0.48, y: 0.48 },
        ...arcPts(0.64, 0.48, 0.16, 0.12, 180, 360, 8),
        { x: 0.8, y: 0.75 },
      ],
    ],
  },
  // Handwritten 'n'
  {
    rawChar: 'n',
    strokes: [
      [
        { x: 0.31, y: 0.36 },
        { x: 0.31, y: 0.75 },
        { x: 0.31, y: 0.49 },
        ...arcPts(0.49, 0.49, 0.18, 0.14, 180, 360, 10),
        { x: 0.67, y: 0.75 },
      ],
    ],
  },
  // Handwritten 'o'
  {
    rawChar: 'o',
    strokes: [arcPts(0.5, 0.55, 0.19, 0.2, -90, 270, 20)],
  },
  // Handwritten 'p'
  {
    rawChar: 'p',
    strokes: [
      [{ x: 0.32, y: 0.36 }, { x: 0.32, y: 0.99 }],
      arcPts(0.49, 0.55, 0.18, 0.2, 200, -160, 16),
    ],
  },
  // Handwritten 'q'
  {
    rawChar: 'q',
    strokes: [
      arcPts(0.46, 0.55, 0.18, 0.2, 320, -40, 16),
      [{ x: 0.64, y: 0.36 }, { x: 0.64, y: 0.99 }],
    ],
  },
  // Handwritten 'q' with right tick
  {
    rawChar: 'q',
    strokes: [
      arcPts(0.44, 0.55, 0.18, 0.2, 320, -40, 16),
      [{ x: 0.62, y: 0.36 }, { x: 0.62, y: 0.99 }, { x: 0.73, y: 0.87 }],
    ],
  },
  // Handwritten 'r'
  {
    rawChar: 'r',
    strokes: [
      [{ x: 0.36, y: 0.36 }, { x: 0.36, y: 0.75 }],
      [{ x: 0.36, y: 0.51 }, ...arcPts(0.51, 0.49, 0.15, 0.13, 180, 325, 10)],
    ],
  },
  // Handwritten 's'
  {
    rawChar: 's',
    strokes: [
      [
        ...arcPts(0.5, 0.45, 0.15, 0.1, 330, 110, 10),
        ...arcPts(0.5, 0.65, 0.15, 0.1, 290, 160, 10),
      ],
    ],
  },
  // Handwritten 't' (straight stem + crossbar)
  {
    rawChar: 't',
    strokes: [
      [{ x: 0.48, y: 0.08 }, { x: 0.48, y: 0.75 }],
      [{ x: 0.3, y: 0.36 }, { x: 0.67, y: 0.36 }],
    ],
  },
  // Handwritten 't' (hooked bottom + crossbar)
  {
    rawChar: 't',
    strokes: [
      [{ x: 0.46, y: 0.08 }, { x: 0.46, y: 0.68 }, ...arcPts(0.55, 0.68, 0.09, 0.07, 180, 20, 8)],
      [{ x: 0.29, y: 0.36 }, { x: 0.66, y: 0.36 }],
    ],
  },
  // Handwritten 'u'
  {
    rawChar: 'u',
    strokes: [
      [
        { x: 0.31, y: 0.36 },
        ...arcPts(0.49, 0.61, 0.18, 0.14, 180, 0, 12),
        { x: 0.67, y: 0.36 },
        { x: 0.67, y: 0.75 },
      ],
    ],
  },
  // Handwritten 'v'
  {
    rawChar: 'v',
    strokes: [[{ x: 0.3, y: 0.36 }, { x: 0.5, y: 0.75 }, { x: 0.7, y: 0.36 }]],
  },
  // Handwritten 'w'
  {
    rawChar: 'w',
    strokes: [
      [
        { x: 0.16, y: 0.36 },
        { x: 0.31, y: 0.75 },
        { x: 0.5, y: 0.47 },
        { x: 0.69, y: 0.75 },
        { x: 0.84, y: 0.36 },
      ],
    ],
  },
  // Handwritten 'x'
  {
    rawChar: 'x',
    strokes: [
      [{ x: 0.31, y: 0.36 }, { x: 0.69, y: 0.75 }],
      [{ x: 0.69, y: 0.36 }, { x: 0.31, y: 0.75 }],
    ],
  },
  // Handwritten 'y' (v-cup + diagonal tail)
  {
    rawChar: 'y',
    strokes: [
      [{ x: 0.31, y: 0.36 }, { x: 0.5, y: 0.73 }],
      [{ x: 0.69, y: 0.36 }, { x: 0.39, y: 0.99 }],
    ],
  },
  // Handwritten 'y' (u-cup + curved descender hook)
  {
    rawChar: 'y',
    strokes: [
      [
        { x: 0.32, y: 0.36 },
        ...arcPts(0.49, 0.6, 0.17, 0.13, 180, 0, 10),
        { x: 0.66, y: 0.36 },
        { x: 0.66, y: 0.85 },
        ...arcPts(0.49, 0.85, 0.17, 0.13, 0, 165, 9),
      ],
    ],
  },
  // Handwritten 'z'
  {
    rawChar: 'z',
    strokes: [
      [{ x: 0.3, y: 0.37 }, { x: 0.7, y: 0.37 }, { x: 0.3, y: 0.75 }, { x: 0.7, y: 0.75 }],
    ],
  },
  // Key uppercase handwritten variants (I with bars, J, Q, T, Y)
  {
    rawChar: 'I',
    strokes: [
      [{ x: 0.36, y: 0.04 }, { x: 0.64, y: 0.04 }],
      [{ x: 0.5, y: 0.04 }, { x: 0.5, y: 0.75 }],
      [{ x: 0.36, y: 0.75 }, { x: 0.64, y: 0.75 }],
    ],
  },
  {
    rawChar: 'J',
    strokes: [
      [{ x: 0.62, y: 0.04 }, { x: 0.62, y: 0.59 }, ...arcPts(0.46, 0.59, 0.16, 0.16, 0, 165, 10)],
    ],
  },
  {
    rawChar: 'T',
    strokes: [
      [{ x: 0.22, y: 0.04 }, { x: 0.78, y: 0.04 }],
      [{ x: 0.5, y: 0.04 }, { x: 0.5, y: 0.75 }],
    ],
  },
  {
    rawChar: 'A',
    strokes: [
      [{ x: 0.5, y: 0.04 }, { x: 0.22, y: 0.75 }],
      [{ x: 0.5, y: 0.04 }, { x: 0.78, y: 0.75 }],
      [{ x: 0.32, y: 0.5 }, { x: 0.68, y: 0.5 }],
    ],
  },
  {
    rawChar: 'E',
    strokes: [
      [{ x: 0.3, y: 0.04 }, { x: 0.3, y: 0.75 }],
      [{ x: 0.3, y: 0.04 }, { x: 0.7, y: 0.04 }],
      [{ x: 0.3, y: 0.39 }, { x: 0.62, y: 0.39 }],
      [{ x: 0.3, y: 0.75 }, { x: 0.7, y: 0.75 }],
    ],
  },
  {
    rawChar: 'F',
    strokes: [
      [{ x: 0.3, y: 0.04 }, { x: 0.3, y: 0.75 }],
      [{ x: 0.3, y: 0.04 }, { x: 0.7, y: 0.04 }],
      [{ x: 0.3, y: 0.39 }, { x: 0.62, y: 0.39 }],
    ],
  },
  {
    rawChar: 'H',
    strokes: [
      [{ x: 0.28, y: 0.04 }, { x: 0.28, y: 0.75 }],
      [{ x: 0.72, y: 0.04 }, { x: 0.72, y: 0.75 }],
      [{ x: 0.28, y: 0.39 }, { x: 0.72, y: 0.39 }],
    ],
  },
  {
    rawChar: 'K',
    strokes: [
      [{ x: 0.3, y: 0.04 }, { x: 0.3, y: 0.75 }],
      [{ x: 0.7, y: 0.04 }, { x: 0.3, y: 0.43 }, { x: 0.72, y: 0.75 }],
    ],
  },
  {
    rawChar: 'L',
    strokes: [[{ x: 0.3, y: 0.04 }, { x: 0.3, y: 0.75 }, { x: 0.72, y: 0.75 }]],
  },
  {
    rawChar: 'N',
    strokes: [[{ x: 0.26, y: 0.75 }, { x: 0.26, y: 0.04 }, { x: 0.74, y: 0.75 }, { x: 0.74, y: 0.04 }]],
  },
  {
    rawChar: 'M',
    strokes: [
      [
        { x: 0.16, y: 0.75 },
        { x: 0.2, y: 0.04 },
        { x: 0.5, y: 0.56 },
        { x: 0.8, y: 0.04 },
        { x: 0.84, y: 0.75 },
      ],
    ],
  },
  {
    rawChar: 'W',
    strokes: [
      [
        { x: 0.14, y: 0.04 },
        { x: 0.3, y: 0.75 },
        { x: 0.5, y: 0.3 },
        { x: 0.7, y: 0.75 },
        { x: 0.86, y: 0.04 },
      ],
    ],
  },
  {
    rawChar: 'Y',
    strokes: [
      [{ x: 0.24, y: 0.04 }, { x: 0.5, y: 0.42 }, { x: 0.76, y: 0.04 }],
      [{ x: 0.5, y: 0.42 }, { x: 0.5, y: 0.75 }],
    ],
  },
];

let cachedTemplates: GlyphTemplate[] | null = null;

function buildFontTemplate(
  ctx: CanvasRenderingContext2D,
  canvasSize: number,
  ch: string,
  fontCss: string
): GlyphTemplate | null {
  ctx.clearRect(0, 0, canvasSize, canvasSize);
  ctx.fillStyle = '#000';
  ctx.font = fontCss;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Anchor alphabetic baseline to exact 4-line proportion inside canvasSize (top=0.14..bottom=0.94)
  const baseLineY = canvasSize * 0.74;
  ctx.fillText(ch, canvasSize * 0.5, baseLineY);

  const img = ctx.getImageData(0, 0, canvasSize, canvasSize).data;
  let minX = canvasSize;
  let maxX = -1;
  let minY = canvasSize;
  let maxY = -1;
  for (let y = 0; y < canvasSize; y++) {
    for (let x = 0; x < canvasSize; x++) {
      if (img[(y * canvasSize + x) * 4 + 3] > 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;

  const w = Math.max(1, maxX - minX + 1);
  const h = Math.max(1, maxY - minY + 1);
  const aspectRatio = h / w;

  // Sample tight aspect-preserving 24x24 bitmap
  const tightPad = 3.0;
  const tightSpan = GRID - tightPad * 2;
  const tightScale = tightSpan / Math.max(w, h);
  const txOff = (GRID - w * tightScale) * 0.5;
  const tyOff = (GRID - h * tightScale) * 0.5;
  const tightRaw = new Float32Array(GRID_LEN);

  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const sx = minX + (gx + 0.5 - txOff) / tightScale;
      const sy = minY + (gy + 0.5 - tyOff) / tightScale;
      if (sx < 0 || sx >= canvasSize - 1 || sy < 0 || sy >= canvasSize - 1) continue;
      const ix = Math.floor(sx);
      const iy = Math.floor(sy);
      const fx = sx - ix;
      const fy = sy - iy;
      const a00 = img[(iy * canvasSize + ix) * 4 + 3] / 255;
      const a10 = img[(iy * canvasSize + ix + 1) * 4 + 3] / 255;
      const a01 = img[((iy + 1) * canvasSize + ix) * 4 + 3] / 255;
      const a11 = img[((iy + 1) * canvasSize + ix + 1) * 4 + 3] / 255;
      const val =
        a00 * (1 - fx) * (1 - fy) +
        a10 * fx * (1 - fy) +
        a01 * (1 - fx) * fy +
        a11 * fx * fy;
      tightRaw[gy * GRID + gx] = val;
    }
  }
  const tightBmp = normalizeL2(blurGrid(tightRaw));
  const orientVec = computeOrientationFieldFromBitmap(tightBmp);
  const { hProj, vProj } = computeProjections(tightBmp);

  // Sample 4-line anchored 24x24 bitmap (maps canvas top 0.14*S .. bottom 0.94*S to GRID)
  const rowTopPx = canvasSize * 0.14;
  const rowBotPx = canvasSize * 0.94;
  const rulingPadY = 2.0;
  const rulingSpanY = GRID - rulingPadY * 2;
  const rulingScale = rulingSpanY / (rowBotPx - rowTopPx);
  const rwScaled = w * rulingScale;
  const horizScale = rwScaled > GRID - 4 ? (GRID - 4) / Math.max(1e-3, rwScaled) : 1;
  const rxOff = (GRID - rwScaled * horizScale) * 0.5;
  const rulingRaw = new Float32Array(GRID_LEN);

  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const sx = minX + (gx + 0.5 - rxOff) / (rulingScale * horizScale);
      const sy = rowTopPx + (gy + 0.5 - rulingPadY) / rulingScale;
      if (sx < 0 || sx >= canvasSize - 1 || sy < 0 || sy >= canvasSize - 1) continue;
      const ix = Math.floor(sx);
      const iy = Math.floor(sy);
      const fx = sx - ix;
      const fy = sy - iy;
      const a00 = img[(iy * canvasSize + ix) * 4 + 3] / 255;
      const a10 = img[(iy * canvasSize + ix + 1) * 4 + 3] / 255;
      const a01 = img[((iy + 1) * canvasSize + ix) * 4 + 3] / 255;
      const a11 = img[((iy + 1) * canvasSize + ix + 1) * 4 + 3] / 255;
      rulingRaw[gy * GRID + gx] =
        a00 * (1 - fx) * (1 - fy) +
        a10 * fx * (1 - fy) +
        a01 * (1 - fx) * fy +
        a11 * fx * fy;
    }
  }
  const rulingBmp = normalizeL2(blurGrid(rulingRaw));

  return {
    rawChar: ch,
    letter: ch.toLowerCase(),
    isUpper: ch >= 'A' && ch <= 'Z',
    source: 'font',
    tightBmp,
    rulingBmp,
    orientVec,
    hProj,
    vProj,
    aspectRatio,
  };
}

function getOrBuildTemplates(): GlyphTemplate[] {
  if (cachedTemplates) return cachedTemplates;
  const templates: GlyphTemplate[] = [];

  // 1) Handcrafted vector handwritten skeletons (fast, consistent across OS/iPad)
  for (const vt of HANDWRITTEN_VECTOR_TEMPLATES) {
    const feat = buildFeaturesFromNormalizedStrokes(vt.strokes, 0.0, 1.0);
    templates.push({
      rawChar: vt.rawChar,
      letter: vt.rawChar.toLowerCase(),
      isUpper: vt.rawChar >= 'A' && vt.rawChar <= 'Z',
      source: 'vector',
      ...feat,
    });
  }

  // 2) Multi-font canvas templates for all 52 ASCII letters (regular, rounded, slanted, handwriting fallback)
  if (typeof document !== 'undefined') {
    const canvasSize = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvasSize;
    canvas.height = canvasSize;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const fontSpecs = [
        '400 36px "Helvetica Neue", Arial, sans-serif',
        'italic 400 36px "Helvetica Neue", Arial, sans-serif',
        '400 36px "Chalkboard SE", "Comic Sans MS", "Bradley Hand", "Trebuchet MS", sans-serif',
      ];
      const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
      for (const spec of fontSpecs) {
        for (let i = 0; i < alphabet.length; i++) {
          const ch = alphabet[i];
          const tpl = buildFontTemplate(ctx, canvasSize, ch, spec);
          if (tpl) templates.push(tpl);
        }
      }
    }
  }

  cachedTemplates = templates;
  return templates;
}

const DOT_LETTERS = new Set(['i', 'j']);
const DESC_LETTERS = new Set(['g', 'j', 'p', 'q', 'y']);
const ASC_LOWER_LETTERS = new Set(['b', 'd', 'f', 'h', 'k', 'l', 't']);
const CROSSBAR_LETTERS = new Set(['t', 'f', 'a', 'e', 'h', 'i', 'z']); // includes A,E,F,H,I,T,Z
const LOOP_LETTERS = new Set(['a', 'b', 'd', 'e', 'g', 'o', 'p', 'q', 'r']); // includes B,D,O,P,Q,R
const WIDE_LETTERS = new Set(['m', 'w']);
const NARROW_TALL_LETTERS = new Set(['l', 'i', 't', 'f', 'j']);

function computeTopologyBonus(
  letter: string,
  isUpper: boolean,
  topo: CharacterTopology
): number {
  let bonus = 0;

  // 1. Floating dot (very strong cue for lowercase i / j!)
  if (topo.hasFloatingDot) {
    if (DOT_LETTERS.has(letter)) bonus += 0.16;
    else bonus -= 0.085;
  } else if (DOT_LETTERS.has(letter) && !isUpper && topo.strokeCount === 1) {
    bonus -= 0.07;
  }

  // 2. Descender depth relative to 4-line baseline
  const letterHasDesc = !isUpper && DESC_LETTERS.has(letter);
  if (topo.hasDescender) {
    if (letterHasDesc) bonus += 0.1;
    else bonus -= 0.1;
  } else if (letterHasDesc) {
    bonus -= 0.08;
  }

  // 3. Ascender / tall height relative to 4-line top & midline
  const letterIsTall = isUpper || ASC_LOWER_LETTERS.has(letter);
  if (topo.hasAscender && !topo.hasDescender) {
    if (letterIsTall) bonus += 0.06;
    else bonus -= 0.055;
  } else if (!topo.hasAscender && ASC_LOWER_LETTERS.has(letter) && !isUpper) {
    bonus -= 0.05;
  }

  // 4. Horizontal crossbar cue (t/f/A/E/F/H/I/T)
  if (topo.hasHorizontalCrossbar) {
    if (CROSSBAR_LETTERS.has(letter)) bonus += 0.065;
    else if (letter === 'l' || letter === 'o' || letter === 'c' || letter === 'u') bonus -= 0.04;
  }

  // 5. Closed loop / oval cue
  if (topo.isClosedOval || topo.loopCount >= 1) {
    if (LOOP_LETTERS.has(letter)) bonus += 0.06;
    else if (letter === 'l' || letter === 'i' || letter === 'c' || letter === 'v' || letter === 'u' || letter === 'n' || letter === 'r') {
      bonus -= 0.05;
    }
  } else if (letter === 'o' || letter === 'd' || letter === 'b' || letter === 'p' || letter === 'q') {
    bonus -= 0.035;
  }

  // 6. Width class (distinguishes m/w from n/u/i/l)
  if (topo.widthToXHeight >= 1.15) {
    if (WIDE_LETTERS.has(letter)) bonus += 0.08;
    else if (NARROW_TALL_LETTERS.has(letter)) bonus -= 0.07;
  } else if (topo.widthToXHeight <= 0.42 && topo.hasAscender && topo.loopCount === 0 && !topo.hasHorizontalCrossbar) {
    if (letter === 'l' || letter === 'i' || letter === 'j') bonus += 0.085;
    else if (WIDE_LETTERS.has(letter)) bonus -= 0.08;
  }

  // 7. Extra crossing cue for 'x', 't', 'f', 'k'
  if (topo.crossingCount >= 1 && (letter === 'x' || letter === 't' || letter === 'f' || letter === 'k')) {
    bonus += 0.04;
  }

  return bonus;
}

/**
 * Determine if the user's current strokes in a box look like the unfinished first stroke
 * of a multi-stroke letter (e.g. a lone vertical stem that might soon become i / t / f / k / H / E).
 * Used to add a tiny grace window (~180ms) before auto-judging the very last box!
 */
function detectMightAwaitSecondStroke(
  strokes: HandwritingStroke[],
  topo: CharacterTopology
): boolean {
  if (strokes.length !== 1) return false;
  if (topo.loopCount > 0 || topo.hasHorizontalCrossbar || topo.hasFloatingDot) return false;
  // Bare straight vertical or diagonal stroke: could become i, j, t, f, k, x, E, F, H, K, T, Y
  if (topo.straightness >= 0.88 && (topo.verticalStemRatio >= 0.65 || topo.aspectRatio >= 1.8)) {
    return true;
  }
  return false;
}

/**
 * Ultra-fast (~1-4ms) 100% on-device single-character recognizer.
 * NEVER takes any target answer — classifies blindly across all English letters [a-zA-Z]
 * using 4-line ruling alignment, dual-scale blurred bitmaps, 4x4x8 orientation field (HOG),
 * projection profiles, and stroke topology features.
 */
export function recognizeSingleCharacter(
  strokes: HandwritingStroke[],
  row: RulingRowGeometry
): SingleCharRecognitionResult | null {
  const startedAt = performance.now();
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0) return null;

  const xHeight = Math.max(10, row.base - row.mid);
  const topo = extractCharacterTopology(inkStrokes, row);

  // Convert strokes to normalized polylines (keeping dots as single-point polylines)
  const sampleStep = Math.max(2.0, xHeight * 0.1);
  const polylines: Array<Array<{ x: number; y: number }>> = [];
  for (const s of inkStrokes) {
    if (isDotStroke(s, xHeight) || s.points.length === 1) {
      const cx = s.points.reduce((a, p) => a + p.x, 0) / s.points.length;
      const cy = s.points.reduce((a, p) => a + p.y, 0) / s.points.length;
      polylines.push([{ x: cx, y: cy }]);
    } else {
      polylines.push(resamplePolyline(s.points, sampleStep));
    }
  }

  const inputFeat = buildFeaturesFromNormalizedStrokes(polylines, row.top, row.bottom);
  const templates = getOrBuildTemplates();

  // Keep best matching score per lowercase letter a..z (and remember best case char)
  const bestByLetter = new Map<string, { rawChar: string; score: number }>();

  for (let i = 0; i < templates.length; i++) {
    const tpl = templates[i];

    const simTight = dot(inputFeat.tightBmp, tpl.tightBmp);
    const simRuling = dot(inputFeat.rulingBmp, tpl.rulingBmp);
    const simOrient = dot(inputFeat.orientVec, tpl.orientVec);
    const simProj = (dot(inputFeat.hProj, tpl.hProj) + dot(inputFeat.vProj, tpl.vProj)) * 0.5;

    // Gentle aspect ratio compatibility penalty (separates narrow l/i from wide m/w/o)
    const logRatioDiff = Math.abs(
      Math.log(Math.max(0.2, inputFeat.aspectRatio) / Math.max(0.2, tpl.aspectRatio))
    );
    const aspectPenalty = logRatioDiff > 0.45 ? Math.min(0.22, (logRatioDiff - 0.45) * 0.24) : 0;

    // Vector handwritten skeletons get a tiny edge for natural handwriting shapes
    const sourceBonus = tpl.source === 'vector' ? 0.025 : 0;
    const topoBonus = computeTopologyBonus(tpl.letter, tpl.isUpper, topo);

    const score =
      simOrient * 0.34 +
      simTight * 0.28 +
      simRuling * 0.25 +
      simProj * 0.13 +
      sourceBonus +
      topoBonus -
      aspectPenalty;

    const prev = bestByLetter.get(tpl.letter);
    if (!prev || score > prev.score) {
      bestByLetter.set(tpl.letter, { rawChar: tpl.rawChar, score });
    }
  }

  const entries = Array.from(bestByLetter.entries()).map(([letter, data]) => ({
    letter,
    rawChar: data.rawChar,
    score: data.score,
  }));
  entries.sort((a, b) => b.score - a.score);

  // Softmax calibration (temperature tuned for crisp yet smooth top-k probabilities)
  const temp = 0.085;
  const maxScore = entries[0]?.score ?? 0;
  let expSum = 0;
  const exps = entries.map(e => {
    const v = Math.exp((e.score - maxScore) / temp);
    expSum += v;
    return v;
  });

  const predictions: CharPrediction[] = entries.map((e, idx) => ({
    letter: e.letter,
    rawChar: e.rawChar,
    score: Math.round(e.score * 1000) / 1000,
    prob: Math.round((exps[idx] / Math.max(1e-6, expSum)) * 10000) / 10000,
  }));

  const top = predictions[0];
  return {
    topLetter: top?.letter ?? '?',
    topChar: top?.rawChar ?? '?',
    confidence: top?.prob ?? 0,
    predictions,
    topology: topo,
    mightAwaitSecondStroke: detectMightAwaitSecondStroke(inkStrokes, topo),
    elapsedMs: Math.round((performance.now() - startedAt) * 10) / 10,
  };
}
