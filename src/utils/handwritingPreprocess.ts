import {
  HandwritingPoint,
  HandwritingStroke,
  RulingRowGeometry,
  buildRulingRows,
} from './handwritingStorage';
import {
  LineSegmentationResult,
  segmentLineIntoCharacters,
} from './handwritingSegmentation';

export interface WordSpanGeometry {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** (minY - row.top) / (row.base - row.top). Near 0 = reaches top line (capital/ascender). */
  topRatio: number;
  /** (maxY - row.base) / max(1, row.bottom - row.base). > 0.32 = clear descender. */
  descenderRatio: number;
  hasAscender: boolean;
  hasDescender: boolean;
  startsWithTallStroke: boolean;
  isLikelyAllCaps: boolean;
  /** Rough vertical peak profile across horizontal slices ('a' ascender, 'x' x-height, 'd' descender) */
  slicePattern: string;
}

export interface LineGeometryProfile {
  rowIndex: number;
  row: RulingRowGeometry;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  slantRad: number;
  hasAscender: boolean;
  hasDescender: boolean;
  startsWithCapital: boolean;
  isLikelyAllCaps: boolean;
  /** Approximate word spans separated by horizontal ink gaps */
  wordSpans: WordSpanGeometry[];
  /** Coarse shape signature across active ink slices */
  lineSlicePattern: string;
  /** Segmented characters and stroke topology features */
  segmentation: LineSegmentationResult;
}

export interface PreprocessedLine {
  rowIndex: number;
  imageDataUrl: string;
  width: number;
  height: number;
  geometry: LineGeometryProfile;
  strokeCount: number;
}

/**
 * Filter out highlighter/marker strokes so translucent overlays never pollute OCR.
 */
export function filterInkStrokes(strokes: HandwritingStroke[]): HandwritingStroke[] {
  return strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
}

function getStrokeBounds(stroke: HandwritingStroke): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cy: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumY = 0;
  for (const pt of stroke.points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
    sumY += pt.y;
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    cy: sumY / Math.max(1, stroke.points.length),
  };
}

/**
 * Estimate dominant handwriting slant from predominantly vertical stroke segments.
 * Returns radians to deskew (positive = lean right, negated during shear).
 */
function estimateSlantAngle(strokes: HandwritingStroke[]): number {
  const angles: number[] = [];
  for (const s of strokes) {
    const pts = s.points;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      const len = Math.hypot(dx, dy);
      if (len < 3.5) continue;
      // Only consider segments that are mainly vertical (within 32deg of vertical)
      if (Math.abs(dy) < len * 0.72) continue;
      // Normalize so dy is positive (downward)
      const nx = dy < 0 ? -dx : dx;
      const ny = Math.abs(dy);
      const angle = Math.atan2(nx, ny); // positive if leaning right (/), negative if left (\)
      if (Math.abs(angle) <= 0.56) {
        angles.push(angle);
      }
    }
  }
  if (angles.length < 4) return 0;
  angles.sort((a, b) => a - b);
  const median = angles[Math.floor(angles.length / 2)];
  // Only apply gentle deskew if slant is meaningful (> ~4.5 degrees)
  if (Math.abs(median) < 0.08) return 0;
  return Math.max(-0.42, Math.min(0.42, median));
}

function deskewPoint(
  pt: HandwritingPoint,
  baseY: number,
  shearFactor: number
): { x: number; y: number } {
  return {
    x: pt.x + (pt.y - baseY) * shearFactor,
    y: pt.y,
  };
}

/**
 * Compute horizontal ink clusters (word spans) and 4-line height geometry.
 */
function analyzeLineGeometry(
  rowIndex: number,
  row: RulingRowGeometry,
  strokes: HandwritingStroke[],
  slantRad: number
): LineGeometryProfile {
  const ascHeight = Math.max(12, row.base - row.top);
  const xHeight = Math.max(8, row.base - row.mid);
  const descHeight = Math.max(8, row.bottom - row.base);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const allPts: Array<{ x: number; y: number }> = [];
  for (const s of strokes) {
    for (const pt of s.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
      allPts.push(pt);
    }
  }

  const totalW = Math.max(1, maxX - minX);
  const sliceCount = Math.max(4, Math.min(40, Math.round(totalW / Math.max(6, xHeight * 0.34))));
  const sliceW = totalW / sliceCount;

  const sliceMinY = new Array<number>(sliceCount).fill(Infinity);
  const sliceMaxY = new Array<number>(sliceCount).fill(-Infinity);
  const sliceHasInk = new Array<boolean>(sliceCount).fill(false);

  for (const pt of allPts) {
    const idx = Math.max(0, Math.min(sliceCount - 1, Math.floor((pt.x - minX) / sliceW)));
    sliceHasInk[idx] = true;
    if (pt.y < sliceMinY[idx]) sliceMinY[idx] = pt.y;
    if (pt.y > sliceMaxY[idx]) sliceMaxY[idx] = pt.y;
  }

  // Build coarse vertical shape signature across inked slices
  const buildSlicePattern = (startIdx: number, endIdx: number): string => {
    let pattern = '';
    for (let i = startIdx; i <= endIdx; i++) {
      if (!sliceHasInk[i]) continue;
      const topR = (sliceMinY[i] - row.top) / ascHeight;
      const descR = (sliceMaxY[i] - row.base) / descHeight;
      const hasA = topR < 0.32;
      const hasD = descR > 0.38;
      const ch = hasD ? 'd' : hasA ? 'a' : 'x';
      if (pattern.length === 0 || pattern[pattern.length - 1] !== ch) {
        pattern += ch;
      }
    }
    return pattern;
  };

  // Detect word gaps via empty horizontal runs wider than ~0.58 * xHeight
  const gapMinSlices = Math.max(2, Math.round((xHeight * 0.58) / sliceW));
  const rawSpans: Array<[number, number]> = [];
  let inSpan = false;
  let spanStart = 0;
  let emptyRun = 0;

  for (let i = 0; i < sliceCount; i++) {
    if (sliceHasInk[i]) {
      if (!inSpan) {
        inSpan = true;
        spanStart = i;
      }
      emptyRun = 0;
    } else if (inSpan) {
      emptyRun++;
      if (emptyRun >= gapMinSlices) {
        rawSpans.push([spanStart, i - emptyRun]);
        inSpan = false;
        emptyRun = 0;
      }
    }
  }
  if (inSpan) {
    let lastInked = sliceCount - 1;
    while (lastInked > spanStart && !sliceHasInk[lastInked]) lastInked--;
    rawSpans.push([spanStart, lastInked]);
  }

  const wordSpans: WordSpanGeometry[] = rawSpans.map(([si, ei]) => {
    let wMinY = Infinity;
    let wMaxY = -Infinity;
    let activeSlices = 0;
    let tallSlices = 0;
    let firstInkedTopRatio = 1;
    let foundFirst = false;

    for (let i = si; i <= ei; i++) {
      if (!sliceHasInk[i]) continue;
      activeSlices++;
      if (sliceMinY[i] < wMinY) wMinY = sliceMinY[i];
      if (sliceMaxY[i] > wMaxY) wMaxY = sliceMaxY[i];
      const topR = (sliceMinY[i] - row.top) / ascHeight;
      if (!foundFirst) {
        firstInkedTopRatio = topR;
        foundFirst = true;
      }
      if (topR < 0.28) tallSlices++;
    }

    const wMinX = minX + si * sliceW;
    const wMaxX = minX + (ei + 1) * sliceW;
    const topRatio = (wMinY - row.top) / ascHeight;
    const descenderRatio = (wMaxY - row.base) / descHeight;

    // Also inspect the leading stroke cluster (leftmost 16% of span) for capital detection
    const leadEndX = wMinX + Math.max(xHeight * 0.45, (wMaxX - wMinX) * 0.2);
    let leadMinY = Infinity;
    for (const pt of allPts) {
      if (pt.x >= wMinX - 2 && pt.x <= leadEndX) {
        if (pt.y < leadMinY) leadMinY = pt.y;
      }
    }
    const leadTopRatio = Number.isFinite(leadMinY)
      ? (leadMinY - row.top) / ascHeight
      : firstInkedTopRatio;

    const startsWithTallStroke = leadTopRatio < 0.24;
    const tallFraction = activeSlices > 0 ? tallSlices / activeSlices : 0;
    const isLikelyAllCaps =
      activeSlices >= 3 && tallFraction >= 0.72 && descenderRatio < 0.34;

    return {
      minX: wMinX,
      maxX: wMaxX,
      minY: wMinY,
      maxY: wMaxY,
      topRatio,
      descenderRatio,
      hasAscender: topRatio < 0.3,
      hasDescender: descenderRatio > 0.35,
      startsWithTallStroke,
      isLikelyAllCaps,
      slicePattern: buildSlicePattern(si, ei),
    };
  });

  const lineTopRatio = (minY - row.top) / ascHeight;
  const lineDescRatio = (maxY - row.base) / descHeight;
  const startsWithCapital = wordSpans[0]?.startsWithTallStroke ?? lineTopRatio < 0.24;
  const isLikelyAllCaps =
    wordSpans.length > 0 && wordSpans.every(ws => ws.isLikelyAllCaps);
  const segmentation = segmentLineIntoCharacters(strokes, row);

  return {
    rowIndex,
    row,
    minX,
    maxX,
    minY,
    maxY,
    slantRad,
    hasAscender: lineTopRatio < 0.3,
    hasDescender: lineDescRatio > 0.35,
    startsWithCapital,
    isLikelyAllCaps,
    wordSpans,
    lineSlicePattern: buildSlicePattern(0, sliceCount - 1),
    segmentation,
  };
}

/**
 * Split strokes strictly by the 4-line ruling rows, deskew lightly,
 * and render each active row as crisp black ink on pure white for TrOCR / Tesseract.
 */
export function preprocessHandwritingLines(
  strokes: HandwritingStroke[],
  rowCount: number,
  rowHeight: number,
  paddingTop = 4
): PreprocessedLine[] {
  const inkStrokes = filterInkStrokes(strokes);
  if (inkStrokes.length === 0) return [];

  const safeRowHeight = Math.max(40, rowHeight);
  const safeRowCount = Math.max(1, rowCount);
  const rows = buildRulingRows(safeRowCount, safeRowHeight, paddingTop);

  // Assign every ink stroke to its closest 4-line row by vertical centroid
  const buckets = new Map<number, HandwritingStroke[]>();
  for (const stroke of inkStrokes) {
    const b = getStrokeBounds(stroke);
    let bestRowIdx = 0;
    let bestDist = Infinity;
    for (const row of rows) {
      const center = (row.top + row.bottom) * 0.5;
      const dist = Math.abs(b.cy - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestRowIdx = row.index;
      }
    }
    const list = buckets.get(bestRowIdx) ?? [];
    list.push(stroke);
    buckets.set(bestRowIdx, list);
  }

  const orderedRows = Array.from(buckets.keys()).sort((a, b) => a - b);
  const result: PreprocessedLine[] = [];

  for (const rowIndex of orderedRows) {
    const rowStrokes = buckets.get(rowIndex);
    if (!rowStrokes || rowStrokes.length === 0) continue;

    const row = rows[rowIndex] ?? rows[0];
    const slantRad = estimateSlantAngle(rowStrokes);
    // Positive slant leans right (/): shift top points left relative to baseline
    const shearFactor = slantRad !== 0 ? Math.tan(slantRad * 0.72) : 0;

    // Compute bounds after deskew
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const deskewedStrokes: Array<{ points: Array<{ x: number; y: number }>; orig: HandwritingStroke }> = [];

    for (const s of rowStrokes) {
      const dPts = s.points.map(pt => deskewPoint(pt, row.base, shearFactor));
      for (const p of dPts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      deskewedStrokes.push({ points: dPts, orig: s });
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) continue;

    const rawW = Math.max(12, maxX - minX);
    const rawH = Math.max(16, maxY - minY);

    // Keep consistent vertical framing with generous white margins so TrOCR reads ascenders & descenders cleanly
    const frameMinY = Math.min(minY, row.mid - (row.base - row.mid) * 0.25);
    const frameMaxY = Math.max(maxY, row.base + (row.bottom - row.base) * 0.25);
    const framedH = Math.max(rawH, frameMaxY - frameMinY);

    const targetHeight = 136;
    const marginY = Math.round(targetHeight * 0.16);
    const innerH = targetHeight - marginY * 2;
    const scale = innerH / Math.max(18, framedH);

    const marginX = Math.max(26, Math.round(targetHeight * 0.24));
    const innerW = Math.max(48, Math.ceil(rawW * scale));
    const outW = Math.min(1600, innerW + marginX * 2);
    const outH = targetHeight;

    const effectiveScale = innerW + marginX * 2 > 1600 ? (1600 - marginX * 2) / rawW : scale;
    const offsetX = marginX - minX * effectiveScale;
    const offsetY =
      (outH - framedH * effectiveScale) * 0.5 - frameMinY * effectiveScale;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);

    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Normalize stroke width for crisp high-contrast ink regardless of user pen style/color
    const normalizedWidth = Math.max(3.0, Math.min(7.2, targetHeight * 0.044));

    for (const ds of deskewedStrokes) {
      const pts = ds.points;
      if (pts.length === 0) continue;
      ctx.lineWidth = normalizedWidth;
      if (pts.length === 1) {
        const px = pts[0].x * effectiveScale + offsetX;
        const py = pts[0].y * effectiveScale + offsetY;
        ctx.beginPath();
        ctx.arc(px, py, normalizedWidth * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(pts[0].x * effectiveScale + offsetX, pts[0].y * effectiveScale + offsetY);
        for (let i = 1; i < pts.length - 1; i++) {
          const x1 = pts[i].x * effectiveScale + offsetX;
          const y1 = pts[i].y * effectiveScale + offsetY;
          const x2 = pts[i + 1].x * effectiveScale + offsetX;
          const y2 = pts[i + 1].y * effectiveScale + offsetY;
          ctx.quadraticCurveTo(x1, y1, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x * effectiveScale + offsetX, last.y * effectiveScale + offsetY);
        ctx.stroke();
      }
    }

    const deskewedStrokeObjects: HandwritingStroke[] = deskewedStrokes.map(ds => ({
      ...ds.orig,
      points: ds.points.map((p, idx) => ({
        x: p.x,
        y: p.y,
        p: ds.orig.points[idx]?.p,
        t: ds.orig.points[idx]?.t,
      })),
    }));
    const geometry = analyzeLineGeometry(rowIndex, row, deskewedStrokeObjects, slantRad);

    result.push({
      rowIndex,
      imageDataUrl: canvas.toDataURL('image/png'),
      width: outW,
      height: outH,
      geometry,
      strokeCount: rowStrokes.length,
    });
  }

  return result;
}

const AMBIGUOUS_CASE_CHARS = new Set(['c', 'o', 'p', 's', 'u', 'v', 'w', 'x', 'z']);

/**
 * Use exact 4-line stroke coordinates to disambiguate uppercase vs lowercase letters
 * that look identical in cropped images without ruling lines (c/C, o/O, p/P, s/S, v/V, w/W, x/X, z/Z).
 */
export function applyGeometryCaseCorrection(
  text: string,
  geometry: LineGeometryProfile
): string {
  const cleaned = text.trim();
  if (!cleaned) return '';

  // If the entire line was clearly written in block capitals, honor it
  if (geometry.isLikelyAllCaps && /^[a-zA-Z\s'-]+$/.test(cleaned)) {
    const letters = cleaned.replace(/[^a-zA-Z]/g, '');
    if (letters.length >= 2) {
      return cleaned.toUpperCase();
    }
  }

  const tokens = cleaned.split(/\s+/);
  const correctedTokens = tokens.map((tok, idx) => {
    const span = geometry.wordSpans[idx];
    if (!tok || !span) return tok;
    const first = tok[0];
    const lowerFirst = first.toLowerCase();
    if (!AMBIGUOUS_CASE_CHARS.has(lowerFirst)) return tok;

    // Only adjust leading letter case when stroke geometry strongly disagrees
    if (span.isLikelyAllCaps && tok.length >= 2 && /^[a-zA-Z'-]+$/.test(tok)) {
      return tok.toUpperCase();
    }
    if (span.startsWithTallStroke && first === lowerFirst && idx === 0 && tok.length === 1) {
      return tok.toUpperCase();
    }
    // Single uppercase letter written clearly below the ascender top line -> lowercase
    if (!span.startsWithTallStroke && span.topRatio > 0.36 && first !== lowerFirst) {
      return lowerFirst + tok.slice(1);
    }
    return tok;
  });

  return correctedTokens.join(' ');
}
