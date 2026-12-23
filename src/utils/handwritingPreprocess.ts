/**
 * Preprocessing & kinematic feature helpers for Leapest handwriting recognition:
 *   1. Row baseline-tilt normalization (linear regression on stroke bottoms)
 *   2. Slant estimation & shear deskew (straightens italic/slanted iPad writing)
 *   3. Mid-stroke split point detection for connected / cursive strokes
 *   4. Band-constrained DTW elastic distance for 32-point polylines
 *   5. Timing / pen-lift / pressure / loop-closure kinematic descriptors
 */
import { HandwritingPoint, HandwritingStroke } from './handwritingStorage';

export interface RulingRowLike {
  index: number;
  top: number;
  mid: number;
  base: number;
  bottom: number;
  height: number;
}

export interface DeskewEstimate {
  /** Baseline tilt slope (dy / dx), clamped softly */
  baselineSlope: number;
  /** Baseline tilt in degrees */
  baselineAngleDeg: number;
  /** Slant shear factor (dx / dy) removed to make verticals upright */
  slantShear: number;
  /** Slant angle in degrees */
  slantAngleDeg: number;
  /** Pivot X for inverse/forward transform */
  pivotX: number;
  /** Pivot Y for inverse/forward transform */
  pivotY: number;
  /** True if meaningful correction was applied */
  applied: boolean;
}

export interface KinematicFeatures {
  /** Pen-lift gap before this stroke group in ms (if timestamps exist) */
  penLiftGapMs: number;
  /** Average drawing speed (logical px / ms) */
  avgSpeed: number;
  /** Pressure variance (0 when mouse/constant pressure) */
  pressureVariance: number;
  /** Estimated sharp corner count inside the stroke(s) */
  cornerCount: number;
  /** Start-to-end relative closure ratio (1 = fully closed loop, 0 = open) */
  loopClosureRatio: number;
}

export interface SubStrokeMeta {
  stroke: HandwritingStroke;
  /** Index of the original full stroke */
  originalOrderIndex: number;
  /** 0-based part index when split from a connected stroke */
  subPartIndex: number;
  /** True when produced by mid-stroke splitting */
  wasSplit: boolean;
  /** Pen-lift pause before this stroke (ms), 0 for sub-segments from same stroke */
  penLiftBeforeMs: number;
}

const MAX_BASELINE_SLOPE = Math.tan((8 * Math.PI) / 180); // ±8 deg
const MAX_SLANT_SHEAR = Math.tan((22 * Math.PI) / 180); // ±22 deg
const DTW_BAND = 5;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Estimates baseline tilt (linear slope of lower points) and handwriting slant
 * (weighted shear of vertical-ish segments) for a row of ink strokes.
 */
export function estimateRowDeskew(
  strokes: HandwritingStroke[],
  row: RulingRowLike
): DeskewEstimate {
  const xHeight = Math.max(12, row.base - row.mid);
  let sumX = 0;
  let sumY = 0;
  let totalPts = 0;

  // Gather per-stroke bottom points for baseline regression
  const anchors: Array<{ x: number; y: number }> = [];
  for (const s of strokes) {
    if (s.tool === 'marker' || s.points.length === 0) continue;
    let maxY = -Infinity;
    let minY = Infinity;
    let bx = s.points[0].x;
    for (const p of s.points) {
      sumX += p.x;
      sumY += p.y;
      totalPts++;
      if (p.y > maxY) {
        maxY = p.y;
        bx = p.x;
      }
      if (p.y < minY) minY = p.y;
    }
    const h = maxY - minY;
    // Ignore tiny dots and deep descenders when fitting the baseline
    if (h >= xHeight * 0.35 && maxY <= row.base + xHeight * 0.42 && maxY >= row.mid) {
      anchors.push({ x: bx, y: maxY });
    }
  }

  const pivotX = totalPts > 0 ? sumX / totalPts : 0;
  const pivotY = totalPts > 0 ? sumY / totalPts : (row.mid + row.base) * 0.5;

  // 1. Baseline tilt via damped OLS regression
  let baselineSlope = 0;
  if (anchors.length >= 4) {
    let mx = 0;
    let my = 0;
    for (const a of anchors) {
      mx += a.x;
      my += a.y;
    }
    mx /= anchors.length;
    my /= anchors.length;
    let num = 0;
    let den = 0;
    for (const a of anchors) {
      const dx = a.x - mx;
      num += dx * (a.y - my);
      den += dx * dx;
    }
    if (den > xHeight * xHeight * 2.5) {
      const rawSlope = num / den;
      // Damp slightly so short words with natural ascender/descender differences aren't distorted
      baselineSlope = clamp(rawSlope * 0.65, -MAX_BASELINE_SLOPE, MAX_BASELINE_SLOPE);
      if (Math.abs(baselineSlope) < 0.015) baselineSlope = 0;
    }
  }

  // 2. Slant estimation from steep stroke segments (vertical stems carry the cleanest slant signal)
  const slantSamples: Array<{ shear: number; weight: number }> = [];
  for (const s of strokes) {
    if (s.tool === 'marker' || s.points.length < 2) continue;
    for (let i = 1; i < s.points.length; i++) {
      const p0 = s.points[i - 1];
      const p1 = s.points[i];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const absDy = Math.abs(dy);
      const len = Math.hypot(dx, dy);
      if (len < 2.2 || absDy < 1.5) continue;
      const absRatio = Math.abs(dx) / absDy;
      // Keep mostly-vertical segments (within ~35° of vertical)
      if (absRatio > 0.7) continue;
      // Canonical shear: going downward (dy > 0), right-leaning letters have dx < 0
      const shear = clamp(-dx / dy, -MAX_SLANT_SHEAR, MAX_SLANT_SHEAR);
      slantSamples.push({ shear, weight: len });
    }
  }

  let slantShear = 0;
  if (slantSamples.length >= 6) {
    slantSamples.sort((a, b) => a.shear - b.shear);
    const totalW = slantSamples.reduce((acc, s) => acc + s.weight, 0);
    let accW = 0;
    let medianShear = 0;
    for (const s of slantSamples) {
      accW += s.weight;
      if (accW >= totalW * 0.5) {
        medianShear = s.shear;
        break;
      }
    }
    // Only apply when slant is noticeable (> ~4°) and damped gently to preserve intentional glyph angles
    if (Math.abs(medianShear) >= 0.07) {
      slantShear = clamp(medianShear * 0.78, -MAX_SLANT_SHEAR, MAX_SLANT_SHEAR);
    }
  }

  const applied = baselineSlope !== 0 || slantShear !== 0;
  return {
    baselineSlope,
    baselineAngleDeg: Math.round(((Math.atan(baselineSlope) * 180) / Math.PI) * 10) / 10,
    slantShear,
    slantAngleDeg: Math.round(((Math.atan(slantShear) * 180) / Math.PI) * 10) / 10,
    pivotX,
    pivotY,
    applied,
  };
}

/**
 * Applies row baseline-tilt & slant correction to a copy of strokes (never mutates inputs).
 * Original bounding boxes remain untouched for accurate UI rendering/overlays.
 */
export function applyDeskewToStrokes(
  strokes: HandwritingStroke[],
  deskew: DeskewEstimate
): HandwritingStroke[] {
  if (!deskew.applied) return strokes;
  const { baselineSlope, slantShear, pivotX, pivotY } = deskew;
  return strokes.map(s => ({
    ...s,
    points: s.points.map(p => {
      const yLevel = p.y - (p.x - pivotX) * baselineSlope;
      const dy = yLevel - pivotY;
      // Right-leaning letters have top shifted right (dy < 0 => dx > 0); remove slantShear * dy
      const xDeskew = p.x - slantShear * dy;
      return { ...p, x: xDeskew, y: yLevel };
    }),
  }));
}

/**
 * Computes mid-stroke split indices for a connected/cursive stroke using:
 *   - Y-direction valleys/peaks (ligature minima)
 *   - Sharp curvature reversals
 *   - Drawing velocity slowdowns (when timestamps `t` are present)
 */
export function detectMidStrokeSplitPoints(
  stroke: HandwritingStroke,
  xHeight: number
): number[] {
  const pts = stroke.points;
  if (pts.length < 10) return [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const width = maxX - minX;
  const height = maxY - minY;
  // Only split genuinely wide connected strokes (e.g. >= 1.3x xHeight and not a pure horizontal bar)
  if (width < xHeight * 1.32 || height < xHeight * 0.34) return [];

  // Precompute local segment speeds
  const speeds = new Float32Array(pts.length);
  let speedSum = 0;
  let speedCount = 0;
  for (let i = 1; i < pts.length; i++) {
    const dt = pts[i].t !== undefined && pts[i - 1].t !== undefined ? Math.max(2, pts[i].t! - pts[i - 1].t!) : 16;
    const dist = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const sp = dist / dt;
    speeds[i] = sp;
    if (sp > 0) {
      speedSum += sp;
      speedCount++;
    }
  }
  const avgSpeed = speedCount > 0 ? speedSum / speedCount : 0;

  // Score candidate split points inside the middle 16%..84% of horizontal span
  const minMargin = xHeight * 0.42;
  const candidates: Array<{ idx: number; x: number; score: number }> = [];

  for (let i = 2; i < pts.length - 2; i++) {
    const p = pts[i];
    if (p.x < minX + minMargin || p.x > maxX - minMargin) continue;

    // Look back/forward by 2 points for smoother curvature
    const a = pts[i - 2];
    const b = pts[i + 2];
    const vx1 = p.x - a.x;
    const vy1 = p.y - a.y;
    const vx2 = b.x - p.x;
    const vy2 = b.y - p.y;
    const l1 = Math.hypot(vx1, vy1);
    const l2 = Math.hypot(vx2, vy2);
    if (l1 < 1.5 || l2 < 1.5) continue;

    // Only consider rightward-progressing ligature transitions
    if (vx1 < -xHeight * 0.12 && vx2 < -xHeight * 0.12) continue;

    const cosTurn = clamp((vx1 * vx2 + vy1 * vy2) / (l1 * l2), -1, 1);
    const angle = Math.acos(cosTurn); // 0 = straight, PI = sharp reversal

    // Y local minimum or maximum (common ligature cusp between cursive letters)
    const isLocalYMin = p.y <= pts[i - 1].y && p.y <= pts[i + 1].y && p.y <= pts[i - 2].y && p.y <= pts[i + 2].y;
    const isLocalYMax = p.y >= pts[i - 1].y && p.y >= pts[i + 1].y && p.y >= pts[i - 2].y && p.y >= pts[i + 2].y;

    let score = 0;
    if (angle > 1.05) score += (angle - 1.05) * 1.1; // sharp cusp
    if (isLocalYMin || isLocalYMax) score += 0.65;
    if (avgSpeed > 0 && speeds[i] < avgSpeed * 0.55) score += 0.45;
    // Slight bonus when moving strictly rightward through the split
    if (vx1 > 0 && vx2 > 0) score += 0.25;
    // Prefer points near the midline/baseline zone rather than extreme ascender tops
    if (p.y >= minY + height * 0.2 && p.y <= maxY - height * 0.05) score += 0.2;

    if (score >= 1.25) {
      candidates.push({ idx: i, x: p.x, score });
    }
  }

  if (candidates.length === 0) return [];

  // Greedy non-max suppression enforcing minimum spacing between split characters (~0.52 * xHeight)
  const minSepX = xHeight * 0.52;
  candidates.sort((a, b) => b.score - a.score);
  const chosen: Array<{ idx: number; x: number }> = [];
  for (const c of candidates) {
    if (chosen.some(prev => Math.abs(prev.x - c.x) < minSepX)) continue;
    chosen.push({ idx: c.idx, x: c.x });
    if (chosen.length >= 4) break;
  }

  return chosen.sort((a, b) => a.idx - b.idx).map(c => c.idx);
}

/**
 * Produces sub-segmented strokes for the whole-row Viterbi DP lattice so connected
 * cursive strokes can be cleanly separated into individual letters while retaining
 * exact original chronological order and pen-lift pause metadata.
 */
export function splitConnectedStrokesForLattice(
  rowStrokes: Array<{ stroke: HandwritingStroke; orderIndex: number }>,
  row: RulingRowLike
): SubStrokeMeta[] {
  const xHeight = Math.max(12, row.base - row.mid);
  const out: SubStrokeMeta[] = [];

  // Sort chronologically to compute accurate pen-lift timing gaps
  const chrono = [...rowStrokes].sort((a, b) => a.orderIndex - b.orderIndex);
  let prevEndTime: number | undefined;

  for (const item of chrono) {
    const pts = item.stroke.points;
    const startT = pts[0]?.t;
    const penLiftBeforeMs =
      prevEndTime !== undefined && startT !== undefined && startT >= prevEndTime
        ? Math.min(30000, startT - prevEndTime)
        : 0;

    const splitIndices = detectMidStrokeSplitPoints(item.stroke, xHeight);
    if (splitIndices.length === 0) {
      out.push({
        stroke: item.stroke,
        originalOrderIndex: item.orderIndex,
        subPartIndex: 0,
        wasSplit: false,
        penLiftBeforeMs,
      });
    } else {
      const bounds = [0, ...splitIndices, pts.length - 1];
      for (let p = 0; p < bounds.length - 1; p++) {
        const s0 = bounds[p];
        const s1 = bounds[p + 1];
        const slicePts: HandwritingPoint[] = pts.slice(s0, s1 + 1);
        if (slicePts.length < 2) continue;
        out.push({
          stroke: {
            ...item.stroke,
            id: `${item.stroke.id}_sp${p}`,
            points: slicePts,
          },
          originalOrderIndex: item.orderIndex,
          subPartIndex: p,
          wasSplit: true,
          penLiftBeforeMs: p === 0 ? penLiftBeforeMs : 0,
        });
      }
    }

    const endT = pts[pts.length - 1]?.t;
    if (endT !== undefined) prevEndTime = endT;
  }

  return out;
}

/**
 * Band-constrained Dynamic Time Warping (DTW) similarity in [0, 1] between two
 * normalized 2D polylines (typically 32 points each). Tolerates non-linear drawing
 * speed and subtle curvature stretch without losing stroke shape identity.
 */
export function computePairwiseDtwSimilarity(
  a: ReadonlyArray<[number, number]>,
  b: ReadonlyArray<[number, number]>,
  band = DTW_BAND
): number {
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0) return 0.5;

  const INF = 1e9;
  const w = Math.max(band, Math.abs(n - m));
  const prev = new Float32Array(m + 1).fill(INF);
  const curr = new Float32Array(m + 1).fill(INF);
  prev[0] = 0;

  for (let i = 1; i <= n; i++) {
    curr.fill(INF);
    const jStart = Math.max(1, i - w);
    const jEnd = Math.min(m, i + w);
    const ax = a[i - 1][0];
    const ay = a[i - 1][1];
    for (let j = jStart; j <= jEnd; j++) {
      const dx = ax - b[j - 1][0];
      const dy = ay - b[j - 1][1];
      const cost = Math.hypot(dx, dy);
      const best = Math.min(prev[j], curr[j - 1], prev[j - 1]);
      curr[j] = cost + best;
    }
    prev.set(curr);
  }

  const avgDist = prev[m] / Math.max(1, Math.max(n, m));
  return clamp(1 - avgDist * 1.48, 0, 1);
}

/**
 * Extracts compact kinematic features (pen-lift gap, speed, pressure variance,
 * sharp corners, and loop closure ratio) from a character's strokes.
 */
export function extractKinematicFeatures(strokes: HandwritingStroke[]): KinematicFeatures {
  let cornerCount = 0;
  let speedSum = 0;
  let speedN = 0;
  let pSum = 0;
  let pSqSum = 0;
  let pN = 0;
  let minClosure = 1;
  let penLiftGapMs = 0;
  let prevEndT: number | undefined;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const s of strokes) {
    for (const pt of s.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }
  const diag = Math.max(10, Math.hypot(maxX - minX, maxY - minY));

  for (const s of strokes) {
    const pts = s.points;
    if (pts.length === 0) continue;
    const t0 = pts[0].t;
    if (prevEndT !== undefined && t0 !== undefined && t0 > prevEndT) {
      penLiftGapMs += t0 - prevEndT;
    }
    if (pts.length >= 2) {
      const start = pts[0];
      const end = pts[pts.length - 1];
      const dEnd = Math.hypot(end.x - start.x, end.y - start.y) / diag;
      const closure = clamp(1 - dEnd * 1.4, 0, 1);
      if (closure < minClosure) minClosure = closure;
    }
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.p !== undefined && p.p > 0) {
        pSum += p.p;
        pSqSum += p.p * p.p;
        pN++;
      }
      if (i > 0) {
        const prev = pts[i - 1];
        const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
        const dt = p.t !== undefined && prev.t !== undefined ? Math.max(2, p.t - prev.t) : 16;
        speedSum += dist / dt;
        speedN++;
      }
      if (i >= 2 && i < pts.length - 2) {
        const a = pts[i - 2];
        const b = pts[i + 2];
        const vx1 = p.x - a.x;
        const vy1 = p.y - a.y;
        const vx2 = b.x - p.x;
        const vy2 = b.y - p.y;
        const l1 = Math.hypot(vx1, vy1);
        const l2 = Math.hypot(vx2, vy2);
        if (l1 > diag * 0.08 && l2 > diag * 0.08) {
          const cos = clamp((vx1 * vx2 + vy1 * vy2) / (l1 * l2), -1, 1);
          if (Math.acos(cos) > 1.25) cornerCount++;
        }
      }
    }
    const tEnd = pts[pts.length - 1].t;
    if (tEnd !== undefined) prevEndT = tEnd;
  }

  const pMean = pN > 0 ? pSum / pN : 0;
  const pressureVariance = pN > 1 ? Math.max(0, pSqSum / pN - pMean * pMean) : 0;

  return {
    penLiftGapMs,
    avgSpeed: speedN > 0 ? speedSum / speedN : 0,
    pressureVariance,
    cornerCount,
    loopClosureRatio: strokes.length > 0 ? Math.max(0, minClosure) : 0,
  };
}
