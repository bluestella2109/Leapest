import type {
  HandwritingPoint,
  HandwritingStroke,
  RulingRowGeometry,
} from './handwritingStorage';

/**
 * Rich stroke topology & geometric feature vector extracted from a character cluster
 * (or single-stroke/multi-stroke segment) relative to English 4-line ruling coordinates.
 */
export interface CharacterTopology {
  strokeCount: number;
  pointCount: number;
  /** Bounds in canvas coordinates */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  /** Width normalized by the row's x-height (row.base - row.mid) */
  widthToXHeight: number;
  /** Height / max(1, width) */
  aspectRatio: number;
  /** (minY - row.top) / max(1, row.base - row.top). Near 0 = capital / ascender */
  ascenderTopRatio: number;
  /** (maxY - row.base) / max(1, row.bottom - row.base). > 0.32 = descender */
  descenderBottomRatio: number;
  hasAscender: boolean;
  hasDescender: boolean;
  /** Total arc length across non-dot strokes */
  totalArcLength: number;
  /** Closed loops detected via winding angle / endpoint closure / self-intersection */
  loopCount: number;
  /** True if primary stroke forms a round closed oval (e.g. o/O/0/e/a/d/b/p/q) */
  isClosedOval: boolean;
  /** True if a small floating dot exists above the midline (i/j) */
  hasFloatingDot: boolean;
  /** True if a predominantly horizontal crossbar intersects or spans a vertical stem (t/f/H/A/E/F) */
  hasHorizontalCrossbar: boolean;
  /** Fraction of stroke length that is predominantly vertical */
  verticalStemRatio: number;
  /** Fraction of stroke length that is predominantly horizontal */
  horizontalBarRatio: number;
  /** Number of sharp turning corners (angle change >= 52 deg) */
  cornerCount: number;
  /** Number of detected stroke intersections / self-crossings (x/t/f/k/a/e) */
  crossingCount: number;
  /** Mean absolute curvature (radians per normalized length unit) */
  curviness: number;
  /** Straightness ratio: chordLength / arcLength (averaged, 1 = pure straight line) */
  straightness: number;
  /** Dominant 8-direction Freeman chain code histogram (normalized) */
  directionHistogram: number[];
  /** Vertical peak count (helps separate n/u/v vs m/w) */
  upperPeakCount: number;
  /** Rough height class relative to 4-line ruling */
  heightClass: 'a' | 'x' | 'd';
}

export interface LineTopologySummary {
  charCount: number;
  loopCount: number;
  dotCount: number;
  crossbarCount: number;
  crossingCount: number;
  ascenderCount: number;
  descenderCount: number;
  wideCharCount: number;
  narrowTallCount: number;
  /** Sequence of 'a' / 'x' / 'd' per segmented character */
  charShapeSequence: string;
}

interface Segment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeIdx: number;
  segIdx: number;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Evenly resample a polyline by arc length so geometric metrics are speed-independent. */
export function resamplePolyline(
  pts: HandwritingPoint[],
  stepPx: number
): Array<{ x: number; y: number }> {
  if (pts.length === 0) return [];
  if (pts.length === 1) return [{ x: pts[0].x, y: pts[0].y }];

  const safeStep = Math.max(2, stepPx);
  const out: Array<{ x: number; y: number }> = [{ x: pts[0].x, y: pts[0].y }];
  let accum = 0;
  let prev = { x: pts[0].x, y: pts[0].y };

  for (let i = 1; i < pts.length; i++) {
    const curr = { x: pts[i].x, y: pts[i].y };
    let d = dist(prev, curr);
    while (accum + d >= safeStep && d > 0.001) {
      const ratio = (safeStep - accum) / d;
      const nx = prev.x + (curr.x - prev.x) * ratio;
      const ny = prev.y + (curr.y - prev.y) * ratio;
      const p = { x: nx, y: ny };
      out.push(p);
      prev = p;
      d = dist(prev, curr);
      accum = 0;
    }
    accum += d;
    prev = curr;
  }

  const last = pts[pts.length - 1];
  if (dist(out[out.length - 1], last) > 0.8) {
    out.push({ x: last.x, y: last.y });
  }
  return out;
}

function polylineArcLength(pts: Array<{ x: number; y: number }>): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

function normalizeAngleDelta(a: number): number {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Check proper 2D segment intersection (ignoring shared endpoints). */
function segmentsIntersect(a: Segment2D, b: Segment2D): boolean {
  const denom = (a.x2 - a.x1) * (b.y2 - b.y1) - (a.y2 - a.y1) * (b.x2 - b.x1);
  if (Math.abs(denom) < 1e-6) return false;
  const t = ((b.x1 - a.x1) * (b.y2 - b.y1) - (b.y1 - a.y1) * (b.x2 - b.x1)) / denom;
  const u = ((b.x1 - a.x1) * (a.y2 - a.y1) - (b.y1 - a.y1) * (a.x2 - a.x1)) / denom;
  return t > 0.08 && t < 0.92 && u > 0.08 && u < 0.92;
}

export function isDotStroke(stroke: HandwritingStroke, xHeight: number): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;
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
  const span = Math.hypot(maxX - minX, maxY - minY);
  const arc = polylineArcLength(pts);
  return span <= Math.max(8, xHeight * 0.28) && arc <= Math.max(18, xHeight * 0.55);
}

export function isCrossbarStroke(stroke: HandwritingStroke, xHeight: number): boolean {
  const pts = stroke.points;
  if (pts.length < 2) return false;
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
  const w = maxX - minX;
  const h = Math.max(1, maxY - minY);
  return w >= Math.max(7, xHeight * 0.24) && w <= xHeight * 1.45 && w / h >= 2.15;
}

/**
 * Extract full topological & geometric feature vector for a segmented character cluster.
 */
export function extractCharacterTopology(
  strokes: HandwritingStroke[],
  row: RulingRowGeometry
): CharacterTopology {
  const xHeight = Math.max(10, row.base - row.mid);
  const ascHeight = Math.max(14, row.base - row.top);
  const descHeight = Math.max(10, row.bottom - row.base);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let pointCount = 0;

  // Separate dots & main strokes
  let hasFloatingDot = false;
  let hasHorizontalCrossbar = false;
  let totalArcLength = 0;
  let verticalLen = 0;
  let horizontalLen = 0;
  let cornerCount = 0;
  let totalAbsTurn = 0;
  let straightnessSum = 0;
  let straightnessCount = 0;
  let loopCount = 0;
  let isClosedOval = false;
  let upperPeakCount = 0;

  const dirHist = new Array<number>(8).fill(0);
  const allSegments: Segment2D[] = [];
  const sampleStep = Math.max(2.5, xHeight * 0.14);

  let strokeBodyMinX = Infinity;
  let strokeBodyMaxX = -Infinity;
  let strokeBodyMinY = Infinity;
  let strokeBodyMaxY = -Infinity;

  strokes.forEach((stroke, strokeIdx) => {
    pointCount += stroke.points.length;
    for (const p of stroke.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    if (isDotStroke(stroke, xHeight)) {
      const dotCy =
        stroke.points.reduce((acc, p) => acc + p.y, 0) / Math.max(1, stroke.points.length);
      if (dotCy <= row.mid + xHeight * 0.25) {
        hasFloatingDot = true;
      }
      return;
    }

    if (isCrossbarStroke(stroke, xHeight)) {
      hasHorizontalCrossbar = true;
    }

    const resampled = resamplePolyline(stroke.points, sampleStep);
    if (resampled.length < 2) return;

    for (const p of resampled) {
      if (p.x < strokeBodyMinX) strokeBodyMinX = p.x;
      if (p.x > strokeBodyMaxX) strokeBodyMaxX = p.x;
      if (p.y < strokeBodyMinY) strokeBodyMinY = p.y;
      if (p.y > strokeBodyMaxY) strokeBodyMaxY = p.y;
    }

    const arc = polylineArcLength(resampled);
    const chord = dist(resampled[0], resampled[resampled.length - 1]);
    totalArcLength += arc;

    if (arc > xHeight * 0.25) {
      straightnessSum += Math.min(1, chord / Math.max(0.1, arc));
      straightnessCount++;
    }

    // Direction chain code, orientation ratio, and segment list for intersections
    let prevAngle: number | null = null;
    let winding = 0;
    let strokeCorners = 0;
    const angles: number[] = [];

    for (let i = 1; i < resampled.length; i++) {
      const p0 = resampled[i - 1];
      const p1 = resampled[i];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 0.5) continue;

      const angle = Math.atan2(dy, dx);
      angles.push(angle);
      const bin = ((Math.round((angle / (Math.PI * 2)) * 8) % 8) + 8) % 8;
      dirHist[bin] += segLen;

      if (Math.abs(dy) >= Math.abs(dx) * 1.45) verticalLen += segLen;
      else if (Math.abs(dx) >= Math.abs(dy) * 1.45) horizontalLen += segLen;

      if (prevAngle !== null) {
        const delta = normalizeAngleDelta(angle - prevAngle);
        winding += delta;
        totalAbsTurn += Math.abs(delta);
        if (Math.abs(delta) >= 0.91) {
          strokeCorners++;
        }
      }
      prevAngle = angle;

      // Coarse segment step for fast intersection testing
      if (i % 2 === 1 || i === resampled.length - 1) {
        allSegments.push({
          x1: p0.x,
          y1: p0.y,
          x2: p1.x,
          y2: p1.y,
          strokeIdx,
          segIdx: i,
        });
      }
    }

    // Smooth corner count (avoid double counting sharp curves)
    cornerCount += Math.min(6, Math.round(strokeCorners * 0.7));

    // Loop detection: endpoint closure + substantial winding (>= ~250 deg)
    const closureRatio = chord / Math.max(1, arc);
    const absWinding = Math.abs(winding);
    if (arc >= xHeight * 1.1 && absWinding >= 4.2 && closureRatio <= 0.36) {
      loopCount += absWinding >= 8.2 ? 2 : 1;
      if (closureRatio <= 0.25 && strokeCorners <= 2) {
        isClosedOval = true;
      }
    } else if (arc >= xHeight * 1.25 && closureRatio <= 0.2 && absWinding >= 3.1) {
      loopCount += 1;
      isClosedOval = true;
    }

    // Count local vertical maxima (y minima) near top/mid for multi-arch letters (m / n / w / u)
    if (resampled.length >= 6) {
      const yThresh = row.mid + xHeight * 0.35;
      let lastPeakIdx = -10;
      for (let i = 2; i < resampled.length - 2; i++) {
        const y = resampled[i].y;
        if (
          y <= yThresh &&
          y <= resampled[i - 1].y &&
          y <= resampled[i + 1].y &&
          y < resampled[i - 2].y - 1 &&
          y < resampled[i + 2].y - 1 &&
          i - lastPeakIdx >= 3
        ) {
          upperPeakCount++;
          lastPeakIdx = i;
        }
      }
    }
  });

  // Detect stroke intersections (both cross-stroke and non-adjacent self-crossings)
  let crossingCount = 0;
  for (let i = 0; i < allSegments.length; i++) {
    const a = allSegments[i];
    for (let j = i + 1; j < allSegments.length; j++) {
      const b = allSegments[j];
      if (a.strokeIdx === b.strokeIdx && Math.abs(a.segIdx - b.segIdx) <= 4) continue;
      if (segmentsIntersect(a, b)) {
        crossingCount++;
        if (crossingCount >= 8) break;
      }
    }
    if (crossingCount >= 8) break;
  }

  // Fallback loop hint when a self-intersection closes an oval (common in hasty 'a', 'd', 'e', 'o', 'g')
  if (loopCount === 0 && crossingCount >= 1 && totalAbsTurn >= 4.0) {
    loopCount = 1;
  }

  if (!Number.isFinite(minX)) {
    minX = maxX = minY = maxY = 0;
  }

  // Use stroke body (excluding floating dot) for accurate descender/ascender height class
  const effMinY = Number.isFinite(strokeBodyMinY) ? strokeBodyMinY : minY;
  const effMaxY = Number.isFinite(strokeBodyMaxY) ? strokeBodyMaxY : maxY;
  const effMinX = Number.isFinite(strokeBodyMinX) ? strokeBodyMinX : minX;
  const effMaxX = Number.isFinite(strokeBodyMaxX) ? strokeBodyMaxX : maxX;

  const width = Math.max(1, effMaxX - effMinX);
  const height = Math.max(1, effMaxY - effMinY);
  const ascenderTopRatio = (effMinY - row.top) / ascHeight;
  const descenderBottomRatio = (effMaxY - row.base) / descHeight;
  const hasAscender = ascenderTopRatio < 0.3;
  const hasDescender = descenderBottomRatio > 0.35;

  const dirSum = dirHist.reduce((acc, v) => acc + v, 0) || 1;
  const normalizedHist = dirHist.map(v => Math.round((v / dirSum) * 1000) / 1000);

  const safeTotalLen = Math.max(1, totalArcLength);
  const heightClass: 'a' | 'x' | 'd' = hasDescender ? 'd' : hasAscender ? 'a' : 'x';

  return {
    strokeCount: strokes.length,
    pointCount,
    minX: effMinX,
    maxX: effMaxX,
    minY: effMinY,
    maxY: effMaxY,
    width,
    height,
    widthToXHeight: Math.round((width / xHeight) * 100) / 100,
    aspectRatio: Math.round((height / width) * 100) / 100,
    ascenderTopRatio: Math.round(ascenderTopRatio * 100) / 100,
    descenderBottomRatio: Math.round(descenderBottomRatio * 100) / 100,
    hasAscender,
    hasDescender,
    totalArcLength: Math.round(totalArcLength * 10) / 10,
    loopCount,
    isClosedOval,
    hasFloatingDot,
    hasHorizontalCrossbar,
    verticalStemRatio: Math.round((verticalLen / safeTotalLen) * 100) / 100,
    horizontalBarRatio: Math.round((horizontalLen / safeTotalLen) * 100) / 100,
    cornerCount,
    crossingCount,
    curviness: Math.round((totalAbsTurn / Math.max(1, totalArcLength / xHeight)) * 100) / 100,
    straightness:
      straightnessCount > 0
        ? Math.round((straightnessSum / straightnessCount) * 100) / 100
        : 1,
    directionHistogram: normalizedHist,
    upperPeakCount,
    heightClass,
  };
}

/**
 * Aggregate segmented character topologies into a compact summary used by vocabulary rescoring.
 */
export function summarizeLineTopology(chars: CharacterTopology[]): LineTopologySummary {
  let loopCount = 0;
  let dotCount = 0;
  let crossbarCount = 0;
  let crossingCount = 0;
  let ascenderCount = 0;
  let descenderCount = 0;
  let wideCharCount = 0;
  let narrowTallCount = 0;
  let seq = '';

  for (const ch of chars) {
    loopCount += Math.min(2, ch.loopCount);
    if (ch.hasFloatingDot) dotCount++;
    if (ch.hasHorizontalCrossbar) crossbarCount++;
    if (ch.crossingCount > 0) crossingCount++;
    if (ch.hasAscender) ascenderCount++;
    if (ch.hasDescender) descenderCount++;
    if (ch.widthToXHeight >= 1.15) wideCharCount++;
    if (ch.hasAscender && ch.aspectRatio >= 1.95 && ch.loopCount === 0) narrowTallCount++;

    if (seq.length === 0 || seq[seq.length - 1] !== ch.heightClass) {
      seq += ch.heightClass;
    }
  }

  return {
    charCount: chars.length,
    loopCount,
    dotCount,
    crossbarCount,
    crossingCount,
    ascenderCount,
    descenderCount,
    wideCharCount,
    narrowTallCount,
    charShapeSequence: seq,
  };
}

const LOOP_LETTERS = new Set(['a', 'b', 'd', 'e', 'g', 'o', 'p', 'q', 'A', 'B', 'D', 'O', 'P', 'Q', 'R']);
const DOT_LETTERS = new Set(['i', 'j']);
const CROSSBAR_LETTERS = new Set(['t', 'f', 'H', 'A', 'E', 'F', 'T', 'I']);
const WIDE_LETTERS = new Set(['m', 'w', 'M', 'W']);
const NARROW_TALL_LETTERS = new Set(['l', 'i', 't', 'I', 'L']);
const DESC_LETTERS = new Set(['g', 'j', 'p', 'q', 'y']);
const ASC_LETTERS = new Set(['b', 'd', 'f', 'h', 'k', 'l', 't']);

/**
 * Score how well a candidate English word/phrase matches the measured stroke topology summary.
 * Returns a gentle bounded adjustment (-0.10 .. +0.12) so it sharpens close calls without overriding clear OCR.
 */
export function scoreWordTopologyCompatibility(
  candidate: string,
  summary: LineTopologySummary
): number {
  const letters = candidate.replace(/[^a-zA-Z]/g, '');
  if (!letters || summary.charCount === 0) return 0;

  let expectedLoops = 0;
  let expectedDots = 0;
  let expectedBars = 0;
  let expectedWide = 0;
  let expectedNarrowTall = 0;
  let expectedDesc = 0;
  let expectedAsc = 0;

  for (let i = 0; i < letters.length; i++) {
    const ch = letters[i];
    if (LOOP_LETTERS.has(ch)) expectedLoops++;
    if (DOT_LETTERS.has(ch)) expectedDots++;
    if (CROSSBAR_LETTERS.has(ch)) expectedBars++;
    if (WIDE_LETTERS.has(ch)) expectedWide++;
    if (NARROW_TALL_LETTERS.has(ch)) expectedNarrowTall++;
    if (DESC_LETTERS.has(ch)) expectedDesc++;
    if (ASC_LETTERS.has(ch) || (ch >= 'A' && ch <= 'Z')) expectedAsc++;
  }

  let score = 0;

  // 1. Character count alignment
  const countDiff = Math.abs(letters.length - summary.charCount);
  if (countDiff === 0) score += 0.032;
  else if (countDiff === 1) score += 0.012;
  else if (countDiff >= 3) score -= Math.min(0.045, countDiff * 0.012);

  // 2. Floating dot agreement (strongly distinguishes i/j from l/1/r/n!)
  if (summary.dotCount > 0 && expectedDots > 0) {
    score += Math.min(0.036, Math.min(summary.dotCount, expectedDots) * 0.02);
  } else if (summary.dotCount > 0 && expectedDots === 0) {
    score -= 0.02;
  }

  // 3. Crossbar agreement (distinguishes t/f/H/A/E/F from l/i/c/n!)
  if (summary.crossbarCount > 0 && expectedBars > 0) {
    score += Math.min(0.03, Math.min(summary.crossbarCount, expectedBars) * 0.016);
  }

  // 4. Closed loop agreement (distinguishes o/a/d/b/e/g/p/q from c/u/v/n/l!)
  if (summary.loopCount > 0 && expectedLoops > 0) {
    const loopMatch = Math.min(summary.loopCount, expectedLoops) / Math.max(summary.loopCount, expectedLoops);
    score += loopMatch * 0.028;
  } else if (summary.loopCount === 0 && expectedLoops >= 2) {
    score -= 0.018;
  }

  // 5. Wide character agreement (distinguishes m/w from n/rn/v/u)
  if (summary.wideCharCount > 0 && expectedWide > 0) {
    score += 0.02;
  } else if (summary.wideCharCount === 0 && expectedWide >= 2) {
    score -= 0.015;
  }

  // 6. Narrow tall stem agreement (l/i/t)
  if (summary.narrowTallCount > 0 && expectedNarrowTall > 0) {
    score += 0.016;
  }

  // 7. Ascender / descender count agreement
  if (summary.descenderCount === 0 && expectedDesc > 0) score -= 0.022;
  else if (summary.descenderCount > 0 && expectedDesc > 0) score += 0.024;
  if (summary.ascenderCount === 0 && expectedAsc > 0) score -= 0.018;
  else if (summary.ascenderCount > 0 && expectedAsc > 0) score += 0.018;

  return Math.max(-0.1, Math.min(0.12, Math.round(score * 1000) / 1000));
}
