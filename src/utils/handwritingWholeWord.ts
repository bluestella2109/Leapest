/**
 * Engine ③: Whole-Image & Stroke-Lattice Holistic Scanner.
 *
 * Strictly scans ONLY the actual handwriting written on the pad:
 *   1. Rasterizes the full row of ink into an aspect-preserving 2D grayscale image buffer
 *      calibrated to the 4 English ruling lines (top=0, mid=0.35, base=0.75, bottom=1.0).
 *   2. Extracts horizontal ink projection, connected ink bridges, white-space pixel valleys,
 *      and the whole-phrase 4-line Bouma envelope ("↑··↓").
 *   3. Runs Dynamic Programming (Viterbi lattice) over X-sorted strokes (preserving exact
 *      chronological order inside each candidate character) scored directly by the user's own
 *      Engine ① (custom stroke/shape) + Engine ②a (deep MLP) + 4-line ruling placement.
 *   4. NEVER uses any existing dictionary or word list and NEVER replaces what the user
 *      wrote with pre-registered words.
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
  shapeScore?: number;
  directionScore?: number;
  orderScore?: number;
  countScore?: number;
  deepScore?: number;
  scanScore?: number;
  strokeComponent?: number;
}

export interface WholeShapeCharLike {
  char: string;
  confidence: number;
  candidates: WholeShapeCharCandidateLike[];
  strokeCount?: number;
  minX?: number;
  minY?: number;
  maxX?: number;
  maxY?: number;
  rowIndex?: number;
  isSpaceBefore: boolean;
  strokeTopChar?: string;
  deepTopChar?: string;
  deepConfidence?: number;
  rulingZone?: string;
  rulingLabel?: string;
  normTop?: number;
  normBot?: number;
}

export interface WholeShapeScannedChar {
  char: string;
  confidence: number;
  candidates: WholeShapeCharCandidateLike[];
  strokeCount: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  rowIndex: number;
  isSpaceBefore: boolean;
  strokeTopChar: string;
  deepTopChar?: string;
  deepConfidence?: number;
  rulingZone: string;
  rulingLabel: string;
  normTop: number;
  normBot: number;
}

export type SliceClassifierFn = (
  sliceStrokes: HandwritingStroke[],
  row: WholeShapeRulingRow
) => WholeShapeScannedChar | null;

export interface WholeShapeDescriptor {
  topEnv: number[];
  botEnv: number[];
  xDensity: number[];
  aspectRatio: number;
  wordCount: number;
  upperInkRatio: number;
  midInkRatio: number;
  descInkRatio: number;
  ascenderCount: number;
  descenderCount: number;
  envelopeCode: string;
  scannedPixelWidth: number;
}

export interface WholeShapeEvaluation {
  /** Direct transcription scanned from the full written image & strokes */
  matchedText: string | null;
  /** Holistic confidence/fit score 0..1 */
  score: number;
  /** Always strictly visual/stroke scan — never dictionary lookup */
  source: 'whole_image_scan' | 'silhouette_only';
  /** True when whole-row scan produced a cleaner segmentation/transcription than greedy 1-pass */
  shouldOverrideText: boolean;
  /** Refined per-character sequence when shouldOverrideText is true */
  refinedChars?: WholeShapeScannedChar[];
  /** Whole-phrase 4-line envelope glyph string (e.g. "↑··↓") */
  envelopeCode: string;
  wordCount: number;
  ascenderCount: number;
  descenderCount: number;
  envelopeFit: number;
  durationMs: number;
  scannedPixelWidth: number;
}

const ENV_BINS = 32;
const SCAN_IMG_H = 48;
const MAX_SCAN_IMG_W = 440;

interface RowStrokeItem {
  stroke: HandwritingStroke;
  orderIndex: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  isDot: boolean;
  isHBar: boolean;
  isMicroSpeck: boolean;
}

interface ScannedRowBuffer {
  imgW: number;
  imgH: number;
  minX: number;
  maxX: number;
  scaleX: number;
  colInk: Float32Array;
  pixels: Float32Array;
}

function mapYToLandmark(y: number, row: WholeShapeRulingRow): number {
  const topSpan = Math.max(4, row.mid - row.top);
  const midSpan = Math.max(6, row.base - row.mid);
  const botSpan = Math.max(4, row.bottom - row.base);
  if (y <= row.mid) return Math.max(-0.15, Math.min(0.35, ((y - row.top) / topSpan) * 0.35));
  if (y <= row.base) return 0.35 + ((y - row.mid) / midSpan) * 0.4;
  return Math.max(0.75, Math.min(1.15, 0.75 + ((y - row.base) / botSpan) * 0.25));
}

function buildRowStrokeItem(
  stroke: HandwritingStroke,
  orderIndex: number,
  row: WholeShapeRulingRow
): RowStrokeItem {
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
  const xHeight = Math.max(12, row.base - row.mid);
  return {
    stroke,
    orderIndex,
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    isMicroSpeck: stroke.points.length <= 2 && width < 4 && height < 4,
    isDot: width < xHeight * 0.48 && height < xHeight * 0.48,
    isHBar: width > height * 1.9 && width >= xHeight * 0.22 && height < xHeight * 0.56,
  };
}

/** Rasterizes the full row of handwritten strokes into a 2D grayscale image for pixel scanning. */
function rasterizeWholeRowImage(
  strokes: HandwritingStroke[],
  row: WholeShapeRulingRow
): ScannedRowBuffer | null {
  let minX = Infinity;
  let maxX = -Infinity;
  for (const s of strokes) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
    }
  }
  if (!Number.isFinite(minX)) return null;

  const spanX = Math.max(16, maxX - minX);
  const rowSpanY = Math.max(16, row.bottom - row.top);
  const desiredW = Math.round((spanX / rowSpanY) * (SCAN_IMG_H * 0.85));
  const imgW = Math.max(32, Math.min(MAX_SCAN_IMG_W, desiredW));
  const imgH = SCAN_IMG_H;
  const pixels = new Float32Array(imgW * imgH);
  const colInk = new Float32Array(imgW);
  const scaleX = (imgW - 2) / spanX;

  const stamp = (px: number, py: number) => {
    const ix = Math.round(px);
    const iy = Math.round(py);
    for (let dy = -1; dy <= 1; dy++) {
      const ny = iy + dy;
      if (ny < 0 || ny >= imgH) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = ix + dx;
        if (nx < 0 || nx >= imgW) continue;
        const val = dx === 0 && dy === 0 ? 1.0 : dx === 0 || dy === 0 ? 0.55 : 0.25;
        const idx = ny * imgW + nx;
        if (val > pixels[idx]) pixels[idx] = val;
        if (val > colInk[nx]) colInk[nx] = val;
      }
    }
  };

  for (const s of strokes) {
    const pts = s.points;
    if (pts.length === 0) continue;
    if (pts.length === 1) {
      const gx = 1 + (pts[0].x - minX) * scaleX;
      const lm = Math.max(0, Math.min(1, mapYToLandmark(pts[0].y, row)));
      stamp(gx, lm * (imgH - 1));
      continue;
    }
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const dist = Math.hypot((b.x - a.x) * scaleX, ((b.y - a.y) / rowSpanY) * imgH);
      const steps = Math.max(1, Math.min(64, Math.ceil(dist * 1.8)));
      for (let st = 0; st <= steps; st++) {
        const t = st / steps;
        const wx = a.x + (b.x - a.x) * t;
        const wy = a.y + (b.y - a.y) * t;
        const gx = 1 + (wx - minX) * scaleX;
        const lm = Math.max(0, Math.min(1, mapYToLandmark(wy, row)));
        stamp(gx, lm * (imgH - 1));
      }
    }
  }

  return { imgW, imgH, minX, maxX, scaleX, colInk, pixels };
}

/** Measures the widest empty pixel gap between xA and xB inside the scanned 2D image. */
function measureImageGap(
  buf: ScannedRowBuffer,
  xA: number,
  xB: number
): { emptyCols: number; totalCols: number; isInkBridged: boolean; valleyRatio: number } {
  if (xB <= xA) {
    return { emptyCols: 0, totalCols: 0, isInkBridged: true, valleyRatio: 0 };
  }
  const c0 = Math.max(0, Math.min(buf.imgW - 1, Math.floor(1 + (xA - buf.minX) * buf.scaleX)));
  const c1 = Math.max(c0, Math.min(buf.imgW - 1, Math.ceil(1 + (xB - buf.minX) * buf.scaleX)));
  let empty = 0;
  let total = 0;
  for (let c = c0; c <= c1; c++) {
    total++;
    if (buf.colInk[c] < 0.08) empty++;
  }
  return {
    emptyCols: empty,
    totalCols: total,
    isInkBridged: empty === 0,
    valleyRatio: total > 0 ? empty / total : 0,
  };
}

/** Extracts visual whole-phrase features from the actual written strokes & 4-line ruling. */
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
  const rowBuf = rasterizeWholeRowImage(ink, rowRef);

  const topEnv = new Array<number>(ENV_BINS).fill(1.0);
  const botEnv = new Array<number>(ENV_BINS).fill(0.0);
  const binHas = new Array<boolean>(ENV_BINS).fill(false);
  const rawDens = new Array<number>(ENV_BINS).fill(0);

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
    topEnv: topEnv.map(v => Math.round(v * 100) / 100),
    botEnv: botEnv.map(v => Math.round(v * 100) / 100),
    xDensity: rawDens.map(d => Math.round((d / maxDens) * 100) / 100),
    aspectRatio: Math.round((width / Math.max(12, height)) * 100) / 100,
    wordCount,
    upperInkRatio: upperPts / totalPts,
    midInkRatio: midPts / totalPts,
    descInkRatio: descPts / totalPts,
    ascenderCount,
    descenderCount,
    envelopeCode,
    scannedPixelWidth: rowBuf?.imgW ?? 0,
  };
}

function nearestRowForStrokes(
  strokes: HandwritingStroke[],
  rows: WholeShapeRulingRow[]
): WholeShapeRulingRow {
  let sumY = 0;
  let cnt = 0;
  for (const s of strokes) {
    for (const p of s.points) {
      sumY += p.y;
      cnt++;
    }
  }
  const avgY = cnt > 0 ? sumY / cnt : 0;
  let best = rows[0];
  let bestDist = Infinity;
  for (const r of rows) {
    const c = (r.mid + r.base) * 0.5;
    const d = Math.abs(avgY - c);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

interface RowScanResult {
  scannedChars: WholeShapeScannedChar[];
  text: string;
  avgUtility: number;
  scannedPixelWidth: number;
}

function scanSingleRowViaDp(
  rowStrokes: Array<{ stroke: HandwritingStroke; orderIndex: number }>,
  row: WholeShapeRulingRow,
  classifySlice: SliceClassifierFn,
  allowPunctuation = true
): RowScanResult | null {
  if (rowStrokes.length === 0) return null;
  const xHeight = Math.max(12, row.base - row.mid);
  const items = rowStrokes
    .map(s => buildRowStrokeItem(s.stroke, s.orderIndex, row))
    .filter(b => !b.isMicroSpeck || b.cy < row.mid + xHeight * 0.35);
  const working = items.length > 0 ? items : rowStrokes.map(s => buildRowStrokeItem(s.stroke, s.orderIndex, row));

  const rowBuf = rasterizeWholeRowImage(
    working.map(w => w.stroke),
    row
  );
  if (!rowBuf) return null;

  // Sort strokes left-to-right by horizontal center (X) while retaining chronological orderIndex inside each item
  const sorted = [...working].sort((a, b) => a.cx - b.cx || a.minX - b.minX || a.orderIndex - b.orderIndex);
  const N = sorted.length;

  // Skip lattice DP on huge paragraphs (>90 strokes in a single row) to guarantee sub-15ms UI latency
  if (N > 90) return null;

  const MAX_GROUP = 4;
  const dp = new Array<number>(N + 1).fill(-Infinity);
  const backIdx = new Array<number>(N + 1).fill(-1);
  const backChar = new Array<WholeShapeScannedChar | null>(N + 1).fill(null);
  dp[0] = 0;

  for (let i = 0; i < N; i++) {
    if (!Number.isFinite(dp[i])) continue;

    for (let k = 1; k <= MAX_GROUP && i + k <= N; k++) {
      const slice = sorted.slice(i, i + k);
      const minX = Math.min(...slice.map(s => s.minX));
      const maxX = Math.max(...slice.map(s => s.maxX));
      const groupW = maxX - minX;
      const hasHBar = slice.some(s => s.isHBar);
      const hasDot = slice.some(s => s.isDot);

      // In word/letter mode (allowPunctuation=false), never leave an i/j dot or t/f crossbar isolated as its own character
      if (!allowPunctuation && N >= 2 && k === 1) {
        const only = slice[0];
        const looksLikeHelper =
          only.isDot ||
          only.isHBar ||
          (only.width < xHeight * 0.42 && only.height < xHeight * 0.42) ||
          (only.width > only.height * 1.75 && only.height < xHeight * 0.48);
        if (looksLikeHelper) {
          const prevNeighbor = i > 0 ? sorted[i - 1] : null;
          const nextNeighbor = i + 1 < N ? sorted[i + 1] : null;
          const gapLeft = prevNeighbor ? only.minX - prevNeighbor.maxX : Infinity;
          const gapRight = nextNeighbor ? nextNeighbor.minX - only.maxX : Infinity;
          if (Math.min(gapLeft, gapRight) < xHeight * 1.15) {
            continue;
          }
        }
      }

      if (k > 1 && groupW > xHeight * (hasHBar ? 2.15 : 1.85)) {
        break;
      }

      // Inspect actual 2D pixel gaps between consecutive X-sorted strokes in this candidate letter
      let maxInternalGap = 0;
      let maxEmptyRatio = 0;
      let anyInkBridge = false;
      if (k > 1) {
        const byMinX = [...slice].sort((a, b) => a.minX - b.minX);
        let curMaxX = byMinX[0].maxX;
        let curAnyHelper = byMinX[0].isDot || byMinX[0].isHBar;
        for (let m = 1; m < byMinX.length; m++) {
          const next = byMinX[m];
          const gapPx = next.minX - curMaxX;
          const isHelperPair = curAnyHelper || next.isDot || next.isHBar;
          if (gapPx > 0 && !isHelperPair) {
            if (gapPx > maxInternalGap) maxInternalGap = gapPx;
            const imgGap = measureImageGap(rowBuf, curMaxX, next.minX);
            if (imgGap.valleyRatio > maxEmptyRatio) maxEmptyRatio = imgGap.valleyRatio;
          } else {
            const imgGap = measureImageGap(rowBuf, Math.min(curMaxX, next.minX), Math.max(curMaxX, next.minX));
            if (imgGap.isInkBridged) anyInkBridge = true;
          }
          if (next.maxX > curMaxX) curMaxX = next.maxX;
          if (next.isDot || next.isHBar) curAnyHelper = true;
        }
      }

      if (k > 1 && maxInternalGap > xHeight * 0.34 && maxEmptyRatio >= 0.7) {
        continue;
      }

      // Sort chosen strokes back into EXACT chronological writing order for Engine ① order/direction check
      const chronoStrokes = [...slice]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map(s => s.stroke);

      const classified = classifySlice(chronoStrokes, row);
      if (!classified) continue;

      // Combine using exact 60% Learned Data + 20% DL + 20% Whole-Row 2D Image Scan
      const topCand = classified.candidates[0];
      const charScanBase = topCand?.scanScore ?? classified.confidence;
      let rowScanQuality = charScanBase;

      // Incorporate row-wide 2D pixel image scan evidence into the 20% scan slot
      if (k === 1 && (hasDot || (slice[0].width < xHeight * 0.24 && slice[0].height < xHeight * 0.34)) && classified.confidence < 0.78) {
        rowScanQuality -= 0.45;
      }
      if (k === 1 && (classified.char === "'" || classified.char === '-')) {
        const only = slice[0];
        const prevN = i > 0 ? sorted[i - 1] : null;
        const nextN = i + 1 < N ? sorted[i + 1] : null;
        const overlapPrev = prevN ? Math.min(prevN.maxX, only.maxX) - Math.max(prevN.minX, only.minX) : -Infinity;
        const overlapNext = nextN ? Math.min(nextN.maxX, only.maxX) - Math.max(nextN.minX, only.minX) : -Infinity;
        if (!allowPunctuation) {
          rowScanQuality -= 0.75;
        } else if (Math.max(overlapPrev, overlapNext) > -xHeight * 0.16) {
          // Overlaps or nearly touches a letter stem -> almost certainly i/j dot or t/f crossbar, not punctuation
          rowScanQuality -= 0.58;
        }
      }
      if (k > 1 && (anyInkBridge || hasHBar || hasDot) && classified.confidence >= 0.52) {
        rowScanQuality += 0.22;
      }
      if (k > 1 && maxInternalGap > xHeight * 0.14 && maxEmptyRatio >= 0.65) {
        rowScanQuality -= 0.45;
      }
      if (classified.char === '?' || classified.confidence < 0.3) {
        rowScanQuality -= 0.4;
      }
      rowScanQuality = Math.max(0, Math.min(1, rowScanQuality));

      const learnedComp =
        topCand?.strokeComponent ??
        (topCand
          ? (topCand.directionScore ?? 0) > 0 || (topCand.orderScore ?? 0) > 0
            ? (topCand.shapeScore ?? topCand.score) * 0.48 +
              (topCand.directionScore ?? 0) * 0.24 +
              (topCand.orderScore ?? 0) * 0.16 +
              (topCand.countScore ?? 0) * 0.12
            : (topCand.shapeScore ?? topCand.score) * 0.8 + (topCand.countScore ?? 0) * 0.2
          : classified.confidence);
      const deepProb = topCand?.deepScore;
      const deepCalibrated = deepProb !== undefined ? Math.pow(deepProb, 0.42) : undefined;

      const segUtility =
        deepCalibrated !== undefined
          ? learnedComp * 0.6 + deepCalibrated * 0.2 + rowScanQuality * 0.2
          : learnedComp * 0.75 + rowScanQuality * 0.25;

      const candidateTotal = dp[i] + segUtility * k;
      if (candidateTotal > dp[i + k]) {
        dp[i + k] = candidateTotal;
        backIdx[i + k] = i;
        backChar[i + k] = {
          ...classified,
          confidence: Math.max(0, Math.min(1, segUtility)),
          minX,
          maxX,
        };
      }
    }
  }

  if (!Number.isFinite(dp[N]) || backIdx[N] < 0) return null;

  const reversed: WholeShapeScannedChar[] = [];
  let cursor = N;
  while (cursor > 0) {
    const ch = backChar[cursor];
    const prev = backIdx[cursor];
    if (!ch || prev < 0) break;
    reversed.push(ch);
    cursor = prev;
  }
  const seq = reversed.reverse();
  if (seq.length === 0) return null;

  // Holistic whole-row word space calibration using the scanned 2D pixel valleys & character widths
  const charWidths = seq
    .map(c => Math.max(4, c.maxX - c.minX))
    .sort((a, b) => a - b);
  const medianW = charWidths.length > 0 ? charWidths[Math.floor(charWidths.length * 0.5)] : xHeight * 0.65;
  const spaceThreshold = Math.max(xHeight * 0.62, Math.min(xHeight * 1.15, medianW * 0.88));

  const outText: string[] = [];
  for (let i = 0; i < seq.length; i++) {
    const item = seq[i];
    if (i === 0) {
      item.isSpaceBefore = false;
    } else {
      const gap = item.minX - seq[i - 1].maxX;
      const imgGap = measureImageGap(rowBuf, seq[i - 1].maxX, item.minX);
      const isSpace = gap > spaceThreshold && (imgGap.valleyRatio >= 0.55 || gap > xHeight * 0.82);
      item.isSpaceBefore = isSpace;
      if (isSpace) outText.push(' ');
    }
    outText.push(item.char);
  }

  return {
    scannedChars: seq,
    text: outText.join(''),
    avgUtility: dp[N] / N,
    scannedPixelWidth: rowBuf.imgW,
  };
}

/**
 * Engine ③ holistic scan: inspects the full written 2D image & stroke lattice per row
 * and produces a faithful character-by-character transcription (zero existing-word lookup).
 */
export function evaluateWholeShape(params: {
  strokes: HandwritingStroke[];
  rows: WholeShapeRulingRow[];
  chars: WholeShapeCharLike[];
  baseText: string;
  classifySlice?: SliceClassifierFn;
  allowPunctuation?: boolean;
}): WholeShapeEvaluation | null {
  const { strokes, rows, chars, baseText, classifySlice, allowPunctuation = true } = params;
  const ink = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (ink.length === 0 || rows.length === 0) return null;
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const desc = extractWholeShapeFeatures(ink, rows, chars);
  if (!desc) return null;

  if (!classifySlice || chars.length < 2) {
    const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      matchedText: baseText || null,
      score: chars.length > 0 ? chars.reduce((s, c) => s + c.confidence, 0) / chars.length : 0,
      source: 'silhouette_only',
      shouldOverrideText: false,
      envelopeCode: desc.envelopeCode,
      wordCount: desc.wordCount,
      ascenderCount: desc.ascenderCount,
      descenderCount: desc.descenderCount,
      envelopeFit: Math.min(1, Math.max(0.25, desc.midInkRatio + desc.upperInkRatio)),
      durationMs: Math.round((ended - started) * 10) / 10,
      scannedPixelWidth: desc.scannedPixelWidth,
    };
  }

  // Group all ink strokes into rows preserving global chronological orderIndex
  const byRow = new Map<number, Array<{ stroke: HandwritingStroke; orderIndex: number }>>();
  for (let idx = 0; idx < ink.length; idx++) {
    const row = nearestRowForStrokes([ink[idx]], rows);
    const arr = byRow.get(row.index);
    if (arr) arr.push({ stroke: ink[idx], orderIndex: idx });
    else byRow.set(row.index, [{ stroke: ink[idx], orderIndex: idx }]);
  }

  const sortedRowIds = Array.from(byRow.keys()).sort((a, b) => a - b);
  const allScannedChars: WholeShapeScannedChar[] = [];
  const textParts: string[] = [];
  let utilitySum = 0;
  let utilityWeight = 0;
  let totalPixelW = 0;

  for (let rIdx = 0; rIdx < sortedRowIds.length; rIdx++) {
    const rowId = sortedRowIds[rIdx];
    const row = rows.find(r => r.index === rowId) || rows[0];
    const res = scanSingleRowViaDp(byRow.get(rowId)!, row, classifySlice, allowPunctuation);
    if (!res) continue;

    if (textParts.length > 0 && res.scannedChars.length > 0) {
      res.scannedChars[0].isSpaceBefore = true;
      textParts.push(' ');
    }
    textParts.push(res.text);
    for (const sc of res.scannedChars) {
      allScannedChars.push(sc);
      utilitySum += sc.confidence;
      utilityWeight += 1;
    }
    totalPixelW += res.scannedPixelWidth;
  }

  const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const durationMs = Math.round((ended - started) * 10) / 10;

  const scannedText = textParts.join('').trim();
  if (!scannedText || allScannedChars.length === 0) {
    return {
      matchedText: baseText || null,
      score: 0,
      source: 'silhouette_only',
      shouldOverrideText: false,
      envelopeCode: desc.envelopeCode,
      wordCount: desc.wordCount,
      ascenderCount: desc.ascenderCount,
      descenderCount: desc.descenderCount,
      envelopeFit: 0,
      durationMs,
      scannedPixelWidth: desc.scannedPixelWidth,
    };
  }

  const avgScanScore = utilityWeight > 0 ? utilitySum / utilityWeight : 0;
  const avgBaseConf =
    chars.length > 0 ? chars.reduce((s, c) => s + c.confidence, 0) / chars.length : 0;
  const baseUnknownCount = chars.filter(
    c => c.char === '?' || c.confidence < 0.36 || (!allowPunctuation && (c.char === "'" || c.char === '-'))
  ).length;
  const scanUnknownCount = allScannedChars.filter(
    c => c.char === '?' || c.confidence < 0.36 || (!allowPunctuation && (c.char === "'" || c.char === '-'))
  ).length;

  const textDiffers = scannedText !== baseText.trim();
  const scanMinConf = Math.min(...allScannedChars.map(c => c.confidence));
  const shouldOverrideText =
    textDiffers &&
    scanMinConf >= 0.3 &&
    (scanUnknownCount < baseUnknownCount ||
      avgScanScore > avgBaseConf + 0.025 ||
      (scannedText.replace(/\s+/g, '') === baseText.replace(/\s+/g, '') && scannedText !== baseText));

  const refinedDesc = extractWholeShapeFeatures(ink, rows, allScannedChars) || desc;

  return {
    matchedText: scannedText,
    score: Math.max(0, Math.min(0.99, avgScanScore)),
    source: 'whole_image_scan',
    shouldOverrideText,
    refinedChars: shouldOverrideText ? allScannedChars : undefined,
    envelopeCode: refinedDesc.envelopeCode,
    wordCount: refinedDesc.wordCount,
    ascenderCount: refinedDesc.ascenderCount,
    descenderCount: refinedDesc.descenderCount,
    envelopeFit: Math.min(1, Math.max(0.3, avgScanScore)),
    durationMs,
    scannedPixelWidth: totalPixelW || refinedDesc.scannedPixelWidth,
  };
}

/** Compact whole-phrase 2D image & 4-line scan hint for AI-OCR (mode: 'text'). */
export function describeWholeShapeForOcr(
  strokes: HandwritingStroke[],
  rows: WholeShapeRulingRow[]
): string | undefined {
  const desc = extractWholeShapeFeatures(strokes, rows);
  if (!desc) return undefined;
  return `Whole-image 4-line scan (${desc.scannedPixelWidth}px wide): upper=${Math.round(desc.upperInkRatio * 100)}%, mid=${Math.round(desc.midInkRatio * 100)}%, desc=${Math.round(desc.descInkRatio * 100)}%, aspect=${desc.aspectRatio}, estimated_peaks(asc=${desc.ascenderCount}, desc=${desc.descenderCount}). Transcribe ONLY what is literally drawn—never replace with dictionary words.`;
}
