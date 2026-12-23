/**
 * Dictionary-Free Segmentation DAG + Beam Search Decoder for Connected/Cursive Writing.
 *
 * Solves `rn <-> m`, `cl <-> d`, `vv <-> w`, `ri <-> n`, and touching/overlapping cursive
 * characters by keeping multiple competing split hypotheses alive simultaneously instead
 * of locking into a single greedy cut upfront.
 *
 * Strictly zero English dictionary usage — evaluates purely on:
 *   - Classifier log-score (stroke/DTW + MLP + CNN + evidence)
 *   - Vertical ink valley density (prefers cutting through white gaps/thin ligatures)
 *   - Pen-lift timing pause (`penLiftBeforeMs`)
 *   - Character aspect/width plausibility relative to row `xHeight`
 */
import type { HandwritingStroke } from './handwritingStorage';
import type { RulingRowLike } from './handwritingPreprocess';

export interface BeamStrokeItem {
  stroke: HandwritingStroke;
  orderIndex: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  isDot: boolean;
  isHBar: boolean;
  penLiftBeforeMs: number;
}

export interface BeamPathSummary {
  alternatePathCount: number;
  splitDecisions: number;
  bestPathScore: number;
  usedBeamOverride: boolean;
  avgBoundaryConfidence: number;
}

export interface BeamSearchResult {
  groups: BeamStrokeItem[][];
  summary: BeamPathSummary;
}

/**
 * Splits a single wide connected stroke along its cleanest vertical ink-density valley(s)
 * when curvature cusp detection alone missed a smooth ligature (e.g. cursive `rn`, `cl`, `ee`).
 */
export function splitStrokeAtVerticalValleys(
  stroke: HandwritingStroke,
  xHeight: number,
  maxSplits = 2
): HandwritingStroke[] {
  const pts = stroke.points;
  if (pts.length < 12 || stroke.tool === 'marker') return [stroke];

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
  const h = maxY - minY;
  // Only consider genuinely wide connected blobs/ligatures (>= 1.48x xHeight)
  if (w < xHeight * 1.48 || h < xHeight * 0.4) return [stroke];

  const bins = Math.min(48, Math.max(18, Math.round(w / 2.8)));
  const proj = new Float32Array(bins);
  for (let i = 1; i < pts.length; i++) {
    const x0 = pts[i - 1].x;
    const x1 = pts[i].x;
    const dist = Math.hypot(x1 - x0, pts[i].y - pts[i - 1].y);
    const xm = (x0 + x1) * 0.5;
    const bi = Math.max(0, Math.min(bins - 1, Math.floor(((xm - minX) / w) * bins)));
    proj[bi] += Math.max(0.5, dist);
  }

  // Gentle 3-tap smoothing
  const smooth = new Float32Array(bins);
  for (let i = 0; i < bins; i++) {
    const a = proj[Math.max(0, i - 1)];
    const b = proj[i];
    const c = proj[Math.min(bins - 1, i + 1)];
    smooth[i] = (a + b * 2 + c) / 4;
  }
  let maxDensity = 0.001;
  for (let i = 0; i < bins; i++) {
    if (smooth[i] > maxDensity) maxDensity = smooth[i];
  }

  const minBin = Math.floor(bins * 0.24);
  const maxBin = Math.ceil(bins * 0.76);
  const valleys: Array<{ bin: number; x: number; depth: number }> = [];

  for (let b = minBin; b <= maxBin; b++) {
    if (smooth[b] > smooth[b - 1] || smooth[b] > smooth[b + 1]) continue;
    const normVal = smooth[b] / maxDensity;
    if (normVal > 0.34) continue;
    // Ensure strong local peaks on BOTH left and right of the valley
    let leftPeak = 0;
    for (let l = Math.max(0, b - 7); l < b; l++) {
      if (smooth[l] > leftPeak) leftPeak = smooth[l];
    }
    let rightPeak = 0;
    for (let r = b + 1; r <= Math.min(bins - 1, b + 7); r++) {
      if (smooth[r] > rightPeak) rightPeak = smooth[r];
    }
    const minPeak = Math.min(leftPeak, rightPeak) / maxDensity;
    if (minPeak < 0.55) continue;
    const depth = minPeak - normVal;
    const cutX = minX + ((b + 0.5) / bins) * w;
    valleys.push({ bin: b, x: cutX, depth });
  }

  if (valleys.length === 0) return [stroke];
  valleys.sort((a, b) => b.depth - a.depth);
  const minGapX = xHeight * 0.56;
  const chosenXs: number[] = [];
  for (const v of valleys) {
    if (chosenXs.some(cx => Math.abs(cx - v.x) < minGapX)) continue;
    chosenXs.push(v.x);
    if (chosenXs.length >= maxSplits) break;
  }
  chosenXs.sort((a, b) => a - b);

  // Split polyline cleanly at crossings of each chosen valley X
  const splitIdx: number[] = [];
  for (const cx of chosenXs) {
    let bestI = -1;
    let bestDist = Infinity;
    for (let i = 3; i < pts.length - 3; i++) {
      const d = Math.abs(pts[i].x - cx);
      if (d < bestDist) {
        bestDist = d;
        bestI = i;
      }
    }
    if (bestI > 0 && bestDist < xHeight * 0.28 && !splitIdx.some(prev => Math.abs(prev - bestI) < 4)) {
      splitIdx.push(bestI);
    }
  }
  if (splitIdx.length === 0) return [stroke];
  splitIdx.sort((a, b) => a - b);

  const bounds = [0, ...splitIdx, pts.length - 1];
  const parts: HandwritingStroke[] = [];
  for (let p = 0; p < bounds.length - 1; p++) {
    const slice = pts.slice(bounds[p], bounds[p + 1] + 1);
    if (slice.length < 2) continue;
    parts.push({
      ...stroke,
      id: `${stroke.id}_v${p}`,
      points: slice,
    });
  }
  return parts.length >= 2 ? parts : [stroke];
}

function groupBounds(items: BeamStrokeItem[]): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const it of items) {
    if (it.minX < minX) minX = it.minX;
    if (it.maxX > maxX) maxX = it.maxX;
    if (it.minY < minY) minY = it.minY;
    if (it.maxY > maxY) maxY = it.maxY;
  }
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

/**
 * Runs a dictionary-free Beam Search over a left-to-right segmentation DAG of row strokes.
 * Compares merging vs splitting consecutive stroke groups using classifier scores + geometry +
 * pen-lift pause cues to pick the globally most coherent character sequence.
 */
export function runSegmentationBeamSearch(
  items: BeamStrokeItem[],
  row: RulingRowLike,
  scoreGroup: (group: BeamStrokeItem[]) => { score: number; char: string },
  options?: {
    beamWidth?: number;
    maxSpan?: number;
  }
): BeamSearchResult {
  const n = items.length;
  if (n === 0) {
    return {
      groups: [],
      summary: {
        alternatePathCount: 0,
        splitDecisions: 0,
        bestPathScore: 0,
        usedBeamOverride: false,
        avgBoundaryConfidence: 1,
      },
    };
  }
  if (n === 1) {
    const s = scoreGroup(items);
    return {
      groups: [items],
      summary: {
        alternatePathCount: 1,
        splitDecisions: 0,
        bestPathScore: s.score,
        usedBeamOverride: false,
        avgBoundaryConfidence: s.score,
      },
    };
  }

  const beamWidth = options?.beamWidth ?? 8;
  const maxSpan = Math.min(n, options?.maxSpan ?? 5);
  const xHeight = Math.max(12, row.base - row.mid);

  // Order spatially left-to-right (dots/crossbars attach naturally via span scoring)
  const ordered = [...items].sort((a, b) => a.minX - b.minX || a.orderIndex - b.orderIndex);
  const spanCache = new Map<string, { score: number; char: string }>();
  const getSpanScore = (i: number, j: number) => {
    const key = `${i}:${j}`;
    const cached = spanCache.get(key);
    if (cached) return cached;
    const val = scoreGroup(ordered.slice(i, j));
    spanCache.set(key, val);
    return val;
  };

  interface BeamState {
    pos: number;
    totalScore: number;
    groups: BeamStrokeItem[][];
    splits: number;
    sumConf: number;
  }

  let beam: BeamState[] = [{ pos: 0, totalScore: 0, groups: [], splits: 0, sumConf: 0 }];
  let totalPathsExplored = 0;

  for (let pos = 0; pos < n; pos++) {
    const advancing = beam.filter(b => b.pos === pos);
    const resting = beam.filter(b => b.pos > pos);
    if (advancing.length === 0) {
      beam = resting;
      continue;
    }
    const nextCandidates: BeamState[] = [...resting];

    for (const state of advancing) {
      for (let end = pos + 1; end <= Math.min(n, pos + maxSpan); end++) {
        const slice = ordered.slice(pos, end);
        const gb = groupBounds(slice);

        // Hard sanity cap so we never fuse half a sentence into one glyph
        if (slice.length > 1 && gb.width > xHeight * 2.15) {
          // Always allow pure crossbar/dot additions
          const allHelper = slice.slice(1).every(s => s.isDot || s.isHBar);
          if (!allHelper) continue;
        }

        // Geometric plausibility penalty for implausibly wide/narrow single-glyph spans
        let geomBias = 0;
        const relW = gb.width / xHeight;
        if (relW > 1.55) geomBias -= (relW - 1.55) * 0.24;
        if (slice.length > 1) {
          // Reward grouping strokes that overlap strongly in X or include dots/crossbars
          const hasHelper = slice.some(s => s.isDot || s.isHBar);
          if (hasHelper) geomBias += 0.08;
          // Penalize merging across a big horizontal whitespace gap
          let maxInternalGap = 0;
          for (let k = 1; k < slice.length; k++) {
            const g = slice[k].minX - slice[k - 1].maxX;
            if (g > maxInternalGap) maxInternalGap = g;
          }
          if (maxInternalGap > xHeight * 0.22 && !hasHelper) {
            geomBias -= (maxInternalGap / xHeight) * 0.42;
          }
        }

        // Boundary separation bonus between previous group and this group
        if (state.groups.length > 0) {
          const prevGrp = state.groups[state.groups.length - 1];
          const prevB = groupBounds(prevGrp);
          const gap = gb.minX - prevB.maxX;
          const penLift = slice[0].penLiftBeforeMs;
          if (gap > xHeight * 0.06) geomBias += Math.min(0.08, (gap / xHeight) * 0.16);
          if (penLift >= 140) geomBias += Math.min(0.06, penLift / 1600);
          // Mild penalty for cutting directly across strongly overlapping non-helper strokes
          if (gap < -xHeight * 0.18 && !slice[0].isDot && !slice[0].isHBar) {
            geomBias -= Math.min(0.28, Math.abs(gap / xHeight) * 0.55);
          }
        }

        const evalRes = getSpanScore(pos, end);
        // Gentle per-character parsimony penalty discourages shattering one 'm'/'w' into 3 pieces
        const parsimony = -0.09;
        const stepScore = evalRes.score + geomBias + parsimony;

        totalPathsExplored++;
        nextCandidates.push({
          pos: end,
          totalScore: state.totalScore + stepScore,
          groups: [...state.groups, slice],
          splits: state.splits + (slice.some(s => s.stroke.id.includes('_sp') || s.stroke.id.includes('_v')) ? 1 : 0),
          sumConf: state.sumConf + evalRes.score,
        });
      }
    }

    // Prune bucketed by end position so diverse segment counts stay alive until the end
    const byPos = new Map<number, BeamState[]>();
    for (const c of nextCandidates) {
      const arr = byPos.get(c.pos);
      if (arr) arr.push(c);
      else byPos.set(c.pos, [c]);
    }
    const kept: BeamState[] = [];
    for (const arr of byPos.values()) {
      arr.sort((a, b) => b.totalScore - a.totalScore);
      kept.push(...arr.slice(0, beamWidth));
    }
    beam = kept;
  }

  const completed = beam.filter(b => b.pos === n).sort((a, b) => b.totalScore - a.totalScore);
  const winner = completed[0];
  if (!winner) {
    return {
      groups: [ordered],
      summary: {
        alternatePathCount: totalPathsExplored,
        splitDecisions: 0,
        bestPathScore: 0,
        usedBeamOverride: false,
        avgBoundaryConfidence: 0,
      },
    };
  }

  return {
    groups: winner.groups,
    summary: {
      alternatePathCount: totalPathsExplored,
      splitDecisions: winner.splits,
      bestPathScore: Math.round((winner.totalScore / Math.max(1, winner.groups.length)) * 1000) / 1000,
      usedBeamOverride: completed.length > 1 && winner.groups.length !== n,
      avgBoundaryConfidence: Math.round((winner.sumConf / Math.max(1, winner.groups.length)) * 1000) / 1000,
    },
  };
}
