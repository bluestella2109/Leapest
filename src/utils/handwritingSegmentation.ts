/**
 * Handwriting Segmentation Engine v3 (100% on-device, zero cloud AI)
 *
 * Key upgrades for continuous / slightly tilted / touching block handwriting:
 *   1. Slant (shear) estimation & reversible deskewing per 4-line row.
 *   2. Component role classification: body strokes, crossbar candidates (t/f/H/E/F/A/I/T),
 *      and dot candidates (i/j).
 *   3. 4-type 2D stroke-intersection classifier:
 *        - 'crossbar'     : horizontal bar crossing a vertical stem (t, f, H, A, T)
 *        - 'x_cross'      : two diagonal strokes crossing near center (x, X)
 *        - 'loop_self'    : self-intersection / closed loop (o, a, d, e, b, p, g, q)
 *        - 'touch_bridge' : glancing / low-or-mid ligature contact between adjacent letters
 *   4. Global crossbar ownership resolver (prevents wide 't'/'f' bars from fusing 'th', 'ft', 'to').
 *   5. Global optimal 1-to-1 dot assignment (recovers shifted 'i'/'j' dots cleanly).
 *   6. Adaptive per-row aspect-ratio scoring (narrow / standard / wide regimes) combined with
 *      vertical ink-valley depth, crossing penalties, velocity dips, and beam-search splitting
 *      to separate 'rn' vs 'm', 'cl' vs 'd', 'vv' vs 'w', 'li' vs 'h'.
 */
import { HandwritingPoint, HandwritingStroke, RulingRowGeometry } from './handwritingStorage';
import {
  deskewStrokesX,
  estimateRowSlant,
  extractStrokePathGeometry,
  findInkValleySplitXs,
  splitConnectedStrokeIfNeeded,
} from './handwritingTopology';

export type StrokeRole = 'body' | 'crossbar' | 'dot';

export type IntersectionType = 'crossbar' | 'x_cross' | 'loop_self' | 'touch_bridge';

export interface ClassifiedIntersection {
  strokeAId: string;
  strokeBId: string;
  type: IntersectionType;
  x: number;
  y: number;
  angleDeg: number;
}

export type AspectRegime = 'narrow' | 'standard' | 'wide';

export interface SegmentedCharBox {
  index: number;
  rowIndex: number;
  /** Original canvas coordinate bounds (for exact debug overlay drawing) */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Deskewed bounds used for rendering OCR crops */
  deskewedBounds: { minX: number; minY: number; maxX: number; maxY: number };
  width: number;
  height: number;
  aspectRatio: number;
  regime: AspectRegime;
  strokeCount: number;
  hasDot: boolean;
  hasCrossbar: boolean;
  intersectionTypes: IntersectionType[];
  strokes: HandwritingStroke[];
  /** Deskewed strokes ready for high-contrast single-char rasterization */
  deskewedStrokes: HandwritingStroke[];
  /** Split confidence 0..1 */
  confidence: number;
  splitReason?: 'gap' | 'valley' | 'cusp' | 'bridge_cut' | 'adaptive_ar';
}

export interface SegmentationRowResult {
  rowIndex: number;
  slantSlope: number;
  refCharWidth: number;
  xHeight: number;
  chars: SegmentedCharBox[];
  intersections: ClassifiedIntersection[];
  lineDeskewedBounds: { minX: number; minY: number; maxX: number; maxY: number };
  deskewedAllStrokes: HandwritingStroke[];
  refY: number;
}

export interface SegmentationResult {
  rows: SegmentationRowResult[];
  chars: SegmentedCharBox[];
  intersections: ClassifiedIntersection[];
  avgSlantSlope: number;
  avgRefCharWidth: number;
  hasStrokes: boolean;
}

interface StrokeMetrics {
  stroke: HandwritingStroke;
  origIndex: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  arcLength: number;
  angleDeg: number; // dominant vector angle 0..90 (0=horizontal, 90=vertical)
  isNearVertical: boolean;
  isNearHorizontal: boolean;
  isDiagonal: boolean;
  role: StrokeRole;
  startTime: number;
  endTime: number;
}

interface LineSeg {
  strokeId: string;
  strokeOrigIdx: number;
  segIdx: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  dx: number;
  dy: number;
  len: number;
  angleDeg: number;
}

function computeStrokeMetrics(stroke: HandwritingStroke, origIndex: number): StrokeMetrics {
  const pts = stroke.points;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let arcLength = 0;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      arcLength += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    }
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 0;
    maxY = 0;
  }

  const width = Math.max(0.5, maxX - minX);
  const height = Math.max(0.5, maxY - minY);
  const start = pts[0] ?? { x: 0, y: 0, t: origIndex * 100 };
  const end = pts[pts.length - 1] ?? start;
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI; // 0=horiz, 90=vert

  const ratioWH = width / height;
  const straightness = arcLength > 0.5 ? Math.hypot(end.x - start.x, end.y - start.y) / arcLength : 1;

  const isNearHorizontal = angleDeg <= 24 && straightness >= 0.62 && ratioWH >= 1.75;
  const isNearVertical = angleDeg >= 62 && straightness >= 0.58 && height / width >= 1.65;
  const isDiagonal = angleDeg > 24 && angleDeg < 66 && straightness >= 0.65;

  const startTime = typeof start.t === 'number' ? start.t : origIndex * 100;
  const endTime = typeof end.t === 'number' ? end.t : startTime + 10;

  return {
    stroke,
    origIndex,
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
    arcLength,
    angleDeg,
    isNearVertical,
    isNearHorizontal,
    isDiagonal,
    role: 'body',
    startTime,
    endTime,
  };
}

function classifyStrokeRole(m: StrokeMetrics, row: RulingRowGeometry): StrokeRole {
  const xHeight = Math.max(12, row.base - row.mid);
  const maxDim = Math.max(m.width, m.height);

  // Small elevated tap/stroke above midline -> dot candidate for 'i' or 'j'
  if (
    maxDim <= xHeight * 0.36 &&
    m.arcLength <= xHeight * 0.62 &&
    m.maxY <= row.mid + xHeight * 0.16 &&
    m.minY >= row.top - xHeight * 0.6
  ) {
    return 'dot';
  }

  // Mostly horizontal bar in the upper-mid / cap zone (or baseline bar of short height) -> crossbar candidate
  if (
    m.isNearHorizontal &&
    m.width >= xHeight * 0.28 &&
    m.width <= xHeight * 2.15 &&
    m.height <= xHeight * 0.44 &&
    m.cy >= row.top - xHeight * 0.25 &&
    m.cy <= row.mid + xHeight * 0.58
  ) {
    return 'crossbar';
  }

  return 'body';
}

function segmentHit(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): { hit: boolean; x: number; y: number } {
  const denom = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(denom) < 1e-5) return { hit: false, x: 0, y: 0 };
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / denom;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { hit: true, x: ax + t * (bx - ax), y: ay + t * (by - ay) };
  }
  return { hit: false, x: 0, y: 0 };
}

function angleBetweenSegmentsDeg(a: LineSeg, b: LineSeg): number {
  const denom = Math.max(1e-5, a.len * b.len);
  const cos = Math.max(-1, Math.min(1, Math.abs(a.dx * b.dx + a.dy * b.dy) / denom));
  return (Math.acos(cos) * 180) / Math.PI; // 0=parallel, 90=perpendicular
}

/**
 * Classifies every meaningful 2D intersection across strokes in a row into:
 *   - 'crossbar'     (t, f, H, A, E, F, T)
 *   - 'x_cross'      (x, X)
 *   - 'loop_self'    (o, a, d, e, b, p, g, q)
 *   - 'touch_bridge' (adjacent letters glancing or linked by a baseline/mid ligature)
 */
export function detectClassifiedIntersections(
  metricsList: StrokeMetrics[],
  row: RulingRowGeometry
): ClassifiedIntersection[] {
  const xHeight = Math.max(12, row.base - row.mid);
  const segs: LineSeg[] = [];

  for (const m of metricsList) {
    const pts = m.stroke.points;
    if (pts.length < 2) continue;
    const stride = Math.max(1, Math.floor(pts.length / 14));
    let prev = pts[0];
    let segIdx = 0;
    for (let i = stride; i < pts.length; i += stride) {
      const cur = pts[i];
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const len = Math.hypot(dx, dy);
      if (len >= 1.5) {
        segs.push({
          strokeId: m.stroke.id,
          strokeOrigIdx: m.origIndex,
          segIdx: segIdx++,
          ax: prev.x,
          ay: prev.y,
          bx: cur.x,
          by: cur.y,
          dx,
          dy,
          len,
          angleDeg: (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI,
        });
      }
      prev = cur;
    }
    const last = pts[pts.length - 1];
    if (last !== prev) {
      const dx = last.x - prev.x;
      const dy = last.y - prev.y;
      const len = Math.hypot(dx, dy);
      if (len >= 1.5) {
        segs.push({
          strokeId: m.stroke.id,
          strokeOrigIdx: m.origIndex,
          segIdx: segIdx++,
          ax: prev.x,
          ay: prev.y,
          bx: last.x,
          by: last.y,
          dx,
          dy,
          len,
          angleDeg: (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI,
        });
      }
    }
  }

  const byId = new Map<string, StrokeMetrics>();
  for (const m of metricsList) byId.set(m.stroke.id, m);

  const results: ClassifiedIntersection[] = [];
  const seenPair = new Set<string>();
  const maxSegs = Math.min(segs.length, 260);

  for (let i = 0; i < maxSegs; i++) {
    const a = segs[i];
    for (let j = i + 1; j < maxSegs; j++) {
      const b = segs[j];
      const sameStroke = a.strokeId === b.strokeId;
      if (sameStroke && Math.abs(a.segIdx - b.segIdx) <= 2) continue;

      const hit = segmentHit(a.ax, a.ay, a.bx, a.by, b.ax, b.ay, b.bx, b.by);
      if (!hit.hit) continue;

      const pairKey = sameStroke
        ? `self:${a.strokeId}`
        : a.strokeId < b.strokeId
        ? `${a.strokeId}|${b.strokeId}`
        : `${b.strokeId}|${a.strokeId}`;
      if (seenPair.has(pairKey)) continue;
      seenPair.add(pairKey);

      const angleDeg = angleBetweenSegmentsDeg(a, b);
      const mA = byId.get(a.strokeId);
      const mB = byId.get(b.strokeId);

      let type: IntersectionType;
      if (sameStroke) {
        type = 'loop_self';
      } else if (mA?.role === 'crossbar' || mB?.role === 'crossbar') {
        type = 'crossbar';
      } else if (
        angleDeg >= 48 &&
        ((a.angleDeg <= 28 && b.angleDeg >= 58) || (b.angleDeg <= 28 && a.angleDeg >= 58)) &&
        hit.y <= row.base - xHeight * 0.14
      ) {
        type = 'crossbar';
      } else if (
        angleDeg >= 36 &&
        a.angleDeg >= 20 &&
        a.angleDeg <= 72 &&
        b.angleDeg >= 20 &&
        b.angleDeg <= 72 &&
        mA &&
        mB &&
        Math.abs(mA.cx - mB.cx) <= Math.max(mA.width, mB.width) * 0.55
      ) {
        type = 'x_cross';
      } else if (
        mA &&
        mB &&
        Math.abs(mA.cx - mB.cx) >= xHeight * 0.34 &&
        hit.y >= row.mid + xHeight * 0.18
      ) {
        type = 'touch_bridge';
      } else if (angleDeg < 34 && mA && mB && Math.abs(mA.cx - mB.cx) >= xHeight * 0.25) {
        type = 'touch_bridge';
      } else {
        type = 'loop_self';
      }

      results.push({
        strokeAId: a.strokeId,
        strokeBId: b.strokeId,
        type,
        x: hit.x,
        y: hit.y,
        angleDeg,
      });
    }
  }

  return results;
}

/**
 * Classifies a bounding box aspect ratio (w/h) relative to the adaptive reference width.
 */
function classifyAspectRegime(
  width: number,
  height: number,
  refCharWidth: number
): AspectRegime {
  const ar = width / Math.max(1, height);
  const relW = width / Math.max(8, refCharWidth);
  if (ar < 0.48 || relW < 0.52) return 'narrow';
  if (ar > 1.15 || relW > 1.48) return 'wide';
  return 'standard';
}

/**
 * Estimates a writer's adaptive median single-character body width for a row.
 */
function estimateRefCharWidth(clusters: Array<{ width: number; height: number }>, xHeight: number): number {
  const plausible = clusters
    .map(c => c.width)
    .filter(w => w >= xHeight * 0.42 && w <= xHeight * 1.26)
    .sort((a, b) => a - b);
  if (plausible.length >= 2) {
    return plausible[Math.floor(plausible.length * 0.5)];
  }
  return Math.max(16, xHeight * 0.8);
}

/**
 * Counts how many non-bridge stroke segments cross vertical line `cutX`.
 * High crossing penalty avoids slicing through genuine X intersections, loops, or E/F bars.
 */
function computeCutCrossingPenalty(
  cutX: number,
  strokes: HandwritingStroke[],
  row: RulingRowGeometry
): number {
  const xHeight = Math.max(12, row.base - row.mid);
  let penalty = 0;

  for (const s of strokes) {
    const pts = s.points;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const minSegX = Math.min(a.x, b.x);
      const maxSegX = Math.max(a.x, b.x);
      if (cutX < minSegX || cutX > maxSegX) continue;
      if (Math.abs(b.x - a.x) < 0.5) continue;

      const t = (cutX - a.x) / (b.x - a.x);
      const yCross = a.y + t * (b.y - a.y);
      const slopeAbs = Math.abs(b.y - a.y) / Math.max(0.5, Math.abs(b.x - a.x));

      // Flat rightward ligature near mid/baseline has LOW cut penalty (encouraged split!)
      if (slopeAbs < 0.42 && b.x > a.x && yCross >= row.mid + xHeight * 0.25) {
        penalty += 0.14;
      } else if (slopeAbs < 0.35 && yCross <= row.mid + xHeight * 0.2) {
        // Upper crossbar / roof ('T', 'E', 'F', 'z')
        penalty += 0.45;
      } else {
        // Diagonal / looping curve crossing cut line
        penalty += 0.85;
      }
    }
  }
  return penalty;
}

/**
 * Rasterizes a cluster of strokes into a tiny binary density buffer for ink-valley detection.
 */
function rasterizeClusterForValleys(
  strokes: HandwritingStroke[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): { pixels: Float32Array; colInk: Float32Array; imgW: number; imgH: number; scaleX: number } {
  const bw = Math.max(6, maxX - minX);
  const bh = Math.max(6, maxY - minY);
  const imgH = 36;
  const scaleX = Math.max(0.45, Math.min(2.2, imgH / bh));
  const imgW = Math.max(12, Math.min(240, Math.ceil(bw * scaleX) + 4));
  const pixels = new Float32Array(imgW * imgH);
  const colInk = new Float32Array(imgW);

  const scaleY = (imgH - 4) / bh;
  for (const s of strokes) {
    const pts = s.points;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * Math.max(scaleX, scaleY) * 1.2));
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        const px = Math.round(1 + (a.x + (b.x - a.x) * f - minX) * scaleX);
        const py = Math.round(2 + (a.y + (b.y - a.y) * f - minY) * scaleY);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = 0; dx <= 0; dx++) {
            const xx = px + dx;
            const yy = py + dy;
            if (xx >= 0 && xx < imgW && yy >= 0 && yy < imgH) {
              const v = dy === 0 ? 1 : 0.45;
              const idx = yy * imgW + xx;
              if (v > pixels[idx]) pixels[idx] = v;
            }
          }
        }
      }
    }
  }

  for (let x = 0; x < imgW; x++) {
    let maxCol = 0;
    for (let y = 0; y < imgH; y++) {
      const v = pixels[y * imgW + x];
      if (v > maxCol) maxCol = v;
    }
    colInk[x] = maxCol;
  }

  return { pixels, colInk, imgW, imgH, scaleX };
}

/**
 * Splits a wide stroke along a vertical cut coordinate X (for touching strokes like 'rn'/'m').
 */
function sliceStrokeAtX(stroke: HandwritingStroke, cutX: number): HandwritingStroke[] {
  const pts = stroke.points;
  if (pts.length < 2) return [stroke];
  const out: HandwritingStroke[] = [];
  let current: HandwritingPoint[] = [pts[0]];

  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const crosses = (prev.x < cutX && cur.x >= cutX) || (prev.x > cutX && cur.x <= cutX);
    if (crosses && Math.abs(cur.x - prev.x) > 0.25) {
      const t = (cutX - prev.x) / (cur.x - prev.x);
      const midPt: HandwritingPoint = {
        x: cutX,
        y: prev.y + (cur.y - prev.y) * t,
        p: prev.p,
        t: prev.t,
      };
      current.push(midPt);
      if (current.length >= 2) {
        out.push({ ...stroke, id: `${stroke.id}_s${out.length}`, points: current });
      }
      current = [midPt, cur];
    } else {
      current.push(cur);
    }
  }
  if (current.length >= 2) {
    out.push({ ...stroke, id: `${stroke.id}_s${out.length}`, points: current });
  }
  return out.length > 0 ? out : [stroke];
}

function boundsOfStrokes(strokes: HandwritingStroke[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of strokes) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  return { minX, minY, maxX, maxY };
}

/**
 * Assigns each stroke to the nearest 4-line English ruling row.
 */
function assignStrokesToRows(
  strokes: HandwritingStroke[],
  rows: RulingRowGeometry[]
): Map<number, HandwritingStroke[]> {
  const buckets = new Map<number, HandwritingStroke[]>();
  for (const s of strokes) {
    if (s.tool === 'marker' || s.points.length === 0) continue;
    let sumY = 0;
    for (const p of s.points) sumY += p.y;
    const meanY = sumY / s.points.length;

    let bestRow = 0;
    let bestDist = Infinity;
    for (const r of rows) {
      const center = (r.mid + r.base) * 0.5;
      const dist = Math.abs(meanY - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestRow = r.index;
      }
    }
    const list = buckets.get(bestRow) ?? [];
    list.push(s);
    buckets.set(bestRow, list);
  }
  return buckets;
}

interface RawCluster {
  strokes: HandwritingStroke[];
  metrics: StrokeMetrics[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  hasDot: boolean;
  hasCrossbar: boolean;
  splitReason?: SegmentedCharBox['splitReason'];
}

function makeRawCluster(
  metrics: StrokeMetrics[],
  splitReason?: SegmentedCharBox['splitReason']
): RawCluster {
  const b = boundsOfStrokes(metrics.map(m => m.stroke));
  return {
    strokes: metrics.map(m => m.stroke),
    metrics,
    minX: b.minX,
    minY: b.minY,
    maxX: b.maxX,
    maxY: b.maxY,
    width: Math.max(1, b.maxX - b.minX),
    height: Math.max(1, b.maxY - b.minY),
    hasDot: false,
    hasCrossbar: false,
    splitReason,
  };
}

/**
 * Main Segmentation v3 entry point.
 * Produces slant-normalized character boxes (with original coordinates preserved for overlay)
 * plus full classified intersections and clean deskewed line strokes for Tesseract.js OCR.
 */
export function segmentHandwriting(
  strokes: HandwritingStroke[],
  rows: RulingRowGeometry[]
): SegmentationResult {
  const usable = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (usable.length === 0 || rows.length === 0) {
    return {
      rows: [],
      chars: [],
      intersections: [],
      avgSlantSlope: 0,
      avgRefCharWidth: 24,
      hasStrokes: false,
    };
  }

  const rowBuckets = assignStrokesToRows(usable, rows);
  const rowResults: SegmentationRowResult[] = [];
  const allChars: SegmentedCharBox[] = [];
  const allIntersections: ClassifiedIntersection[] = [];
  let globalCharIdx = 0;

  const sortedRowIds = Array.from(rowBuckets.keys()).sort((a, b) => a - b);

  for (const rowIdx of sortedRowIds) {
    const rowStrokes = rowBuckets.get(rowIdx) ?? [];
    if (rowStrokes.length === 0) continue;
    const row = rows.find(r => r.index === rowIdx) ?? rows[0];
    const xHeight = Math.max(12, row.base - row.mid);
    const refY = row.base;

    // 1. Estimate & correct italic slant (shear)
    const slantSlope = estimateRowSlant(rowStrokes);
    const deskewedRaw = deskewStrokesX(rowStrokes, slantSlope, refY);

    // 2. Sub-stroke splitting for long connected strokes (cusps, valleys, ligature bridges, velocity dips)
    const splitPieces: HandwritingStroke[] = [];
    const origBySplitId = new Map<string, HandwritingStroke>();
    for (let i = 0; i < deskewedRaw.length; i++) {
      const ds = deskewedRaw[i];
      const pieces = splitConnectedStrokeIfNeeded(ds, xHeight, row.base, row.mid);
      for (let k = 0; k < pieces.length; k++) {
        const piece = pieces.length === 1 ? pieces[0] : { ...pieces[k], id: `${ds.id}_p${k}` };
        splitPieces.push(piece);
        origBySplitId.set(piece.id, rowStrokes[i]);
      }
    }

    // 3. Classify roles (body / crossbar / dot)
    const metricsList = splitPieces.map((s, idx) => {
      const m = computeStrokeMetrics(s, idx);
      m.role = classifyStrokeRole(m, row);
      return m;
    });

    // 4. Detect & classify all 2D stroke intersections
    const intersections = detectClassifiedIntersections(metricsList, row);

    const bodyMetrics = metricsList.filter(m => m.role === 'body');
    const crossbarMetrics = metricsList.filter(m => m.role === 'crossbar');
    const dotMetrics = metricsList.filter(m => m.role === 'dot');

    // Guard: if a user only wrote dots or short dashes, treat them as body strokes
    const activeBody = bodyMetrics.length > 0 ? bodyMetrics : metricsList;
    const activeDots = bodyMetrics.length > 0 ? dotMetrics : [];
    const activeCrossbars = bodyMetrics.length > 0 ? crossbarMetrics : [];

    // 5. Group BODY strokes first (never letting crossbars or dots fuse neighboring letters!)
    const sortedBody = [...activeBody].sort((a, b) => a.minX - b.minX);
    const touchBridgePairs = new Set<string>();
    for (const hit of intersections) {
      if (hit.type === 'touch_bridge') {
        touchBridgePairs.add(`${hit.strokeAId}|${hit.strokeBId}`);
        touchBridgePairs.add(`${hit.strokeBId}|${hit.strokeAId}`);
      }
    }

    let clusters: RawCluster[] = [];
    for (const m of sortedBody) {
      let bestIdx = -1;
      let bestOverlapScore = 0;

      for (let ci = 0; ci < clusters.length; ci++) {
        const cl = clusters[ci];
        // Never blindly merge across a detected 'touch_bridge'
        const isBridged = cl.metrics.some(cm => touchBridgePairs.has(`${cm.stroke.id}|${m.stroke.id}`));
        if (isBridged) continue;

        const overlapX = Math.min(cl.maxX, m.maxX) - Math.max(cl.minX, m.minX);
        const minW = Math.max(4, Math.min(cl.width, m.width));
        const overlapRatio = overlapX / minW;

        // Check genuine stroke intersection (x_cross or loop_self)
        const hasRealCross = intersections.some(
          hit =>
            (hit.type === 'x_cross' || hit.type === 'loop_self') &&
            ((hit.strokeAId === m.stroke.id && cl.metrics.some(cm => cm.stroke.id === hit.strokeBId)) ||
              (hit.strokeBId === m.stroke.id && cl.metrics.some(cm => cm.stroke.id === hit.strokeAId)))
        );

        const combinedWidth = Math.max(cl.maxX, m.maxX) - Math.min(cl.minX, m.minX);
        const withinReasonableWidth = combinedWidth <= xHeight * 1.62;

        if (hasRealCross && withinReasonableWidth) {
          const score = 1.6 + Math.max(0, overlapRatio);
          if (score > bestOverlapScore) {
            bestOverlapScore = score;
            bestIdx = ci;
          }
          continue;
        }

        // Aspect-aware horizontal overlap merge threshold
        if (overlapRatio >= 0.34 && withinReasonableWidth) {
          const score = overlapRatio;
          if (score > bestOverlapScore) {
            bestOverlapScore = score;
            bestIdx = ci;
          }
        } else if (overlapRatio >= 0.14 && cl.width < xHeight * 0.42 && m.width < xHeight * 0.42) {
          // Two close thin vertical strokes (e.g., 'u', 'n', 'H', 'v', 'y')
          const score = overlapRatio + 0.12;
          if (score > bestOverlapScore && combinedWidth <= xHeight * 1.15) {
            bestOverlapScore = score;
            bestIdx = ci;
          }
        }
      }

      if (bestIdx >= 0) {
        clusters[bestIdx] = makeRawCluster([...clusters[bestIdx].metrics, m]);
      } else {
        clusters.push(makeRawCluster([m], 'gap'));
      }
    }

    // 6. Compute adaptive reference character width for this row
    const refCharWidth = estimateRefCharWidth(clusters, xHeight);

    // 7. Split WIDE clusters (e.g., touching 'rn'/'m', 'cl'/'d', 'vv'/'w') using
    //    vertical ink valley × non-bridge crossing penalty × adaptive aspect-ratio plausibility
    const refinedClusters: RawCluster[] = [];
    for (const cl of clusters) {
      const ar = cl.width / Math.max(1, cl.height);
      const relW = cl.width / Math.max(8, refCharWidth);
      const geom = extractStrokePathGeometry(cl.strokes);
      const isLikelyWideSingle =
        geom.verticalReversals >= 3 && cl.width <= refCharWidth * 1.56 && cl.metrics.length === 1;

      if ((relW > 1.46 || ar > 1.24) && !isLikelyWideSingle && cl.width >= xHeight * 1.12) {
        const ras = rasterizeClusterForValleys(cl.strokes, cl.minX, cl.minY, cl.maxX, cl.maxY);
        const valleyXs = findInkValleySplitXs(
          ras.colInk,
          ras.pixels,
          ras.imgW,
          ras.imgH,
          cl.minX,
          ras.scaleX,
          cl.minX,
          cl.maxX,
          Math.max(10, refCharWidth * 0.44)
        );

        // Score each candidate split X: prefer deep valleys with minimal crossing penalty & balanced sub-widths
        const scored = valleyXs
          .map(vx => {
            const crossPenalty = computeCutCrossingPenalty(vx, cl.strokes, row);
            const leftW = vx - cl.minX;
            const rightW = cl.maxX - vx;
            const balanceBonus =
              leftW >= xHeight * 0.3 && rightW >= xHeight * 0.3 ? 0.35 : -0.4;
            return { vx, score: balanceBonus - crossPenalty * 0.52 };
          })
          .filter(cand => cand.score > -0.25)
          .sort((a, b) => a.vx - b.vx);

        if (scored.length > 0) {
          const cutX = scored[0].vx;
          const leftStrokes: HandwritingStroke[] = [];
          const rightStrokes: HandwritingStroke[] = [];

          for (const s of cl.strokes) {
            const sb = boundsOfStrokes([s]);
            if (sb.maxX <= cutX + 1.5) leftStrokes.push(s);
            else if (sb.minX >= cutX - 1.5) rightStrokes.push(s);
            else {
              for (const part of sliceStrokeAtX(s, cutX)) {
                const pb = boundsOfStrokes([part]);
                if ((pb.minX + pb.maxX) * 0.5 <= cutX) leftStrokes.push(part);
                else rightStrokes.push(part);
              }
            }
          }

          if (leftStrokes.length > 0 && rightStrokes.length > 0) {
            refinedClusters.push(
              makeRawCluster(
                leftStrokes.map((s, idx) => computeStrokeMetrics(s, idx)),
                'valley'
              )
            );
            refinedClusters.push(
              makeRawCluster(
                rightStrokes.map((s, idx) => computeStrokeMetrics(s, idx)),
                'adaptive_ar'
              )
            );
            continue;
          }
        }
      }
      refinedClusters.push(cl);
    }

    clusters = refinedClusters.sort((a, b) => a.minX - b.minX);

    // 8. Global Crossbar Ownership Resolver (prevents 't'/'f' bars from fusing neighboring chars!)
    for (const bar of activeCrossbars) {
      let bestClIdx = -1;
      let bestScore = -Infinity;

      for (let ci = 0; ci < clusters.length; ci++) {
        const cl = clusters[ci];
        const overlapX = Math.min(cl.maxX + xHeight * 0.22, bar.maxX) - Math.max(cl.minX - xHeight * 0.22, bar.minX);
        if (overlapX <= 0) continue;

        const clCenterX = (cl.minX + cl.maxX) * 0.5;
        const distCenter = Math.abs(bar.cx - clCenterX) / Math.max(8, xHeight);
        const relH = (bar.cy - cl.minY) / Math.max(8, cl.height);

        // Tall ascender / capital stems strongly attract crossbars
        const heightBonus = cl.height >= xHeight * 1.15 ? 0.8 : 0.15;
        const narrowStemBonus = cl.width <= xHeight * 0.65 ? 0.45 : 0;
        const verticalZoneBonus = relH >= 0.05 && relH <= 0.65 ? 0.55 : -0.25;
        // Prefer stem drawn immediately before crossbar
        const lastBodyTime = Math.max(...cl.metrics.map(m => m.endTime));
        const timeDiff = bar.startTime - lastBodyTime;
        const orderBonus = timeDiff >= -120 && timeDiff <= 1800 ? 0.35 : 0;

        // Actual intersection bonus
        const hitBonus = intersections.some(
          hit =>
            hit.type === 'crossbar' &&
            ((hit.strokeAId === bar.stroke.id && cl.metrics.some(cm => cm.stroke.id === hit.strokeBId)) ||
              (hit.strokeBId === bar.stroke.id && cl.metrics.some(cm => cm.stroke.id === hit.strokeAId)))
        )
          ? 0.9
          : 0;

        const score = heightBonus + narrowStemBonus + verticalZoneBonus + orderBonus + hitBonus - distCenter * 0.72;
        if (score > bestScore) {
          bestScore = score;
          bestClIdx = ci;
        }
      }

      if (bestClIdx >= 0 && bestScore > -0.2) {
        const cl = clusters[bestClIdx];
        clusters[bestClIdx] = {
          ...makeRawCluster([...cl.metrics, bar], cl.splitReason),
          hasDot: cl.hasDot,
          hasCrossbar: true,
        };
      } else {
        // Standalone dash / hyphen / 'I' bar
        clusters.push({
          ...makeRawCluster([bar], 'gap'),
          hasCrossbar: true,
        });
      }
    }

    // 9. Global Optimal 1-to-1 Dot Assignment ('i'/'j' dots)
    const claimedClusters = new Set<number>();
    const dotMatches: Array<{ dot: StrokeMetrics; clIdx: number; score: number }> = [];
    for (const dot of activeDots) {
      for (let ci = 0; ci < clusters.length; ci++) {
        const cl = clusters[ci];
        const clCenterX = (cl.minX + cl.maxX) * 0.5;
        const dx = Math.abs(dot.cx - clCenterX);
        if (dx > xHeight * 0.68) continue;
        const gapAbove = cl.minY - dot.maxY;
        if (gapAbove < -xHeight * 0.35 || gapAbove > xHeight * 0.85) continue;

        const narrowBonus = cl.width <= xHeight * 0.58 ? 0.65 : 0;
        const score = narrowBonus + 0.8 - (dx / xHeight) * 0.95 - Math.abs(gapAbove) / (xHeight * 2.4);
        if (score > 0.05) dotMatches.push({ dot, clIdx: ci, score });
      }
    }
    dotMatches.sort((a, b) => b.score - a.score);
    const assignedDots = new Set<string>();
    for (const m of dotMatches) {
      if (assignedDots.has(m.dot.stroke.id) || claimedClusters.has(m.clIdx)) continue;
      assignedDots.add(m.dot.stroke.id);
      claimedClusters.add(m.clIdx);
      const cl = clusters[m.clIdx];
      clusters[m.clIdx] = {
        ...makeRawCluster([...cl.metrics, m.dot], cl.splitReason),
        hasDot: true,
        hasCrossbar: cl.hasCrossbar,
      };
    }

    // Re-sort left to right after crossbar/dot attachment
    clusters.sort((a, b) => a.minX - b.minX);

    // 10. Convert deskewed bounds back to original canvas coordinates for accurate overlay boxes
    const rowChars: SegmentedCharBox[] = clusters.map((cl, localIdx) => {
      const ids = new Set(cl.metrics.map(m => m.stroke.id));
      const clTypes = Array.from(
        new Set(
          intersections
            .filter(h => ids.has(h.strokeAId) || ids.has(h.strokeBId))
            .map(h => h.type)
        )
      );

      // Inverse shear X = deskewedX + slantSlope * (y - refY)
      let oMinX = Infinity;
      let oMinY = Infinity;
      let oMaxX = -Infinity;
      let oMaxY = -Infinity;
      const origStrokes: HandwritingStroke[] = [];

      for (const ds of cl.strokes) {
        const pts = ds.points.map(p => ({
          ...p,
          x: p.x + slantSlope * (p.y - refY),
        }));
        origStrokes.push({ ...ds, points: pts });
        for (const p of pts) {
          if (p.x < oMinX) oMinX = p.x;
          if (p.y < oMinY) oMinY = p.y;
          if (p.x > oMaxX) oMaxX = p.x;
          if (p.y > oMaxY) oMaxY = p.y;
        }
      }

      const ar = cl.width / Math.max(1, cl.height);
      const regime = classifyAspectRegime(cl.width, cl.height, refCharWidth);
      const confidence =
        regime === 'wide' ? 0.62 : cl.splitReason === 'valley' || cl.splitReason === 'adaptive_ar' ? 0.78 : 0.9;

      const box: SegmentedCharBox = {
        index: globalCharIdx++,
        rowIndex: rowIdx,
        minX: Number.isFinite(oMinX) ? oMinX : cl.minX,
        minY: Number.isFinite(oMinY) ? oMinY : cl.minY,
        maxX: Number.isFinite(oMaxX) ? oMaxX : cl.maxX,
        maxY: Number.isFinite(oMaxY) ? oMaxY : cl.maxY,
        deskewedBounds: { minX: cl.minX, minY: cl.minY, maxX: cl.maxX, maxY: cl.maxY },
        width: cl.width,
        height: cl.height,
        aspectRatio: ar,
        regime,
        strokeCount: cl.strokes.length,
        hasDot: cl.hasDot,
        hasCrossbar: cl.hasCrossbar,
        intersectionTypes: clTypes,
        strokes: origStrokes,
        deskewedStrokes: cl.strokes,
        confidence,
        splitReason: cl.splitReason,
      };
      allChars.push(box);
      return box;
    });

    const lineBounds = boundsOfStrokes(deskewedRaw);
    allIntersections.push(...intersections);
    rowResults.push({
      rowIndex: rowIdx,
      slantSlope,
      refCharWidth,
      xHeight,
      chars: rowChars,
      intersections,
      lineDeskewedBounds: lineBounds,
      deskewedAllStrokes: deskewedRaw,
      refY,
    });
  }

  const avgSlantSlope =
    rowResults.length > 0
      ? rowResults.reduce((acc, r) => acc + r.slantSlope, 0) / rowResults.length
      : 0;
  const avgRefCharWidth =
    rowResults.length > 0
      ? rowResults.reduce((acc, r) => acc + r.refCharWidth, 0) / rowResults.length
      : 24;

  return {
    rows: rowResults,
    chars: allChars,
    intersections: allIntersections,
    avgSlantSlope,
    avgRefCharWidth,
    hasStrokes: allChars.length > 0,
  };
}

/**
 * Renders deskewed strokes to a high-contrast black-on-white canvas data URL
 * sized cleanly for Tesseract.js WASM OCR (generous white margin + sharp strokes).
 */
export function renderStrokesForOcr(
  strokes: HandwritingStroke[],
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  targetHeightPx = 112,
  padPx = 24
): string {
  if (typeof document === 'undefined' || strokes.length === 0) return '';

  const bw = Math.max(8, bounds.maxX - bounds.minX);
  const bh = Math.max(8, bounds.maxY - bounds.minY);
  const scale = Math.max(1.2, Math.min(4.0, (targetHeightPx - padPx * 2) / bh));
  const width = Math.max(64, Math.ceil(bw * scale + padPx * 2));
  const height = Math.max(targetHeightPx, Math.ceil(bh * scale + padPx * 2));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const strokePx = Math.max(3.4, Math.min(6.2, height * 0.048));
  ctx.lineWidth = strokePx;

  for (const s of strokes) {
    if (s.tool === 'marker' || s.points.length === 0) continue;
    const pts = s.points;
    if (pts.length === 1) {
      const px = padPx + (pts[0].x - bounds.minX) * scale;
      const py = padPx + (pts[0].y - bounds.minY) * scale;
      ctx.beginPath();
      ctx.arc(px, py, strokePx * 0.65, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(padPx + (pts[0].x - bounds.minX) * scale, padPx + (pts[0].y - bounds.minY) * scale);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = padPx + ((pts[i].x + pts[i + 1].x) * 0.5 - bounds.minX) * scale;
      const my = padPx + ((pts[i].y + pts[i + 1].y) * 0.5 - bounds.minY) * scale;
      ctx.quadraticCurveTo(
        padPx + (pts[i].x - bounds.minX) * scale,
        padPx + (pts[i].y - bounds.minY) * scale,
        mx,
        my
      );
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(padPx + (last.x - bounds.minX) * scale, padPx + (last.y - bounds.minY) * scale);
    ctx.stroke();
  }

  return canvas.toDataURL('image/png');
}
