/**
 * Pure algorithmic, zero-cloud-AI handwriting geometry, stroke-phase topology,
 * and character separation utilities (v2):
 *   1. Slant (shear) estimation & deskewing for italic / tilted block writing.
 *   2. Sub-stroke over-segmentation v2 (valley/cusp/ligature/velocity-dip splitting)
 *      plus rasterized vertical-ink valley split discovery for touching letters
 *      ("rn" vs "m", "cl" vs "d", "vv" vs "w", "li" vs "h", "at", "er", "in").
 *   3. Structural topology features (20-dim vector):
 *        - Directional openings (right, top, bottom, left)
 *        - Stem bias, ink centroids, upper/lower loop pockets, midline crossings
 *        - Top/mid/baseline horizontal bar energies
 *        - Crossing-number endpoints & T/X junctions (c vs e vs o, l vs t vs x vs k)
 *        - Left-right & top-bottom symmetry, vertical crossing count,
 *          baseline/capline footprints, top-vs-bottom ink balance
 *   4. Raw chronological stroke-phase trajectory analyzer:
 *        - Closure ratio, vertical monotonicity, X/Y direction reversals,
 *          signed turning curvature, true segment-intersection loop/X crossing & Y-height
 *   5. Continuous relative-height case prior for identical-shape pairs
 *      (c/C, o/O, s/S, v/V, w/W, x/X, z/Z, p/P, k/K).
 */
import { HandwritingPoint, HandwritingStroke } from './handwritingStorage';

export interface TopologyFeatures {
  /** Normalized opening energy toward the right (high for c, e; low for o, a, d) */
  openRight: number;
  /** Normalized opening energy toward the top (high for u, v, w, y; low for n, o, a) */
  openTop: number;
  /** Normalized opening energy toward the bottom (high for n, h, m, r; low for u, o, a) */
  openBottom: number;
  /** Normalized opening energy toward the left (high for J, z, 3-like; low for b, p, c) */
  openLeft: number;
  /** Fraction of ink in left half minus right half (>0 for b/p/f/k/r, <0 for d/q/a/j) */
  stemBias: number;
  /** Vertical centroid of ink inside normalized grid (0=top, 1=bottom) */
  inkCentroidY: number;
  /** Horizontal centroid of ink inside normalized grid (0=left, 1=right) */
  inkCentroidX: number;
  /** Upper-half enclosed loop indicator (strong for e, P, B, R, A) */
  upperLoopRatio: number;
  /** Lower-half enclosed loop indicator (strong for a, b, d, g, p, q) */
  lowerLoopRatio: number;
  /** Number of midline horizontal ink crossings (1: i/l/c, 2: o/n/u/a, 3: m/w/rn) */
  midCrossings: number;
  /** Horizontal stroke energy near middle-upper zone (t, f, e, H, A, E, F) */
  midBarEnergy: number;
  /** Horizontal stroke energy near bottom baseline (L, E, Z, z) */
  baseBarEnergy: number;
  /** Horizontal stroke energy near top line (T, F, E, Z, I) */
  topBarEnergy: number;
  /** Enclosed hole count from raw raster */
  holes: number;
  /** Aspect ratio (w / h) */
  aspectRatio: number;
  /** Left-right mirror correlation (0..1; high for o/O/H/M/W/A/T/U/V/X/I) */
  verticalSymmetry: number;
  /** Top-bottom mirror correlation (0..1; high for o/O/c/C/x/X/s/S/z/Z/H/I) */
  horizontalSymmetry: number;
  /** Estimated skeleton endpoint count via 8-neighbor crossing number */
  endpointCount: number;
  /** Estimated right-facing endpoints (high for c, E, F, L, z) */
  rightEndpointCount: number;
  /** Estimated T/X junction count via 8-neighbor crossing number */
  junctionCount: number;
  /** Average vertical crossings along interior columns (high for E/B/S/z/g) */
  maxVertCrossings: number;
  /** Horizontal ink span along bottom 22% band normalized by grid width */
  baselineFootprintRatio: number;
  /** Horizontal ink span along top 22% band normalized by grid width */
  caplineFootprintRatio: number;
  /** Upper 42% ink minus lower 42% ink normalized (-1..+1) */
  topBottomInkDiff: number;
}

export interface StrokePathGeometry {
  /** Straight-line distance(start,end) / arc length for primary stroke (0=closed loop, 1=straight) */
  primaryClosureRatio: number;
  /** Total arc length divided by bounding box diagonal */
  normalizedArcLength: number;
  /** Direction reversals along X axis (high for s, z, e, B, g) */
  horizontalReversals: number;
  /** Direction reversals along Y axis (2 for n/u, 3-4 for m/w/M/W) */
  verticalReversals: number;
  /** Net signed turning angle (radians; positive CCW like c/o/a/d, negative CW like b/p/r) */
  signedCurvatureNet: number;
  /** True when any two non-adjacent stroke segments intersect (x, t, f, H, A, e, a, o, b, d, p, q) */
  hasLoopCrossing: boolean;
  /** Normalized Y position (0=top, 1=bottom) of primary intersection, or -1 if none */
  crossingCenterY: number;
  /** Fraction of segments aligned near vertical (high for l, i, I, t, f, h) */
  verticalSegmentRatio: number;
  /** Fraction of segments aligned near horizontal (high for E, F, L, T, H, Z, z) */
  horizontalSegmentRatio: number;
  /** True when primary stroke is largely straight downward top->bottom (l, i, I, t stem) */
  isDominantDownStem: boolean;
}

const SAME_SHAPE_LOWER = new Set('ckopsuvwxz'.split(''));
const SAME_SHAPE_UPPER = new Set('CKOPSUVWXZ'.split(''));

/**
 * Estimates dominant horizontal slant dx/dy from near-vertical segments in a row.
 * Returns shear slope `m` where deskewed X = x - m * (y - refY), clamped safely.
 */
export function estimateRowSlant(strokes: HandwritingStroke[]): number {
  let sumWeight = 0;
  let sumSlope = 0;

  for (const s of strokes) {
    if (s.tool === 'marker' || s.points.length < 2) continue;
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1];
      const b = s.points[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 3.5) continue;
      const absDy = Math.abs(dy);
      const absDx = Math.abs(dx);
      if (absDy < len * 0.65 || absDx > absDy * 0.58) continue;
      const slope = dy > 0 ? dx / dy : -dx / -dy;
      const clamped = Math.max(-0.55, Math.min(0.55, slope));
      const w = len * (absDy / len);
      sumSlope += clamped * w;
      sumWeight += w;
    }
  }

  if (sumWeight < 18) return 0;
  const raw = sumSlope / sumWeight;
  if (Math.abs(raw) < 0.065) return 0;
  return Math.max(-0.36, Math.min(0.36, raw));
}

/**
 * Applies horizontal inverse shear around a baseline Y coordinate (returns new stroke array).
 */
export function deskewStrokesX(
  strokes: HandwritingStroke[],
  slantSlope: number,
  refY: number
): HandwritingStroke[] {
  if (Math.abs(slantSlope) < 0.04) return strokes;
  return strokes.map(s => {
    if (s.tool === 'marker' || s.points.length === 0) return s;
    const pts: HandwritingPoint[] = s.points.map(p => ({
      ...p,
      x: p.x - slantSlope * (p.y - refY),
    }));
    return { ...s, points: pts };
  });
}

/**
 * Splits a single connected stroke ONLY at unmistakable inter-letter boundaries:
 *   - deep bottom valleys moving left-to-right near baseline
 *   - sharp upward-turning cusps / ligature hooks
 *   - long near-horizontal ligature bridges between arches
 *   - upper-arch trough retraces ("rn" vs "m", "vv" vs "w", "cl" vs "d")
 *   - optional velocity-dip confirmation when timestamps are available
 */
export function splitConnectedStrokeIfNeeded(
  stroke: HandwritingStroke,
  xHeight: number,
  baseY: number,
  midY: number
): HandwritingStroke[] {
  const pts = stroke.points;
  if (stroke.tool === 'marker' || pts.length < 10) return [stroke];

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

  // Never split normal single-letter strokes (including wide 'm' or 'w' unless clearly multi-letter wide)
  if (width < xHeight * 1.44 || height < xHeight * 0.34) {
    return [stroke];
  }

  // Smooth points lightly to ignore micro jitter
  const smooth: Array<{ x: number; y: number; t?: number }> = pts.map((p, i) => {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    return {
      x: prev.x * 0.25 + p.x * 0.5 + next.x * 0.25,
      y: prev.y * 0.25 + p.y * 0.5 + next.y * 0.25,
      t: p.t,
    };
  });

  // Compute median segment speed (if timestamps exist) to detect natural pen pause/slow-down corners
  const speeds: number[] = [];
  for (let i = 1; i < smooth.length; i++) {
    const t0 = smooth[i - 1].t;
    const t1 = smooth[i].t;
    if (typeof t0 === 'number' && typeof t1 === 'number' && t1 > t0) {
      speeds.push(Math.hypot(smooth[i].x - smooth[i - 1].x, smooth[i].y - smooth[i - 1].y) / (t1 - t0));
    }
  }
  speeds.sort((a, b) => a - b);
  const medianSpeed = speeds.length >= 6 ? speeds[Math.floor(speeds.length * 0.5)] : 0;

  const minSplitX = minX + xHeight * 0.33;
  const maxSplitX = maxX - xHeight * 0.33;
  const rawSplits: Array<{ idx: number; score: number }> = [];

  for (let i = 3; i < smooth.length - 3; i++) {
    const p = smooth[i];
    if (p.x < minSplitX || p.x > maxSplitX) continue;
    const pPrev = smooth[i - 2];
    const pNext = smooth[i + 2];

    const v1x = p.x - pPrev.x;
    const v1y = p.y - pPrev.y;
    const v2x = pNext.x - p.x;
    const v2y = pNext.y - p.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 2 || l2 < 2) continue;

    // 1. Sharp direction reversal (cusp / retrace)
    const cosAng = (v1x * v2x + v1y * v2y) / (l1 * l2);
    const isSharpCusp = cosAng < 0.24;

    // 2. Local Y maximum (bottom valley) moving left-to-right near baseline
    const isBottomValley =
      p.y >= pPrev.y - 0.5 &&
      p.y >= pNext.y - 0.5 &&
      p.y >= midY + xHeight * 0.56 &&
      p.y <= baseY + xHeight * 0.28 &&
      pNext.x - pPrev.x > 0;

    // 3. Long nearly-horizontal rightward bridge in middle/lower zone
    const isLigatureBridge =
      v1x > xHeight * 0.095 &&
      Math.abs(v1y) < v1x * 0.48 &&
      p.y >= midY + xHeight * 0.32 &&
      p.y <= baseY + xHeight * 0.2 &&
      p.x > minSplitX + xHeight * 0.05;

    // 4. Upper-arch trough / downward-to-rightward pivot (r-to-n or v-to-v seam)
    const isUpperSeam =
      p.y >= midY - xHeight * 0.12 &&
      p.y <= midY + xHeight * 0.48 &&
      v1y > xHeight * 0.04 &&
      v2x > xHeight * 0.06 &&
      cosAng < 0.45;

    // 5. Pen velocity dip bonus when writing slowed down sharply at an inter-letter corner
    let speedBonus = 0;
    if (medianSpeed > 0) {
      const t0 = smooth[i - 1].t;
      const t1 = smooth[i + 1].t;
      if (typeof t0 === 'number' && typeof t1 === 'number' && t1 > t0) {
        const localSpd = Math.hypot(smooth[i + 1].x - smooth[i - 1].x, smooth[i + 1].y - smooth[i - 1].y) / (t1 - t0);
        if (localSpd < medianSpeed * 0.55) speedBonus = 0.2;
      }
    }

    if (isBottomValley || isSharpCusp || isLigatureBridge || isUpperSeam) {
      let score = speedBonus;
      if (isBottomValley) score += 0.56;
      if (isSharpCusp) score += (0.52 - cosAng) * 0.65;
      if (isLigatureBridge) score += 0.36;
      if (isUpperSeam) score += 0.32;
      rawSplits.push({ idx: i, score });
    }
  }

  if (rawSplits.length === 0) return [stroke];

  // Pick up to 2 (or 3 for very wide >=2.4*xHeight connected words) well-separated split indices
  const maxSplits = width >= xHeight * 2.4 ? 3 : 2;
  rawSplits.sort((a, b) => b.score - a.score);
  const chosen: number[] = [];
  for (const cand of rawSplits) {
    if (cand.score < 0.55) continue;
    const cx = smooth[cand.idx].x;
    const tooClose = chosen.some(existingIdx => Math.abs(smooth[existingIdx].x - cx) < xHeight * 0.42);
    if (!tooClose) {
      chosen.push(cand.idx);
      if (chosen.length >= maxSplits) break;
    }
  }
  if (chosen.length === 0) return [stroke];

  chosen.sort((a, b) => a - b);
  const segments: HandwritingStroke[] = [];
  let start = 0;
  for (const idx of chosen) {
    const part = pts.slice(start, idx + 1);
    if (part.length >= 2) {
      segments.push({ ...stroke, points: part });
    }
    start = idx;
  }
  const tail = pts.slice(start);
  if (tail.length >= 2) {
    segments.push({ ...stroke, points: tail });
  }

  return segments.length >= 2 ? segments : [stroke];
}

/**
 * Discovers vertical pixel-valley split columns inside a rasterized row image buffer
 * between xStart and xEnd. Useful for lightly touching multi-stroke clusters ("rn"/"m", "cl"/"d").
 * Returns normalized fraction ratios (0..1) inside [xStart, xEnd] where ink density dips cleanly.
 */
export function findInkValleySplitXs(
  colInk: Float32Array,
  pixels: Float32Array,
  imgW: number,
  imgH: number,
  bufMinX: number,
  scaleX: number,
  xStart: number,
  xEnd: number,
  minSpacingPx: number
): number[] {
  const c0 = Math.max(2, Math.min(imgW - 3, Math.floor(1 + (xStart - bufMinX) * scaleX)));
  const c1 = Math.max(c0 + 4, Math.min(imgW - 3, Math.ceil(1 + (xEnd - bufMinX) * scaleX)));
  const span = c1 - c0;
  if (span < 8) return [];

  // Score each column by vertical ink mass (sum over rows) + midline crossing penalty
  const colMass = new Float32Array(span);
  for (let i = 0; i < span; i++) {
    const c = c0 + i;
    let sum = 0;
    for (let y = 0; y < imgH; y++) {
      sum += pixels[y * imgW + c];
    }
    colMass[i] = sum;
  }

  const candidates: Array<{ worldX: number; mass: number }> = [];
  const margin = Math.max(2, Math.floor(span * 0.2));
  let maxMass = 0.01;
  for (let i = 0; i < span; i++) {
    if (colMass[i] > maxMass) maxMass = colMass[i];
  }

  for (let i = margin; i < span - margin; i++) {
    const m = colMass[i];
    if (m <= colMass[i - 1] && m <= colMass[i + 1] && m < maxMass * 0.34) {
      const c = c0 + i;
      if (colInk[c] < 0.72 || m < maxMass * 0.22) {
        const worldX = bufMinX + (c - 1) / Math.max(0.01, scaleX);
        candidates.push({ worldX, mass: m });
      }
    }
  }

  candidates.sort((a, b) => a.mass - b.mass);
  const picked: number[] = [];
  for (const cand of candidates) {
    if (picked.every(px => Math.abs(px - cand.worldX) >= minSpacingPx)) {
      picked.push(cand.worldX);
      if (picked.length >= 2) break;
    }
  }
  return picked.sort((a, b) => a - b);
}

/** Fast 2D segment intersection check for stroke-phase loop / X-crossing detection */
function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): { hit: boolean; y: number } {
  const denom = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(denom) < 1e-5) return { hit: false, y: -1 };
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / denom;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { hit: true, y: ay + t * (by - ay) };
  }
  return { hit: false, y: -1 };
}

/**
 * Analyzes raw chronological stroke polylines for geometric phase cues:
 * closure, direction reversals, curvature sign, and real segment intersections.
 */
export function extractStrokePathGeometry(strokes: HandwritingStroke[]): StrokePathGeometry {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const valid = strokes.filter(s => s.tool !== 'marker' && s.points.length >= 2);
  if (valid.length === 0) {
    return {
      primaryClosureRatio: 1,
      normalizedArcLength: 1,
      horizontalReversals: 0,
      verticalReversals: 0,
      signedCurvatureNet: 0,
      hasLoopCrossing: false,
      crossingCenterY: -1,
      verticalSegmentRatio: 0,
      horizontalSegmentRatio: 0,
      isDominantDownStem: false,
    };
  }

  for (const s of valid) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const diag = Math.hypot(bw, bh);

  let totalArc = 0;
  let vLen = 0;
  let hLen = 0;
  let horizRev = 0;
  let vertRev = 0;
  let signedTurn = 0;
  let primaryClosure = 1;
  let primaryArc = 0;
  let primaryDownStem = false;

  // Downsampled segments for fast O(S^2) crossing detection
  const segs: Array<{ sIdx: number; pIdx: number; ax: number; ay: number; bx: number; by: number }> = [];

  for (let sIdx = 0; sIdx < valid.length; sIdx++) {
    const pts = valid[sIdx].points;
    let arc = 0;
    let prevDxSign = 0;
    let prevDySign = 0;
    let prevAng: number | null = null;

    const stride = Math.max(1, Math.floor(pts.length / 18));
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.8) continue;
      arc += len;
      totalArc += len;
      if (Math.abs(dy) > Math.abs(dx) * 1.45) vLen += len;
      else if (Math.abs(dx) > Math.abs(dy) * 1.45) hLen += len;

      if (len >= Math.max(2, diag * 0.04)) {
        const dxSign = dx > 0.6 ? 1 : dx < -0.6 ? -1 : 0;
        const dySign = dy > 0.6 ? 1 : dy < -0.6 ? -1 : 0;
        if (dxSign !== 0) {
          if (prevDxSign !== 0 && dxSign !== prevDxSign) horizRev++;
          prevDxSign = dxSign;
        }
        if (dySign !== 0) {
          if (prevDySign !== 0 && dySign !== prevDySign) vertRev++;
          prevDySign = dySign;
        }
        const ang = Math.atan2(dy, dx);
        if (prevAng !== null) {
          let diff = ang - prevAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          signedTurn += diff;
        }
        prevAng = ang;
      }
    }

    // Add decimated segments for crossing check
    let prevP = pts[0];
    let pStep = 0;
    for (let i = stride; i < pts.length; i += stride) {
      const curP = pts[i];
      segs.push({ sIdx, pIdx: pStep++, ax: prevP.x, ay: prevP.y, bx: curP.x, by: curP.y });
      prevP = curP;
    }
    if (prevP !== pts[pts.length - 1]) {
      const last = pts[pts.length - 1];
      segs.push({ sIdx, pIdx: pStep++, ax: prevP.x, ay: prevP.y, bx: last.x, by: last.y });
    }

    if (arc > primaryArc) {
      primaryArc = arc;
      const start = pts[0];
      const end = pts[pts.length - 1];
      const endDist = Math.hypot(end.x - start.x, end.y - start.y);
      primaryClosure = arc > 1 ? Math.min(1, endDist / arc) : 1;
      const dyNet = end.y - start.y;
      const dxNet = Math.abs(end.x - start.x);
      primaryDownStem = dyNet > bh * 0.65 && dxNet < bw * 0.45 && primaryClosure > 0.72;
    }
  }

  let hasLoopCrossing = false;
  let crossingYAcc = 0;
  let crossingCnt = 0;
  const maxSegs = Math.min(segs.length, 40);
  for (let i = 0; i < maxSegs; i++) {
    const a = segs[i];
    for (let j = i + 1; j < maxSegs; j++) {
      const b = segs[j];
      // Skip adjacent segments inside the same stroke
      if (a.sIdx === b.sIdx && Math.abs(a.pIdx - b.pIdx) <= 2) continue;
      const res = segmentsIntersect(a.ax, a.ay, a.bx, a.by, b.ax, b.ay, b.bx, b.by);
      if (res.hit) {
        hasLoopCrossing = true;
        crossingYAcc += (res.y - minY) / bh;
        crossingCnt++;
      }
    }
  }

  const invTotal = totalArc > 0.5 ? 1 / totalArc : 0;
  return {
    primaryClosureRatio: primaryClosure,
    normalizedArcLength: diag > 1 ? Math.min(6, totalArc / diag) : 1,
    horizontalReversals: horizRev,
    verticalReversals: vertRev,
    signedCurvatureNet: Math.max(-10, Math.min(10, signedTurn)),
    hasLoopCrossing,
    crossingCenterY: crossingCnt > 0 ? crossingYAcc / crossingCnt : -1,
    verticalSegmentRatio: vLen * invTotal,
    horizontalSegmentRatio: hLen * invTotal,
    isDominantDownStem: primaryDownStem,
  };
}

/**
 * Extracts crisp structural topology features (including endpoints, junctions, symmetry,
 * vertical crossings, and footprints) from a GRID x GRID normalized aspect-preserving image.
 */
export function extractTopologyFeatures(
  rawGrid: Float32Array,
  gridSize: number,
  holes: number,
  aspectRatio: number
): TopologyFeatures {
  const N = gridSize;
  let totalInk = 0;
  let sumX = 0;
  let sumY = 0;
  let leftInk = 0;
  let rightInk = 0;
  let upperInk = 0;
  let lowerInk = 0;

  let midCrossingsAcc = 0;
  let midRowsSampled = 0;
  const rStart = Math.floor(N * 0.4);
  const rEnd = Math.min(N - 1, Math.ceil(N * 0.65));

  let symVMatch = 0;
  let symVUnion = 0;
  let symHMatch = 0;
  let symHUnion = 0;

  const upperCutY = Math.floor(N * 0.42);
  const lowerCutY = Math.ceil(N * 0.58);

  for (let y = 0; y < N; y++) {
    const ny = y / (N - 1);
    const my = N - 1 - y;
    for (let x = 0; x < N; x++) {
      const v = rawGrid[y * N + x];
      const on = v > 0.24;
      const mx = N - 1 - x;

      // Mirror symmetry accumulation
      if (x < N / 2) {
        const mv = rawGrid[y * N + mx] > 0.24;
        if (on || mv) {
          symVUnion++;
          if (on && mv) symVMatch++;
        }
      }
      if (y < N / 2) {
        const mv = rawGrid[my * N + x] > 0.24;
        if (on || mv) {
          symHUnion++;
          if (on && mv) symHMatch++;
        }
      }

      if (v <= 0.12) continue;
      totalInk += v;
      const nx = x / (N - 1);
      sumX += nx * v;
      sumY += ny * v;
      if (nx < 0.46) leftInk += v;
      else if (nx > 0.54) rightInk += v;
      if (y <= upperCutY) upperInk += v;
      else if (y >= lowerCutY) lowerInk += v;
    }

    if (y >= rStart && y <= rEnd) {
      let runs = 0;
      let inInk = false;
      for (let x = 0; x < N; x++) {
        const hit = rawGrid[y * N + x] > 0.25;
        if (hit && !inInk) {
          runs++;
          inInk = true;
        } else if (!hit) {
          inInk = false;
        }
      }
      midCrossingsAcc += runs;
      midRowsSampled++;
    }
  }

  const invTotal = totalInk > 0.01 ? 1 / totalInk : 0;
  const inkCentroidX = totalInk > 0.01 ? sumX * invTotal : 0.5;
  const inkCentroidY = totalInk > 0.01 ? sumY * invTotal : 0.5;
  const stemBias = totalInk > 0.01 ? (leftInk - rightInk) * invTotal : 0;
  const topBottomInkDiff = totalInk > 0.01 ? (upperInk - lowerInk) * invTotal : 0;
  const midCrossings = midRowsSampled > 0 ? midCrossingsAcc / midRowsSampled : 1;
  const verticalSymmetry = symVUnion > 0 ? symVMatch / symVUnion : 0;
  const horizontalSymmetry = symHUnion > 0 ? symHMatch / symHUnion : 0;

  // Vertical crossings across interior columns (detects E/B/S/z/g 3-stroke vertical stacks)
  let maxVertCrossings = 0;
  for (let x = Math.floor(N * 0.26); x <= Math.ceil(N * 0.74); x++) {
    let runs = 0;
    let inInk = false;
    for (let y = 0; y < N; y++) {
      const hit = rawGrid[y * N + x] > 0.25;
      if (hit && !inInk) {
        runs++;
        inInk = true;
      } else if (!hit) {
        inInk = false;
      }
    }
    if (runs > maxVertCrossings) maxVertCrossings = runs;
  }

  // Horizontal footprint width in capline (top 22%) and baseline (bottom 22%) zones
  const bandFootprint = (y0: number, y1: number): number => {
    let minX = N;
    let maxX = -1;
    for (let y = y0; y <= y1; y++) {
      for (let x = 0; x < N; x++) {
        if (rawGrid[y * N + x] > 0.25) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
    return maxX >= minX ? (maxX - minX + 1) / N : 0;
  };
  const caplineFootprintRatio = bandFootprint(0, Math.floor(N * 0.22));
  const baselineFootprintRatio = bandFootprint(Math.floor(N * 0.78), N - 1);

  // Fast 8-neighbor Rutovitz crossing number on binarized ink to estimate endpoints & junctions
  const bin = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) {
    bin[i] = rawGrid[i] > 0.28 ? 1 : 0;
  }
  let endpointCount = 0;
  let rightEndpointCount = 0;
  let junctionCount = 0;
  const ringDx = [0, 1, 1, 1, 0, -1, -1, -1];
  const ringDy = [-1, -1, 0, 1, 1, 1, 0, -1];

  for (let y = 1; y < N - 1; y++) {
    for (let x = 1; x < N - 1; x++) {
      if (!bin[y * N + x]) continue;
      let transitions = 0;
      let neighbors = 0;
      for (let k = 0; k < 8; k++) {
        const cur = bin[(y + ringDy[k]) * N + (x + ringDx[k])];
        const nxt = bin[(y + ringDy[(k + 1) & 7]) * N + (x + ringDx[(k + 1) & 7])];
        neighbors += cur;
        if (cur === 0 && nxt === 1) transitions++;
      }
      if (neighbors === 1 || (neighbors === 2 && transitions === 1 && (bin[(y - 1) * N + x] + bin[(y + 1) * N + x] + bin[y * N + x - 1] + bin[y * N + x + 1]) <= 1)) {
        endpointCount++;
        if (x > N * 0.56) rightEndpointCount++;
      } else if (transitions >= 3 && neighbors >= 3) {
        junctionCount++;
      }
    }
  }
  // Dampen thick-stroke inflation slightly
  const effEndpoints = Math.min(8, Math.round(endpointCount * 0.55));
  const effRightEndpoints = Math.min(5, Math.round(rightEndpointCount * 0.55));
  const effJunctions = Math.min(6, Math.round(junctionCount * 0.45));

  // Directional opening rays from center
  const rayBlocked = (y0: number, y1: number, x0: number, x1: number): number => {
    let blockedRows = 0;
    let totalLines = 0;
    for (let y = y0; y <= y1; y++) {
      totalLines++;
      for (let x = x0; x <= x1; x++) {
        if (rawGrid[y * N + x] > 0.28) {
          blockedRows++;
          break;
        }
      }
    }
    return totalLines > 0 ? 1 - blockedRows / totalLines : 0;
  };

  const rayBlockedVertical = (x0: number, x1: number, y0: number, y1: number): number => {
    let openCols = 0;
    let totalCols = 0;
    for (let x = x0; x <= x1; x++) {
      totalCols++;
      let hit = false;
      for (let y = y0; y <= y1; y++) {
        if (rawGrid[y * N + x] > 0.28) {
          hit = true;
          break;
        }
      }
      if (!hit) openCols++;
    }
    return totalCols > 0 ? openCols / totalCols : 0;
  };

  const yMidTop = Math.floor(N * 0.28);
  const yMidBot = Math.floor(N * 0.72);
  const xMidLeft = Math.floor(N * 0.3);
  const xMidRight = Math.floor(N * 0.7);
  const cx = Math.floor(N * 0.5);
  const cy = Math.floor(N * 0.5);

  const openRight = rayBlocked(yMidTop, yMidBot, cx + 1, N - 1);
  const openLeft = rayBlocked(yMidTop, yMidBot, 0, cx - 1);
  const openTop = rayBlockedVertical(xMidLeft, xMidRight, 0, cy - 1);
  const openBottom = rayBlockedVertical(xMidLeft, xMidRight, cy + 1, N - 1);

  const bandDensity = (yStart: number, yEnd: number): number => {
    let maxRowCoverage = 0;
    for (let y = yStart; y <= yEnd; y++) {
      let covered = 0;
      for (let x = 0; x < N; x++) {
        if (rawGrid[y * N + x] > 0.25) covered++;
      }
      const frac = covered / N;
      if (frac > maxRowCoverage) maxRowCoverage = frac;
    }
    return maxRowCoverage;
  };

  const topBarEnergy = bandDensity(0, Math.floor(N * 0.24));
  const midBarEnergy = bandDensity(Math.floor(N * 0.36), Math.floor(N * 0.62));
  const baseBarEnergy = bandDensity(Math.floor(N * 0.76), N - 1);

  const pocketScore = (yMin: number, yMax: number): number => {
    let enclosed = 0;
    let total = 0;
    for (let y = yMin; y <= yMax; y++) {
      let firstX = -1;
      let lastX = -1;
      for (let x = 0; x < N; x++) {
        if (rawGrid[y * N + x] > 0.25) {
          if (firstX < 0) firstX = x;
          lastX = x;
        }
      }
      if (firstX < 0 || lastX - firstX < 3) continue;
      for (let x = firstX + 1; x < lastX; x++) {
        if (rawGrid[y * N + x] <= 0.14) {
          total++;
          let up = false;
          let down = false;
          for (let yy = y - 1; yy >= Math.max(0, yMin - 3); yy--) {
            if (rawGrid[yy * N + x] > 0.25) {
              up = true;
              break;
            }
          }
          for (let yy = y + 1; yy <= Math.min(N - 1, yMax + 3); yy++) {
            if (rawGrid[yy * N + x] > 0.25) {
              down = true;
              break;
            }
          }
          if (up && down) enclosed++;
        }
      }
    }
    return total > 0 ? Math.min(1, enclosed / Math.max(6, N * 0.8)) : 0;
  };

  const upperLoopRatio = pocketScore(Math.floor(N * 0.14), Math.floor(N * 0.48));
  const lowerLoopRatio = pocketScore(Math.floor(N * 0.48), Math.floor(N * 0.86));

  return {
    openRight,
    openTop,
    openBottom,
    openLeft,
    stemBias,
    inkCentroidY,
    inkCentroidX,
    upperLoopRatio,
    lowerLoopRatio,
    midCrossings,
    midBarEnergy,
    baseBarEnergy,
    topBarEnergy,
    holes,
    aspectRatio,
    verticalSymmetry,
    horizontalSymmetry,
    endpointCount: effEndpoints,
    rightEndpointCount: effRightEndpoints,
    junctionCount: effJunctions,
    maxVertCrossings,
    baselineFootprintRatio,
    caplineFootprintRatio,
    topBottomInkDiff,
  };
}

/**
 * Compact 20-dim topology & geometric vector for feeding directly into the local neural classifier.
 * Indices 0..11 remain backwards-compatible with v1.
 */
export function topologyToFeatureArray(t: TopologyFeatures): number[] {
  return [
    t.openRight,
    t.openTop,
    t.openBottom,
    t.openLeft,
    t.stemBias,
    t.inkCentroidY,
    t.upperLoopRatio,
    t.lowerLoopRatio,
    Math.min(1, t.midCrossings / 3.5),
    t.midBarEnergy,
    t.baseBarEnergy,
    t.topBarEnergy,
    // v2 expanded geometric descriptors
    t.verticalSymmetry,
    t.horizontalSymmetry,
    Math.min(1, t.endpointCount / 6),
    Math.min(1, t.junctionCount / 4),
    Math.min(1, t.maxVertCrossings / 4),
    t.baselineFootprintRatio,
    t.caplineFootprintRatio,
    t.topBottomInkDiff,
  ];
}

/**
 * Computes targeted structural topology score adjustment in [-0.24, +0.22]
 * to crisply separate confusable English letter pairs:
 *   c/e/o, a/o/u/n, i/l/j/t/f, m/n/w/v/r, b/d/p/q/h, s/z/x/k, E/F/L/T/H/A/B/P/R
 */
export function scoreTopologyForChar(char: string, t: TopologyFeatures): number {
  let delta = 0;

  // 1. c vs e vs o
  if (char === 'c' || char === 'C') {
    if (t.openRight >= 0.35) delta += 0.09;
    else if (t.openRight < 0.1 && t.holes >= 1) delta -= 0.15;
    if (t.upperLoopRatio > 0.32 && t.midBarEnergy > 0.42) delta -= 0.1;
    if (t.horizontalSymmetry >= 0.45 && t.openRight >= 0.25) delta += 0.025;
  } else if (char === 'e') {
    if (t.upperLoopRatio >= 0.14 || t.midBarEnergy >= 0.38) delta += 0.08;
    if (t.openRight >= 0.12 && t.holes === 0 && t.midBarEnergy < 0.28) delta -= 0.085;
    if (t.holes >= 1 && t.openRight < 0.08 && t.lowerLoopRatio > t.upperLoopRatio + 0.16) delta -= 0.065;
    if (t.maxVertCrossings >= 3) delta += 0.03;
  } else if (char === 'o' || char === 'O') {
    if (t.holes >= 1 && t.openRight < 0.22 && t.openTop < 0.22) delta += 0.09;
    else if (t.openRight >= 0.45) delta -= 0.13;
    else if (t.openTop >= 0.48) delta -= 0.13;
    if (t.verticalSymmetry >= 0.45 && t.horizontalSymmetry >= 0.45) delta += 0.03;
  }

  // 2. a vs o vs u vs n
  if (char === 'u' || char === 'U') {
    if (t.openTop >= 0.32 && t.openBottom < 0.24) delta += 0.095;
    else if (t.holes >= 1) delta -= 0.095;
    if (t.openBottom >= 0.42 && t.openTop < 0.22) delta -= 0.12;
  } else if (char === 'n') {
    if (t.openBottom >= 0.3 && t.openTop < 0.26) delta += 0.09;
    else if (t.openTop >= 0.42 && t.openBottom < 0.2) delta -= 0.13;
    if (t.midCrossings >= 2.65 && t.aspectRatio >= 1.1) delta -= 0.085;
  } else if (char === 'a') {
    if (t.lowerLoopRatio >= 0.12 || t.holes >= 1) delta += 0.05;
    if (t.openTop >= 0.42 && t.holes === 0) delta -= 0.075;
    if (t.stemBias < -0.04) delta += 0.045;
  }

  // 3. m vs n vs w vs v vs r
  if (char === 'm' || char === 'M') {
    if (t.midCrossings >= 2.4 && t.aspectRatio >= 0.92) delta += 0.09;
    else if (t.midCrossings < 1.85 && t.aspectRatio < 0.78) delta -= 0.13;
    if (char === 'm' && t.openBottom >= 0.22) delta += 0.03;
  } else if (char === 'w' || char === 'W') {
    if (t.midCrossings >= 2.4 && t.aspectRatio >= 0.9) delta += 0.08;
    else if (t.aspectRatio < 0.78) delta -= 0.13;
    if (t.openTop >= 0.2) delta += 0.03;
    if (t.caplineFootprintRatio > t.baselineFootprintRatio + 0.08) delta += 0.025;
  } else if (char === 'v' || char === 'V') {
    if (t.openTop >= 0.34 && t.midCrossings <= 2.35 && t.aspectRatio < 1.15) delta += 0.06;
    if (t.caplineFootprintRatio > t.baselineFootprintRatio + 0.16) delta += 0.03;
  } else if (char === 'r') {
    if (t.stemBias > 0.1 && t.topBottomInkDiff > 0.05 && t.openBottom >= 0.22) delta += 0.05;
  }

  // 4. b/p vs d/q stem-side + vertical mass separation
  if (char === 'b' || char === 'p') {
    if (t.stemBias > 0.06) delta += 0.06;
    else if (t.stemBias < -0.14) delta -= 0.085;
    if (char === 'p' && t.topBottomInkDiff > 0.08) delta += 0.025;
    if (char === 'b' && t.topBottomInkDiff < -0.04) delta += 0.025;
  } else if (char === 'd' || char === 'q') {
    if (t.stemBias < -0.04) delta += 0.06;
    else if (t.stemBias > 0.16) delta -= 0.085;
    if (char === 'q' && t.topBottomInkDiff > 0.08) delta += 0.025;
    if (char === 'd' && t.topBottomInkDiff < -0.04) delta += 0.025;
  } else if (char === 'h') {
    if (t.stemBias > 0.06 && t.openBottom >= 0.24 && t.holes === 0) delta += 0.045;
  }

  // 5. Horizontal bar & stack letters (E / F / L / T / H / Z / s / x / A)
  if (char === 'E') {
    if (t.topBarEnergy >= 0.35 && t.baseBarEnergy >= 0.35) delta += 0.06;
    if (t.maxVertCrossings >= 3) delta += 0.035;
  } else if (char === 'F') {
    if (t.topBarEnergy >= 0.35 && t.baseBarEnergy < 0.32 && t.stemBias > 0.06) delta += 0.06;
  } else if (char === 'L') {
    if (t.baseBarEnergy >= 0.38 && t.topBarEnergy < 0.32) delta += 0.065;
  } else if (char === 'T') {
    if (t.topBarEnergy >= 0.42 && t.baseBarEnergy < 0.34) delta += 0.065;
    if (t.caplineFootprintRatio > t.baselineFootprintRatio + 0.18) delta += 0.035;
  } else if (char === 'H') {
    if (t.midBarEnergy >= 0.34 && t.midCrossings >= 1.6) delta += 0.055;
    if (t.verticalSymmetry >= 0.45) delta += 0.025;
  } else if (char === 'A') {
    if (t.baselineFootprintRatio > t.caplineFootprintRatio + 0.16 && t.midBarEnergy >= 0.3) delta += 0.055;
  } else if (char === 'z' || char === 'Z' || char === 's' || char === 'S') {
    if (t.maxVertCrossings >= 3) delta += 0.035;
  } else if (char === 'x' || char === 'X') {
    if (t.junctionCount >= 1 && t.verticalSymmetry >= 0.35 && t.horizontalSymmetry >= 0.35) delta += 0.065;
  } else if (char === 'i' || char === 'l' || char === 'I') {
    if (t.midCrossings <= 1.35 && t.aspectRatio < 0.55) delta += 0.04;
    if (t.junctionCount >= 2 && t.aspectRatio > 0.65) delta -= 0.06;
  }

  return Math.max(-0.24, Math.min(0.22, delta));
}

/**
 * Targeted stroke-phase trajectory adjustment in [-0.14, +0.12]
 * computed from raw chronological strokes (closure, loop intersections, reversals, curvature).
 */
export function scoreStrokePhaseForChar(char: string, g: StrokePathGeometry): number {
  let delta = 0;

  // Closed loops vs open curves/stems
  if (char === 'o' || char === 'O') {
    if (g.primaryClosureRatio < 0.28) delta += 0.06;
    else if (g.primaryClosureRatio > 0.68 && !g.hasLoopCrossing) delta -= 0.09;
  } else if (char === 'c' || char === 'C') {
    if (g.primaryClosureRatio >= 0.28 && g.primaryClosureRatio <= 0.85 && !g.hasLoopCrossing) delta += 0.04;
    if (g.isDominantDownStem && g.horizontalReversals === 0) delta -= 0.06;
  } else if (char === 'l' || char === 'I') {
    if (g.isDominantDownStem && g.verticalSegmentRatio >= 0.55 && !g.hasLoopCrossing) delta += 0.055;
    if (g.horizontalReversals >= 2 || g.verticalReversals >= 2) delta -= 0.07;
  } else if (char === 't' || char === 'f') {
    if (g.hasLoopCrossing && g.crossingCenterY >= 0.14 && g.crossingCenterY <= 0.58) delta += 0.05;
  } else if (char === 'x' || char === 'X') {
    if (g.hasLoopCrossing && g.crossingCenterY >= 0.3 && g.crossingCenterY <= 0.72) delta += 0.06;
    else if (!g.hasLoopCrossing) delta -= 0.07;
  } else if (char === 'm' || char === 'M' || char === 'w' || char === 'W') {
    if (g.verticalReversals >= 2) delta += 0.055;
    else if (g.verticalReversals === 0 && g.primaryClosureRatio < 0.3) delta -= 0.06;
  } else if (char === 's' || char === 'S' || char === 'z' || char === 'Z') {
    if (g.horizontalReversals >= 2 && !g.hasLoopCrossing) delta += 0.055;
  } else if (char === 'e') {
    if (g.hasLoopCrossing || g.horizontalReversals >= 1) delta += 0.03;
  }

  return Math.max(-0.14, Math.min(0.12, delta));
}

/**
 * Computes a gentle continuous case-consistency prior between identical-shape uppercase/lowercase letters
 * using relative height against the word's median body height and position inside the word.
 */
export function scoreRelativeCasePrior(
  char: string,
  prevChar: string | null,
  isWordStart: boolean,
  charHeight: number,
  medianBodyHeight: number
): number {
  if (medianBodyHeight <= 4) return 0;
  const ratio = charHeight / medianBodyHeight;
  const isUpperSame = SAME_SHAPE_UPPER.has(char);
  const isLowerSame = SAME_SHAPE_LOWER.has(char);
  const isAnyUpper = char >= 'A' && char <= 'Z';
  const isAnyLower = char >= 'a' && char <= 'z';

  let adj = 0;

  if (isUpperSame) {
    if (ratio >= 1.28) adj += 0.048;
    else if (ratio <= 1.08) adj -= 0.052;
    if (!isWordStart && prevChar && prevChar >= 'a' && prevChar <= 'z') {
      adj -= 0.032;
    }
  } else if (isLowerSame) {
    if (ratio <= 1.12) adj += 0.036;
    else if (ratio >= 1.36) adj -= 0.048;
    if (!isWordStart && prevChar && prevChar >= 'a' && prevChar <= 'z') {
      adj += 0.018;
    }
  } else if (isAnyUpper && !isWordStart && prevChar && prevChar >= 'a' && prevChar <= 'z') {
    adj -= 0.018;
  } else if (isAnyLower && !isWordStart && prevChar && prevChar >= 'a' && prevChar <= 'z') {
    adj += 0.008;
  }

  return Math.max(-0.075, Math.min(0.065, adj));
}
