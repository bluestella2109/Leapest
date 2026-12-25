import type { HandwritingStroke, RulingRowGeometry } from './handwritingStorage';
import {
  CharacterTopology,
  LineTopologySummary,
  extractCharacterTopology,
  isCrossbarStroke,
  isDotStroke,
  summarizeLineTopology,
} from './handwritingTopology';

export interface SegmentedCharacter {
  index: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  strokes: HandwritingStroke[];
  /** True if this segment was produced by splitting a connected/cursive stroke blob */
  wasLigatureSplit: boolean;
  topology: CharacterTopology;
}

export interface LineSegmentationResult {
  characters: SegmentedCharacter[];
  summary: LineTopologySummary;
  /** Number of ligature split points detected inside slightly connected handwriting */
  ligatureSplitCount: number;
}

interface StrokeSpan {
  stroke: HandwritingStroke;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cx: number;
  cy: number;
  isDot: boolean;
  isBar: boolean;
}

function measureStrokeSpan(stroke: HandwritingStroke, xHeight: number): StrokeSpan {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of stroke.points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  return {
    stroke,
    minX,
    maxX,
    minY,
    maxY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
    isDot: isDotStroke(stroke, xHeight),
    isBar: isCrossbarStroke(stroke, xHeight),
  };
}

/**
 * Find vertical projection valleys & horizontal ligature cuts inside a wide connected stroke cluster.
 * Returns X cut coordinates sorted ascending.
 */
function findLigatureSplitXs(
  cluster: StrokeSpan[],
  row: RulingRowGeometry
): number[] {
  const xHeight = Math.max(10, row.base - row.mid);
  let minX = Infinity;
  let maxX = -Infinity;
  for (const s of cluster) {
    if (s.minX < minX) minX = s.minX;
    if (s.maxX > maxX) maxX = s.maxX;
  }
  const width = maxX - minX;
  // Only split clusters genuinely wider than a single wide letter ('m'/'w')
  if (width < xHeight * 1.32) return [];

  const binSize = Math.max(2, xHeight * 0.09);
  const numBins = Math.max(12, Math.min(200, Math.ceil(width / binSize)));
  const density = new Float32Array(numBins);
  const crossingCount = new Float32Array(numBins);
  const midZoneHits = new Float32Array(numBins);

  // Rasterize stroke segments into vertical density & crossing-count bins
  for (const s of cluster) {
    if (s.isDot) continue;
    const pts = s.stroke.points;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(len / (binSize * 0.5)));
      // Slope near horizontal indicates a connecting ligature stroke!
      const isFlatLigature = Math.abs(dy) <= Math.abs(dx) * 0.65;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const px = p0.x + dx * t;
        const py = p0.y + dy * t;
        const bin = Math.max(0, Math.min(numBins - 1, Math.floor((px - minX) / binSize)));
        density[bin] += 1 / steps;
        if (isFlatLigature && py >= row.mid - xHeight * 0.1 && py <= row.base + xHeight * 0.12) {
          midZoneHits[bin] += 1 / steps;
        }
      }
      // Count how many distinct vertical strokes pass through each x-bin (minimum = ligature gap)
      const b0 = Math.max(0, Math.min(numBins - 1, Math.floor((p0.x - minX) / binSize)));
      const b1 = Math.max(0, Math.min(numBins - 1, Math.floor((p1.x - minX) / binSize)));
      const lo = Math.min(b0, b1);
      const hi = Math.max(b0, b1);
      for (let b = lo; b <= hi; b++) {
        crossingCount[b] += Math.abs(dy) > Math.abs(dx) * 0.5 ? 1 : 0.25;
      }
    }
  }

  // Smooth density slightly with 3-tap box filter
  const smoothed = new Float32Array(numBins);
  for (let i = 0; i < numBins; i++) {
    const l = density[Math.max(0, i - 1)];
    const c = density[i];
    const r = density[Math.min(numBins - 1, i + 1)];
    smoothed[i] = (l + c * 2 + r) * 0.25;
  }

  let peak = 0;
  for (let i = 0; i < numBins; i++) {
    if (smoothed[i] > peak) peak = smoothed[i];
  }
  if (peak <= 0.01) return [];

  // Score every column as a candidate cut point:
  // low ink density + low vertical stroke crossings + ligature stroke presence = great split!
  const edgePad = Math.max(2, Math.floor((xHeight * 0.32) / binSize));
  const minCutSpacing = Math.max(4, Math.floor((xHeight * 0.44) / binSize));

  const candidateBins: Array<{ bin: number; score: number }> = [];
  for (let i = edgePad; i < numBins - edgePad; i++) {
    const isLocalMin =
      smoothed[i] <= smoothed[i - 1] && smoothed[i] <= smoothed[i + 1];
    if (!isLocalMin) continue;

    const relDensity = smoothed[i] / peak;
    if (relDensity > 0.48) continue;

    const ligatureBonus = midZoneHits[i] > 0 ? 0.18 : 0;
    const lowCrossBonus = crossingCount[i] <= 1.2 ? 0.22 : 0;
    const score = (1 - relDensity) + ligatureBonus + lowCrossBonus;
    candidateBins.push({ bin: i, score });
  }

  candidateBins.sort((a, b) => b.score - a.score);
  const chosenBins: number[] = [];
  const maxSplits = Math.max(1, Math.min(12, Math.floor(width / (xHeight * 0.62))));

  for (const cand of candidateBins) {
    if (chosenBins.length >= maxSplits) break;
    if (chosenBins.every(b => Math.abs(b - cand.bin) >= minCutSpacing)) {
      chosenBins.push(cand.bin);
    }
  }

  chosenBins.sort((a, b) => a - b);
  return chosenBins.map(b => minX + (b + 0.5) * binSize);
}

/**
 * Split a group of strokes at sorted X cut coordinates, clipping segments cleanly so
 * each segmented character receives its exact sub-strokes for topological feature extraction.
 */
function sliceStrokesAtCutXs(
  strokes: HandwritingStroke[],
  cutXs: number[]
): HandwritingStroke[][] {
  const numBuckets = cutXs.length + 1;
  const buckets: HandwritingStroke[][] = Array.from({ length: numBuckets }, () => []);

  const bucketForX = (x: number): number => {
    let idx = 0;
    while (idx < cutXs.length && x >= cutXs[idx]) idx++;
    return idx;
  };

  for (const stroke of strokes) {
    const pts = stroke.points;
    if (pts.length === 0) continue;

    let currentBucket = bucketForX(pts[0].x);
    let currentPts = [pts[0]];

    for (let i = 1; i < pts.length; i++) {
      const b = bucketForX(pts[i].x);
      if (b === currentBucket) {
        currentPts.push(pts[i]);
      } else {
        if (currentPts.length >= 1) {
          buckets[currentBucket].push({
            ...stroke,
            id: `${stroke.id}-s${currentBucket}-${i}`,
            points: currentPts,
          });
        }
        currentBucket = b;
        currentPts = [pts[i]];
      }
    }
    if (currentPts.length >= 1) {
      buckets[currentBucket].push({
        ...stroke,
        id: `${stroke.id}-s${currentBucket}-end`,
        points: currentPts,
      });
    }
  }

  return buckets.filter(b => b.length > 0);
}

/**
 * Hybrid 3-cue character segmentation algorithm:
 *  1. Connected-component X-overlap grouping (with adaptive hysteresis)
 *  2. Automatic attachment of floating i/j dots & t/f crossbars to nearest stem
 *  3. Vertical projection valley + horizontal ligature cut splitting for slightly connected words
 */
export function segmentLineIntoCharacters(
  strokes: HandwritingStroke[],
  row: RulingRowGeometry
): LineSegmentationResult {
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0) {
    return {
      characters: [],
      summary: summarizeLineTopology([]),
      ligatureSplitCount: 0,
    };
  }

  const xHeight = Math.max(10, row.base - row.mid);
  const spans = inkStrokes.map(s => measureStrokeSpan(s, xHeight));

  // Separate primary body strokes from floating dots / crossbars so they don't merge adjacent letters
  const bodySpans: StrokeSpan[] = [];
  const floatingSpans: StrokeSpan[] = [];
  for (const sp of spans) {
    if (sp.isDot || (sp.isBar && sp.cy <= row.mid + xHeight * 0.45)) {
      floatingSpans.push(sp);
    } else {
      bodySpans.push(sp);
    }
  }

  // Fallback if user only wrote dots/bars
  if (bodySpans.length === 0) {
    bodySpans.push(...floatingSpans);
    floatingSpans.length = 0;
  }

  bodySpans.sort((a, b) => a.minX - b.minX);

  // Step 1: Group horizontally overlapping body strokes into preliminary clusters
  const clusters: StrokeSpan[][] = [];
  const overlapTolerance = xHeight * 0.08;

  for (const sp of bodySpans) {
    const prev = clusters[clusters.length - 1];
    if (!prev) {
      clusters.push([sp]);
      continue;
    }
    let prevMaxX = -Infinity;
    for (const p of prev) {
      if (p.maxX > prevMaxX) prevMaxX = p.maxX;
    }
    if (sp.minX <= prevMaxX + overlapTolerance) {
      prev.push(sp);
    } else {
      clusters.push([sp]);
    }
  }

  // Step 2: Attach each floating dot or crossbar to its closest horizontal stem cluster
  for (const fl of floatingSpans) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < clusters.length; i++) {
      let cMinX = Infinity;
      let cMaxX = -Infinity;
      for (const p of clusters[i]) {
        if (p.minX < cMinX) cMinX = p.minX;
        if (p.maxX > cMaxX) cMaxX = p.maxX;
      }
      const distX =
        fl.cx < cMinX ? cMinX - fl.cx : fl.cx > cMaxX ? fl.cx - cMaxX : 0;
      if (distX < bestDist) {
        bestDist = distX;
        bestIdx = i;
      }
    }
    clusters[bestIdx].push(fl);
  }

  // Step 3: Split wide connected/cursive clusters using projection valleys + ligature cuts
  const characters: SegmentedCharacter[] = [];
  let ligatureSplitCount = 0;

  for (const cluster of clusters) {
    const cutXs = findLigatureSplitXs(cluster, row);
    const rawStrokes = cluster.map(c => c.stroke);

    if (cutXs.length > 0) {
      ligatureSplitCount += cutXs.length;
      const slicedGroups = sliceStrokesAtCutXs(rawStrokes, cutXs);
      for (const group of slicedGroups) {
        const topology = extractCharacterTopology(group, row);
        characters.push({
          index: characters.length,
          minX: topology.minX,
          maxX: topology.maxX,
          minY: topology.minY,
          maxY: topology.maxY,
          strokes: group,
          wasLigatureSplit: true,
          topology,
        });
      }
    } else {
      const topology = extractCharacterTopology(rawStrokes, row);
      characters.push({
        index: characters.length,
        minX: topology.minX,
        maxX: topology.maxX,
        minY: topology.minY,
        maxY: topology.maxY,
        strokes: rawStrokes,
        wasLigatureSplit: false,
        topology,
      });
    }
  }

  // Step 4: Drop degenerate microscopic stray specs while keeping valid narrow letters
  const cleanedChars = characters.filter(
    ch => ch.topology.totalArcLength >= 2.5 || ch.topology.hasFloatingDot
  );

  const finalChars = (cleanedChars.length > 0 ? cleanedChars : characters).map((c, idx) => ({
    ...c,
    index: idx,
  }));

  const summary = summarizeLineTopology(finalChars.map(c => c.topology));

  return {
    characters: finalChars,
    summary,
    ligatureSplitCount,
  };
}
