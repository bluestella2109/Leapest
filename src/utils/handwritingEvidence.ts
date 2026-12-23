/**
 * Multi-angle geometric, topological, and structural evidence extractor
 * for English handwriting recognition ("判断材料").
 *
 * Extracts 16+ deterministic signals from each character cluster so candidate
 * ranking can cross-check shape, symmetry, center of mass, open direction,
 * crossings, endpoints, corners, straightness, loops, dots, crossbars, and
 * 4-line zone placement — and surfaces every signal transparently in the UI.
 */

export type OpenSide = 'right' | 'left' | 'top' | 'bottom' | 'closed' | 'mixed';

export interface CharEvidenceFeatures {
  /** Width / height ratio */
  aspectRatio: number;
  /** Number of enclosed loops/holes (0, 1, 2+) */
  holes: number;
  /** Small upper dot (i, j) */
  hasUpperDot: boolean;
  /** Horizontal bar across stem/body (t, f, T, H, A, E, F) */
  hasCrossbar: boolean;
  /** Horizontal ink symmetry [0..1] (1 = perfectly symmetric left vs right) */
  symmetryLR: number;
  /** Vertical ink symmetry [0..1] (1 = perfectly symmetric top vs bottom) */
  symmetryTB: number;
  /** Horizontal center of mass [0..1] (0 = left, 1 = right) */
  centerOfMassX: number;
  /** Vertical center of mass [0..1] (0 = top, 1 = bottom) */
  centerOfMassY: number;
  /** Direction where the character opens outward */
  openSide: OpenSide;
  /** Border-opening depth ratios [0..1] */
  openRight: number;
  openLeft: number;
  openTop: number;
  openBottom: number;
  /** Number of stroke-stroke or self-crossings */
  crossingCount: number;
  /** Number of open stroke endpoints (non-dot strokes whose tips stay free) */
  endpointCount: number;
  /** Number of sharp directional corners (>52 deg turn) */
  cornerCount: number;
  /** Mean stroke straightness [0..1] (1 = straight line, 0 = tight loop/curve) */
  straightness: number;
  /** Normalized ink curvature index [0..1] (1 = strongly curved) */
  curvature: number;
  /** Left-vs-right ink mass balance [-1..+1] (negative = left heavy, positive = right heavy) */
  horizontalBalance: number;
  /** Top-vs-bottom ink mass balance [-1..+1] (negative = top heavy, positive = bottom heavy) */
  verticalBalance: number;
  /** Fraction of ink in upper / middle / descender 4-line zones */
  upperInkRatio: number;
  midInkRatio: number;
  descInkRatio: number;
  /** Normalized 4-line top/bottom coordinates (top=0, mid=0.35, base=0.75, bottom=1.0) */
  normTop: number;
  normBot: number;
  /** Total stroke count */
  strokeCount: number;
  /** Concise Japanese labels summarizing standout cues for UI inspection */
  tags: string[];
}

export interface CharEvidenceScoreResult {
  /** Signed calibration adjustment added to candidate score (approx -0.14..+0.14) */
  delta: number;
  /** Normalized multi-angle agreement score in [0..1] */
  evidenceScore: number;
  /** Short Japanese matched cues for UI inspection */
  matchedTags: string[];
  /** Short Japanese conflicted cues for UI inspection */
  mismatchedTags: string[];
}

export interface WordEvidenceSummary {
  charCount: number;
  totalStrokes: number;
  avgStraightness: number;
  avgSymmetryLR: number;
  avgCurvature: number;
  loopCharCount: number;
  dotCharCount: number;
  crossbarCharCount: number;
  crossingTotal: number;
  cornerTotal: number;
  /** Spacing consistency [0..1] across characters (1 = very even spacing) */
  spacingUniformity: number;
  /** X-height / bounding-height consistency [0..1] */
  heightConsistency: number;
  /** Compact human-readable cues */
  tags: string[];
}

export interface EvidenceStrokeInput {
  pts: Array<[number, number]>;
  isDot: boolean;
}

export interface EvidenceRulingInput {
  normTop: number;
  normBot: number;
  upperInkRatio: number;
  midInkRatio: number;
  descInkRatio: number;
}

const SYM_LR_CHARS = new Set(['A', 'H', 'I', 'M', 'O', 'T', 'U', 'V', 'W', 'X', 'Y', 'o', 'v', 'w', 'x', 'i', 'l', 'm', 'u']);
const ASYM_LR_CHARS = new Set(['b', 'd', 'p', 'q', 'a', 'e', 'g', 'j', 'k', 'r', 's', 'c', 'f', 'h', 'B', 'C', 'D', 'E', 'F', 'G', 'J', 'K', 'L', 'P', 'Q', 'R', 'S', 'Z', 'z']);
const SYM_TB_CHARS = new Set(['B', 'C', 'D', 'E', 'H', 'I', 'K', 'O', 'X', 'c', 'o', 'x', 'l', 'z', 's']);

const LEFT_HEAVY_CHARS = new Set(['b', 'p', 'k', 'h', 'r', 'B', 'D', 'E', 'F', 'K', 'L', 'P', 'R', 'f']);
const RIGHT_HEAVY_CHARS = new Set(['d', 'q', 'J', 'j', 'a', 'g']);

const TOP_HEAVY_CHARS = new Set(['T', 'F', 'P', 'Y', 'V', 'W', 'p', 'q', 'f', 'y']);
const BOTTOM_HEAVY_CHARS = new Set(['L', 'A', 'b', 'd', 'h', 'u', 'U', 'a', 'g', 'j']);

const OPEN_RIGHT_CHARS = new Set(['c', 'C', 'e', 'E', 'F', 'G', 'L', 'r', 'f', 'K', 'k']);
const OPEN_LEFT_CHARS = new Set(['J', 'j', 'q', 'g', 'd', 'a']);
const OPEN_TOP_CHARS = new Set(['u', 'U', 'v', 'V', 'w', 'W', 'y', 'Y', 'H']);
const OPEN_BOTTOM_CHARS = new Set(['n', 'm', 'h', 'A', 'r']);
const CLOSED_CHARS = new Set(['o', 'O', 'D', 'B', 'b', 'd', 'p', 'q', 'a', 'g', 'e', 'R', 'P', 'Q']);

const CROSSING_CHARS = new Set(['x', 'X', 't', 'f', 'A', 'k', 'K', 'H', 'E', 'F', 'R', 'P', 'B', 'T']);
const NON_CROSSING_CHARS = new Set(['o', 'O', 'c', 'C', 'u', 'U', 'v', 'V', 'w', 'W', 'l', 'I', 's', 'S', 'z', 'Z', 'n', 'm', 'L', 'J', 'j', 'i', 'r']);

const SHARP_CORNER_CHARS = new Set(['v', 'V', 'w', 'W', 'z', 'Z', 'M', 'N', 'L', 'E', 'F', 'T', 'A', 'K', 'k', 'x', 'X', 'H', 'Y']);
const CURVED_CHARS = new Set(['o', 'O', 'c', 'C', 's', 'S', 'u', 'U', 'a', 'e', 'g', 'b', 'd', 'p', 'q', 'n', 'm', 'j', 'G', 'Q', 'D']);

const STRAIGHT_DOMINANT_CHARS = new Set(['I', 'l', 'L', 'T', 'H', 'E', 'F', 'X', 'x', 'Z', 'z', 'V', 'v', 'W', 'w', 'M', 'N', 'K', 'k', 'A', 'Y', 't', 'i']);
const HIGH_ENDPOINT_CHARS = new Set(['E', 'F', 'H', 'K', 'k', 'T', 'X', 'x', 't', 'f', 'Y', 'y', 'A', 'R', 'm', 'w', 'W', 'M', 'N', 'h', 'n']);
const ZERO_ONE_ENDPOINT_CHARS = new Set(['o', 'O', 'D', 'B', 'P', 'Q']);

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function segmentsIntersect(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: [number, number]
): boolean {
  const cross = (p: [number, number], q: [number, number], r: [number, number]) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function computeSymmetry(grid: Float32Array, size: number, mode: 'lr' | 'tb'): number {
  let num = 0;
  let denom = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = grid[y * size + x];
      const b =
        mode === 'lr'
          ? grid[y * size + (size - 1 - x)]
          : grid[(size - 1 - y) * size + x];
      num += Math.min(a, b);
      denom += Math.max(a, b);
    }
  }
  return denom > 1e-5 ? clamp01(num / denom) : 0;
}

/**
 * Estimates how "open" each side of a character is by probing rays inward from
 * the center of each border edge until ink is encountered.
 */
function computeOpenness(grid: Float32Array, size: number): {
  openRight: number;
  openLeft: number;
  openTop: number;
  openBottom: number;
  openSide: OpenSide;
} {
  const thresh = 0.24;
  const bandStart = Math.floor(size * 0.28);
  const bandEnd = Math.ceil(size * 0.72);
  const bandCount = Math.max(1, bandEnd - bandStart);

  let openL = 0;
  let openR = 0;
  let openT = 0;
  let openB = 0;

  for (let y = bandStart; y < bandEnd; y++) {
    let hitL = size * 0.5;
    for (let x = 0; x < size; x++) {
      if (grid[y * size + x] >= thresh) {
        hitL = x;
        break;
      }
    }
    openL += Math.min(1, hitL / (size * 0.5));

    let hitR = size * 0.5;
    for (let x = size - 1; x >= 0; x--) {
      if (grid[y * size + x] >= thresh) {
        hitR = size - 1 - x;
        break;
      }
    }
    openR += Math.min(1, hitR / (size * 0.5));
  }

  for (let x = bandStart; x < bandEnd; x++) {
    let hitT = size * 0.5;
    for (let y = 0; y < size; y++) {
      if (grid[y * size + x] >= thresh) {
        hitT = y;
        break;
      }
    }
    openT += Math.min(1, hitT / (size * 0.5));

    let hitB = size * 0.5;
    for (let y = size - 1; y >= 0; y--) {
      if (grid[y * size + x] >= thresh) {
        hitB = size - 1 - y;
        break;
      }
    }
    openB += Math.min(1, hitB / (size * 0.5));
  }

  const openLeft = clamp01(openL / bandCount);
  const openRight = clamp01(openR / bandCount);
  const openTop = clamp01(openT / bandCount);
  const openBottom = clamp01(openB / bandCount);

  const pairs: Array<{ side: OpenSide; val: number }> = [
    { side: 'right' as OpenSide, val: openRight },
    { side: 'left' as OpenSide, val: openLeft },
    { side: 'top' as OpenSide, val: openTop },
    { side: 'bottom' as OpenSide, val: openBottom },
  ].sort((a, b) => b.val - a.val);

  let openSide: OpenSide = 'closed';
  if (pairs[0].val >= 0.42 && pairs[0].val - pairs[1].val >= 0.14) {
    openSide = pairs[0].side;
  } else if (pairs[0].val >= 0.48) {
    openSide = 'mixed';
  }
  return { openRight, openLeft, openTop, openBottom, openSide };
}

/**
 * Extracts 16+ geometric and topological evidence signals from one character.
 */
export function extractCharEvidence(
  stretchGrid: Float32Array,
  gridSize: number,
  strokes: EvidenceStrokeInput[],
  meta: {
    aspectRatio: number;
    holes: number;
    hasUpperDot: boolean;
    hasCrossbar: boolean;
    ruling: EvidenceRulingInput;
  }
): CharEvidenceFeatures {
  // 1. Center of mass & left/right, top/bottom ink balance
  let mass = 0;
  let sumX = 0;
  let sumY = 0;
  let leftMass = 0;
  let rightMass = 0;
  let topMass = 0;
  let botMass = 0;
  const half = gridSize * 0.5;

  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const v = stretchGrid[y * gridSize + x];
      if (v <= 0.05) continue;
      mass += v;
      sumX += v * ((x + 0.5) / gridSize);
      sumY += v * ((y + 0.5) / gridSize);
      if (x + 0.5 < half) leftMass += v;
      else rightMass += v;
      if (y + 0.5 < half) topMass += v;
      else botMass += v;
    }
  }

  const centerOfMassX = mass > 1e-5 ? clamp01(sumX / mass) : 0.5;
  const centerOfMassY = mass > 1e-5 ? clamp01(sumY / mass) : 0.5;
  const horizontalBalance = mass > 1e-5 ? Math.max(-1, Math.min(1, (rightMass - leftMass) / mass)) : 0;
  const verticalBalance = mass > 1e-5 ? Math.max(-1, Math.min(1, (botMass - topMass) / mass)) : 0;

  // 2. Symmetry
  const symmetryLR = computeSymmetry(stretchGrid, gridSize, 'lr');
  const symmetryTB = computeSymmetry(stretchGrid, gridSize, 'tb');

  // 3. Openness
  const { openRight, openLeft, openTop, openBottom, openSide } = computeOpenness(stretchGrid, gridSize);

  // 4. Stroke geometry: crossings, corners, endpoints, straightness, curvature
  const nonDotStrokes = strokes.filter(s => !s.isDot && s.pts.length >= 2);
  let totalPathLen = 0;
  let totalNetLen = 0;
  let cornerCount = 0;
  let totalTurnRad = 0;
  let crossingCount = 0;

  // Downsample segments lightly for O(S^2) crossing check
  const segList: Array<{ strokeIdx: number; segIdx: number; a: [number, number]; b: [number, number] }> = [];
  for (let si = 0; si < nonDotStrokes.length; si++) {
    const pts = nonDotStrokes[si].pts;
    const step = Math.max(1, Math.floor(pts.length / 10));
    const sampled: Array<[number, number]> = [];
    for (let i = 0; i < pts.length; i += step) sampled.push(pts[i]);
    if (sampled[sampled.length - 1] !== pts[pts.length - 1]) sampled.push(pts[pts.length - 1]);

    let sLen = 0;
    for (let i = 1; i < sampled.length; i++) {
      sLen += Math.hypot(sampled[i][0] - sampled[i - 1][0], sampled[i][1] - sampled[i - 1][1]);
      segList.push({ strokeIdx: si, segIdx: i - 1, a: sampled[i - 1], b: sampled[i] });
    }
    const net = Math.hypot(
      sampled[sampled.length - 1][0] - sampled[0][0],
      sampled[sampled.length - 1][1] - sampled[0][1]
    );
    totalPathLen += sLen;
    totalNetLen += net;

    // Sharp corner & curvature accumulation
    let prevAngle: number | null = null;
    for (let i = 1; i < sampled.length; i++) {
      const dx = sampled[i][0] - sampled[i - 1][0];
      const dy = sampled[i][1] - sampled[i - 1][1];
      if (dx * dx + dy * dy < 0.0008) continue;
      const ang = Math.atan2(dy, dx);
      if (prevAngle !== null) {
        let diff = Math.abs(ang - prevAngle);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        totalTurnRad += diff;
        if (diff >= 0.91) cornerCount++; // >= ~52 degrees
      }
      prevAngle = ang;
    }
  }

  for (let i = 0; i < segList.length; i++) {
    for (let j = i + 1; j < segList.length; j++) {
      const s1 = segList[i];
      const s2 = segList[j];
      // Skip adjacent segments in the same stroke
      if (s1.strokeIdx === s2.strokeIdx && Math.abs(s1.segIdx - s2.segIdx) <= 1) continue;
      if (segmentsIntersect(s1.a, s1.b, s2.a, s2.b)) {
        crossingCount++;
        if (crossingCount >= 8) break;
      }
    }
    if (crossingCount >= 8) break;
  }

  // Free endpoints: count tips that don't touch any other stroke point / tip
  const tips: Array<{ strokeIdx: number; pt: [number, number] }> = [];
  for (let si = 0; si < nonDotStrokes.length; si++) {
    const pts = nonDotStrokes[si].pts;
    tips.push({ strokeIdx: si, pt: pts[0] });
    tips.push({ strokeIdx: si, pt: pts[pts.length - 1] });
  }
  let endpointCount = 0;
  for (const tip of tips) {
    let touchesOther = false;
    for (let si = 0; si < nonDotStrokes.length; si++) {
      const pts = nonDotStrokes[si].pts;
      if (si === tip.strokeIdx) {
        // Check closed single stroke (start touches end)
        const otherEnd = tip.pt === pts[0] ? pts[pts.length - 1] : pts[0];
        if (Math.hypot(tip.pt[0] - otherEnd[0], tip.pt[1] - otherEnd[1]) < 0.16) {
          touchesOther = true;
          break;
        }
        continue;
      }
      for (let k = 0; k < pts.length; k++) {
        if (Math.hypot(tip.pt[0] - pts[k][0], tip.pt[1] - pts[k][1]) < 0.16) {
          touchesOther = true;
          break;
        }
      }
      if (touchesOther) break;
    }
    if (!touchesOther) endpointCount++;
  }

  const straightness = totalPathLen > 1e-4 ? clamp01(totalNetLen / totalPathLen) : 1;
  const curvature = clamp01(totalTurnRad / Math.max(1, nonDotStrokes.length) / (Math.PI * 1.65));

  // Build concise human-readable tags describing this character's strongest cues
  const tags: string[] = [];
  if (meta.holes >= 2) tags.push('二重ループ');
  else if (meta.holes === 1) tags.push('ループあり');
  if (meta.hasUpperDot) tags.push('上点');
  if (meta.hasCrossbar) tags.push('横棒');
  if (crossingCount >= 1) tags.push(`交差${crossingCount}`);
  if (cornerCount >= 2) tags.push(`角${cornerCount}`);
  if (symmetryLR >= 0.72) tags.push('左右対称');
  if (symmetryTB >= 0.72) tags.push('上下対称');
  if (openSide === 'right') tags.push('右開き');
  else if (openSide === 'left') tags.push('左開き');
  else if (openSide === 'top') tags.push('上開き');
  else if (openSide === 'bottom') tags.push('下開き');
  if (horizontalBalance <= -0.16) tags.push('左重心');
  else if (horizontalBalance >= 0.16) tags.push('右重心');
  if (straightness >= 0.8) tags.push('直線主体');
  else if (curvature >= 0.55) tags.push('曲線主体');

  return {
    aspectRatio: Math.round(meta.aspectRatio * 100) / 100,
    holes: meta.holes,
    hasUpperDot: meta.hasUpperDot,
    hasCrossbar: meta.hasCrossbar,
    symmetryLR: Math.round(symmetryLR * 100) / 100,
    symmetryTB: Math.round(symmetryTB * 100) / 100,
    centerOfMassX: Math.round(centerOfMassX * 100) / 100,
    centerOfMassY: Math.round(centerOfMassY * 100) / 100,
    openSide,
    openRight: Math.round(openRight * 100) / 100,
    openLeft: Math.round(openLeft * 100) / 100,
    openTop: Math.round(openTop * 100) / 100,
    openBottom: Math.round(openBottom * 100) / 100,
    crossingCount,
    endpointCount,
    cornerCount,
    straightness: Math.round(straightness * 100) / 100,
    curvature: Math.round(curvature * 100) / 100,
    horizontalBalance: Math.round(horizontalBalance * 100) / 100,
    verticalBalance: Math.round(verticalBalance * 100) / 100,
    upperInkRatio: Math.round(meta.ruling.upperInkRatio * 100) / 100,
    midInkRatio: Math.round(meta.ruling.midInkRatio * 100) / 100,
    descInkRatio: Math.round(meta.ruling.descInkRatio * 100) / 100,
    normTop: Math.round(meta.ruling.normTop * 100) / 100,
    normBot: Math.round(meta.ruling.normBot * 100) / 100,
    strokeCount: strokes.length,
    tags,
  };
}

/**
 * Multi-angle rule-grounded scoring comparing a candidate character against the
 * measured 16-signal evidence vector. Kept gentle and calibrated so personal
 * handwriting quirks from the custom model stay respected.
 */
export function scoreCharByEvidence(
  char: string,
  ev: CharEvidenceFeatures
): CharEvidenceScoreResult {
  let delta = 0;
  const matchedTags: string[] = [];
  const mismatchedTags: string[] = [];

  // 1. Horizontal symmetry (e.g. A/O/H/M/V/W/X vs b/d/p/q/c/e/R)
  if (ev.symmetryLR >= 0.72) {
    if (SYM_LR_CHARS.has(char)) {
      delta += 0.028;
      matchedTags.push('左右対称一致');
    } else if (ASYM_LR_CHARS.has(char)) {
      delta -= 0.022;
      mismatchedTags.push('対称性ズレ');
    }
  } else if (ev.symmetryLR <= 0.44 && SYM_LR_CHARS.has(char)) {
    delta -= 0.018;
  }

  // 2. Vertical symmetry (e.g. E/H/I/O/X/C/D vs A/V/T/L)
  if (ev.symmetryTB >= 0.74 && SYM_TB_CHARS.has(char)) {
    delta += 0.018;
    matchedTags.push('上下対称一致');
  }

  // 3. Left / Right ink balance (decisive for b/d, p/q, L/J!)
  if (ev.horizontalBalance <= -0.14) {
    if (LEFT_HEAVY_CHARS.has(char)) {
      delta += 0.032;
      matchedTags.push('左重心一致');
    } else if (RIGHT_HEAVY_CHARS.has(char)) {
      delta -= 0.032;
      mismatchedTags.push('重心逆');
    }
  } else if (ev.horizontalBalance >= 0.14) {
    if (RIGHT_HEAVY_CHARS.has(char)) {
      delta += 0.032;
      matchedTags.push('右重心一致');
    } else if (LEFT_HEAVY_CHARS.has(char)) {
      delta -= 0.032;
      mismatchedTags.push('重心逆');
    }
  }

  // 4. Top / Bottom ink balance (T/F/P/V vs L/A/u/b/d)
  if (ev.verticalBalance <= -0.14) {
    if (TOP_HEAVY_CHARS.has(char)) {
      delta += 0.022;
      matchedTags.push('上重心一致');
    } else if (BOTTOM_HEAVY_CHARS.has(char)) {
      delta -= 0.018;
    }
  } else if (ev.verticalBalance >= 0.16) {
    if (BOTTOM_HEAVY_CHARS.has(char)) {
      delta += 0.022;
      matchedTags.push('下重心一致');
    } else if (TOP_HEAVY_CHARS.has(char)) {
      delta -= 0.018;
    }
  }

  // 5. Open side direction (c/e vs n/u/a/d)
  if (ev.openSide === 'right') {
    if (OPEN_RIGHT_CHARS.has(char)) {
      delta += 0.028;
      matchedTags.push('右開き一致');
    } else if (CLOSED_CHARS.has(char) && ev.holes >= 1) {
      delta -= 0.024;
      mismatchedTags.push('開口方向ズレ');
    }
  } else if (ev.openSide === 'left') {
    if (OPEN_LEFT_CHARS.has(char)) {
      delta += 0.024;
      matchedTags.push('左開き一致');
    }
  } else if (ev.openSide === 'top') {
    if (OPEN_TOP_CHARS.has(char)) {
      delta += 0.028;
      matchedTags.push('上開き一致');
    } else if (OPEN_BOTTOM_CHARS.has(char)) {
      delta -= 0.028;
      mismatchedTags.push('上下開口逆');
    }
  } else if (ev.openSide === 'bottom') {
    if (OPEN_BOTTOM_CHARS.has(char)) {
      delta += 0.028;
      matchedTags.push('下開き一致');
    } else if (OPEN_TOP_CHARS.has(char)) {
      delta -= 0.028;
      mismatchedTags.push('上下開口逆');
    }
  }

  // 6. Crossings (x/X/t/f/k/K/H/A vs o/c/u/v/w/l)
  if (ev.crossingCount >= 1) {
    if (CROSSING_CHARS.has(char)) {
      delta += 0.026;
      matchedTags.push('交差特徴一致');
    } else if (NON_CROSSING_CHARS.has(char)) {
      delta -= 0.022;
    }
  } else if (char === 'x' || char === 'X') {
    delta -= 0.032;
    mismatchedTags.push('交差なし');
  }

  // 7. Corners vs curves (V/W/Z/M/N/L/K/X vs o/c/s/u)
  if (ev.cornerCount >= 2) {
    if (SHARP_CORNER_CHARS.has(char)) {
      delta += 0.02;
      matchedTags.push('角特徴一致');
    } else if (char === 'o' || char === 'O' || char === 'c' || char === 'C') {
      delta -= 0.018;
    }
  } else if (ev.curvature >= 0.56 && ev.straightness <= 0.45) {
    if (CURVED_CHARS.has(char)) {
      delta += 0.018;
      matchedTags.push('曲線特徴一致');
    } else if (char === 'I' || char === 'l' || char === 'L' || char === 'T' || char === 'H') {
      delta -= 0.02;
    }
  }

  // 8. Straightness dominance
  if (ev.straightness >= 0.82 && ev.strokeCount <= 3) {
    if (STRAIGHT_DOMINANT_CHARS.has(char)) {
      delta += 0.018;
    } else if (char === 'o' || char === 'O' || char === 'c' || char === 'C' || char === 's' || char === 'S') {
      delta -= 0.022;
    }
  }

  // 9. Endpoint count sanity
  if (ev.endpointCount === 0 && ev.holes >= 1) {
    if (ZERO_ONE_ENDPOINT_CHARS.has(char)) {
      delta += 0.022;
      matchedTags.push('閉構造一致');
    }
  } else if (ev.endpointCount >= 3 && HIGH_ENDPOINT_CHARS.has(char)) {
    delta += 0.018;
    matchedTags.push('端点構造一致');
  }

  // Clamp total signed adjustment so it enhances rather than overrides strong trained prototypes
  const clampedDelta = Math.max(-0.11, Math.min(0.11, delta));
  const evidenceScore = clamp01(0.55 + clampedDelta * 3.8);
  return {
    delta: Math.round(clampedDelta * 1000) / 1000,
    evidenceScore: Math.round(evidenceScore * 1000) / 1000,
    matchedTags,
    mismatchedTags,
  };
}

/**
 * Aggregates per-character evidence into a word-level multi-angle summary.
 */
export function buildWordEvidenceSummary(
  chars: Array<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    strokeCount: number;
    evidence?: CharEvidenceFeatures;
  }>
): WordEvidenceSummary | undefined {
  const withEv = chars.filter(c => Boolean(c.evidence));
  if (withEv.length === 0) return undefined;

  const n = withEv.length;
  let totalStrokes = 0;
  let sumStraight = 0;
  let sumSym = 0;
  let sumCurve = 0;
  let loopCharCount = 0;
  let dotCharCount = 0;
  let crossbarCharCount = 0;
  let crossingTotal = 0;
  let cornerTotal = 0;

  const heights: number[] = [];
  const gaps: number[] = [];
  for (let i = 0; i < withEv.length; i++) {
    const c = withEv[i];
    const ev = c.evidence!;
    totalStrokes += c.strokeCount;
    sumStraight += ev.straightness;
    sumSym += ev.symmetryLR;
    sumCurve += ev.curvature;
    if (ev.holes >= 1) loopCharCount++;
    if (ev.hasUpperDot) dotCharCount++;
    if (ev.hasCrossbar) crossbarCharCount++;
    crossingTotal += ev.crossingCount;
    cornerTotal += ev.cornerCount;
    heights.push(Math.max(1, c.maxY - c.minY));
    if (i > 0 && c.minX > withEv[i - 1].maxX - 4) {
      gaps.push(Math.max(0, c.minX - withEv[i - 1].maxX));
    }
  }

  const coeffConsistency = (vals: number[]): number => {
    if (vals.length < 2) return 1;
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    if (mean < 1e-4) return 1;
    const variance = vals.reduce((a, b) => a + (b - mean) * (b - mean), 0) / vals.length;
    const cv = Math.sqrt(variance) / mean;
    return clamp01(1 - cv * 0.85);
  };

  const spacingUniformity = Math.round(coeffConsistency(gaps) * 100) / 100;
  const heightConsistency = Math.round(coeffConsistency(heights) * 100) / 100;

  const tags: string[] = [];
  if (loopCharCount > 0) tags.push(`ループ${loopCharCount}`);
  if (dotCharCount > 0) tags.push(`上点${dotCharCount}`);
  if (crossbarCharCount > 0) tags.push(`横棒${crossbarCharCount}`);
  if (crossingTotal > 0) tags.push(`交差${crossingTotal}`);
  if (spacingUniformity >= 0.72 && n >= 2) tags.push('間隔安定');

  return {
    charCount: n,
    totalStrokes,
    avgStraightness: Math.round((sumStraight / n) * 100) / 100,
    avgSymmetryLR: Math.round((sumSym / n) * 100) / 100,
    avgCurvature: Math.round((sumCurve / n) * 100) / 100,
    loopCharCount,
    dotCharCount,
    crossbarCharCount,
    crossingTotal,
    cornerTotal,
    spacingUniformity,
    heightConsistency,
    tags,
  };
}
