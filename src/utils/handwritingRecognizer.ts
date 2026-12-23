/**
 * Instant, 100% offline, ZERO-AI English handwriting recognizer (v3).
 *
 * Holistically scores every written character on 4 dimensions:
 *   1. Shape (形)          — aspect-preserving blurred bitmap + 4x4 HOG + 4-line ruling zone
 *   2. Stroke Direction    — chronological tangent-vector flow, start/end vectors & CW/CCW turning
 *   3. Stroke Order (書き順) — ordered stroke-by-stroke correspondence against canonical templates
 *   4. Stroke Count (画数)  — standard stroke count expectation (rewards exact count, penalizes mismatch)
 *
 * Grading is STRICT and spelling-accurate: every letter must match in exact order and count
 * (no loose substitution groups, no partial-word passes).
 */

import { HandwritingStroke, HandwritingPoint } from './handwritingStorage';
import {
  DeepModelPrototypeInput,
  DeepModelStatus,
  ensureDeepModelTrained,
  getDeepModelStatus,
  predictWithDeepModel,
  resetDeepModelCache,
  resolveConfusablePair,
} from './handwritingDeepModel';
import {
  DeskewEstimate,
  applyDeskewToStrokes,
  computePairwiseDtwSimilarity,
  estimateRowDeskew,
} from './handwritingPreprocess';
import {
  CharEvidenceFeatures,
  WordEvidenceSummary,
  buildWordEvidenceSummary,
  extractCharEvidence,
  scoreCharByEvidence,
} from './handwritingEvidence';
import {
  WholeShapeEvaluation,
  WholeShapeScannedChar,
  evaluateWholeShape,
} from './handwritingWholeWord';
import {
  BeamPathSummary,
  BeamStrokeItem,
  runSegmentationBeamSearch,
  splitStrokeAtVerticalValleys,
} from './handwritingBeamSearch';
import { applyWordRelativeCaseCalibration } from './handwritingCaseSpecialist';
import {
  CnnModelStatus,
  CnnTrainingSample,
  ensureCnnModelTrained,
  getCnnModelStatus,
  hydrateCnnModelFromCache,
  predictWithCnnModel,
  resetCnnModelCache,
  resolveCnnDynamicPair,
} from './handwritingCnnModel';
import {
  CalibratedEngineId,
  getAdaptiveEngineWeights,
  getAdaptationStateSync,
  hydrateAdaptationState,
  recordPersonalCorrection,
} from './handwritingAdaptation';

export interface RulingRowGeometry {
  index: number;
  top: number;
  mid: number;
  base: number;
  bottom: number;
  height: number;
}

/** Standard English 4-line proportions inside a single row height */
export const RULING_RATIOS = {
  top: 0.14,
  mid: 0.42,
  base: 0.74,
  bottom: 0.94,
} as const;

export function buildRulingRows(rowCount: number, rowHeight: number, paddingTop = 0): RulingRowGeometry[] {
  const rows: RulingRowGeometry[] = [];
  for (let i = 0; i < rowCount; i++) {
    const rowStart = paddingTop + i * rowHeight;
    rows.push({
      index: i,
      top: rowStart + rowHeight * RULING_RATIOS.top,
      mid: rowStart + rowHeight * RULING_RATIOS.mid,
      base: rowStart + rowHeight * RULING_RATIOS.base,
      bottom: rowStart + rowHeight * RULING_RATIOS.bottom,
      height: rowHeight,
    });
  }
  return rows;
}

export interface CharacterCandidate {
  char: string;
  score: number;
  shapeScore: number;
  directionScore: number;
  orderScore: number;
  countScore: number;
  deepScore?: number;
  cnnScore?: number;
  scanScore?: number;
  strokeComponent?: number;
  evidenceScore?: number;
  evidenceTags?: string[];
  caseReason?: string;
}

export type RulingZoneId =
  | 'upper_base'
  | 'mid_base'
  | 'mid_desc'
  | 'full_desc'
  | 'upper_only'
  | 'lower_only';

export interface FourLineMetrics {
  /** Top Y mapped onto standard 4-line landmarks (top=0.0, mid=0.35, base=0.75, bottom=1.0) */
  normTop: number;
  /** Bottom Y mapped onto standard 4-line landmarks */
  normBot: number;
  normCenterY: number;
  normHeight: number;
  hasAscender: boolean;
  hasDescender: boolean;
  /** Fraction of ink points in upper (above mid), middle (mid..base), and descender (below base) zones */
  upperInkRatio: number;
  midInkRatio: number;
  descInkRatio: number;
  zone: RulingZoneId;
  zoneLabel: string;
}

export interface RecognizedCharBox {
  char: string;
  confidence: number;
  candidates: CharacterCandidate[];
  strokeCount: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  rowIndex: number;
  isSpaceBefore: boolean;
  strokeTopChar?: string;
  deepTopChar?: string;
  deepConfidence?: number;
  cnnTopChar?: string;
  cnnConfidence?: number;
  rulingZone?: RulingZoneId;
  rulingLabel?: string;
  normTop?: number;
  normBot?: number;
  strokeIndices?: number[];
  evidence?: CharEvidenceFeatures;
  isUncertain?: boolean;
  margin?: number;
  uncertaintyReason?: string;
  caseReason?: string;
}

export interface RecognitionEngineSummary {
  strokeText: string;
  deepText: string;
  deepTrained: boolean;
  deepClassCount: number;
  deepTrainAccuracy: number;
  deepValAccuracy?: number;
  deepPairSpecialists?: number;
  deepUsedRawSamples?: boolean;
  cnnText?: string;
  cnnScore?: number;
  cnnTrained?: boolean;
  cnnValAccuracy?: number;
  cnnDynamicSpecialists?: number;
  cnnHardExamples?: number;
  cnnLoadedFromCache?: boolean;
  strokeScore?: number;
  deepScore?: number;
  scanScore?: number;
  evidenceScore?: number;
  finalScore?: number;
  wholeShapeText?: string;
  wholeShapeScore?: number;
  wholeShapeSource?: 'whole_image_scan' | 'silhouette_only';
  wholeShapeEnvelope?: string;
  beamPathCount?: number;
  beamSplitDecisions?: number;
  beamUsedOverride?: boolean;
  caseAdjustedCount?: number;
  personalWeightApplied?: boolean;
}

export interface HandwritingRecognitionOptions {
  /**
   * When false (e.g. English vocabulary words / single letters), suppresses punctuation
   * symbols like "'" and "-" so small dots and horizontal bars are attached to letters
   * (i, j, t, f, H, T, E, F, A, I) instead of being read as punctuation.
   * Defaults to true.
   */
  allowPunctuation?: boolean;
  /** Enable dictionary-free beam search segmentation refinement for wide/connected rows. Defaults to true. */
  useBeamSearch?: boolean;
}

export interface HandwritingDeskewMeta {
  baselineAngleDeg: number;
  slantAngleDeg: number;
  applied: boolean;
}

export interface HandwritingRecognitionResult {
  text: string;
  chars: RecognizedCharBox[];
  durationMs: number;
  hasStrokes: boolean;
  engineSummary?: RecognitionEngineSummary;
  wholeShape?: WholeShapeEvaluation;
  deskewMeta?: HandwritingDeskewMeta;
  evidenceSummary?: WordEvidenceSummary;
  beamMeta?: BeamPathSummary;
  uncertainCharCount?: number;
}

export interface TargetMatchEvaluation {
  expected: string;
  isExactMatch: boolean;
  isCandidateMatch: boolean;
  similarity: number; // 0..1
  avgDirectionScore: number;
  avgOrderScore: number;
  avgCountScore: number;
  charMatches: Array<{ status: 'match' | 'close' | 'miss' }>;
}

export const GRID = 20;
export const GRID_LEN = GRID * GRID;
const HOG_CELLS = 4;
export const HOG_LEN = HOG_CELLS * HOG_CELLS * 4;
export const RESAMPLE_N = 32;

export const ASCENDER_CHARS = new Set('bdfhkltABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
export const DESCENDER_CHARS = new Set('gjpqy'.split(''));
export const DOT_CHARS = new Set(['i', 'j']);
export const CROSS_CHARS = new Set(['t', 'f', 'A', 'E', 'F', 'H', 'I', 'T', 'x', 'X', 'z', 'Z']);
export const WIDE_CHARS = new Set(['m', 'w', 'M', 'W']);
export const NARROW_CHARS = new Set(['i', 'l', 'j', 'r', 't', 'f', 'I', "'"]);
export const LOOP_CHARS = new Set('abdegopqABDOPQR'.split(''));

/** Standard English print stroke counts (primary textbook count + common natural continuous variant) */
export const STANDARD_STROKE_COUNTS: Record<string, number[]> = {
  a: [2, 1],
  b: [2, 1],
  c: [1],
  d: [2, 1],
  e: [1],
  f: [2],
  g: [2, 1],
  h: [2, 1],
  i: [2],
  j: [2],
  k: [3, 2],
  l: [1],
  m: [1, 3, 2],
  n: [2, 1],
  o: [1],
  p: [2, 1],
  q: [2, 1],
  r: [2, 1],
  s: [1],
  t: [2],
  u: [2, 1],
  v: [1],
  w: [1],
  x: [2],
  y: [2],
  z: [1, 2],
  A: [3],
  B: [2, 3],
  C: [1],
  D: [2],
  E: [4],
  F: [3],
  G: [2, 1],
  H: [3],
  I: [1, 3],
  J: [1, 2],
  K: [3, 2],
  L: [2, 1],
  M: [1, 4],
  N: [3, 1],
  O: [1],
  P: [2],
  Q: [2],
  R: [3, 2],
  S: [1],
  T: [2],
  U: [1],
  V: [1],
  W: [1, 4],
  X: [2],
  Y: [3, 2],
  Z: [1, 2],
  '-': [1],
  "'": [1],
};

export type NormPt = [number, number];
type OrderedStrokeModel = NormPt[][];

export interface OrderedNormStroke {
  pts: NormPt[];
  isDot: boolean;
}

export interface CompiledShapePrototype {
  aspectVec: number[];
  stretchVec: number[];
  hogVec: number[];
  aspectRatio: number;
  holes: number;
  hasAscender: boolean;
  hasDescender: boolean;
  isLower: boolean;
  weight?: number;
}

export interface CompiledHandwritingModel {
  version: number;
  enabled: boolean;
  lastTrainedAt: number;
  totalSamplesTrained: number;
  sampleCountsByChar: Record<string, number>;
  prototypesByChar: Record<string, CompiledShapePrototype[]>;
  strokeModelsByChar: Record<string, OrderedNormStroke[][]>;
  strokeCountStatsByChar: Record<string, Record<number, number>>;
}

export interface ExtractedCharFeatures {
  aspectVec: Float32Array;
  stretchVec: Float32Array;
  hogVec: Float32Array;
  aspectRatio: number;
  holes: number;
  orderedStrokes: OrderedNormStroke[];
  strokeCount: number;
  hasUpperDot: boolean;
  hasCrossbar: boolean;
}

/**
 * Canonical ordered stroke-by-stroke handwriting models in [0..1, 0..1] box coordinates.
 * Every polyline is ordered BOTH by stroke order (1st, 2nd, 3rd stroke) AND exact stroke direction (start -> end).
 */
export const CANONICAL_STROKE_MODELS: Record<string, OrderedStrokeModel[]> = {
  a: [
    [
      // 1. CCW oval bowl, 2. right stem top-to-bottom
      [[0.74, 0.28], [0.5, 0.14], [0.22, 0.24], [0.14, 0.5], [0.24, 0.78], [0.5, 0.86], [0.74, 0.7]],
      [[0.76, 0.16], [0.76, 0.86]],
    ],
    [
      [[0.74, 0.28], [0.46, 0.14], [0.2, 0.28], [0.15, 0.58], [0.3, 0.84], [0.58, 0.84], [0.76, 0.62], [0.76, 0.18], [0.76, 0.86]],
    ],
  ],
  b: [
    [
      // 1. Left stem top->bottom, 2. right CW bowl
      [[0.22, 0.08], [0.22, 0.9]],
      [[0.22, 0.54], [0.44, 0.42], [0.7, 0.48], [0.82, 0.66], [0.74, 0.84], [0.46, 0.9], [0.22, 0.82]],
    ],
  ],
  c: [
    [[[0.8, 0.26], [0.6, 0.14], [0.32, 0.2], [0.18, 0.5], [0.3, 0.8], [0.58, 0.88], [0.82, 0.74]]],
  ],
  d: [
    [
      // 1. Left CCW bowl, 2. right tall stem top->bottom
      [[0.76, 0.48], [0.52, 0.4], [0.24, 0.5], [0.18, 0.72], [0.32, 0.88], [0.58, 0.88], [0.76, 0.74]],
      [[0.78, 0.08], [0.78, 0.9]],
    ],
  ],
  e: [
    [[[0.18, 0.52], [0.82, 0.48], [0.76, 0.22], [0.52, 0.12], [0.26, 0.24], [0.16, 0.56], [0.3, 0.84], [0.62, 0.88], [0.84, 0.74]]],
  ],
  f: [
    [
      // 1. Curved top down, 2. left->right crossbar
      [[0.76, 0.16], [0.6, 0.08], [0.46, 0.18], [0.44, 0.5], [0.44, 0.9]],
      [[0.2, 0.42], [0.76, 0.4]],
    ],
  ],
  g: [
    [
      // 1. Left CCW bowl, 2. right descending J-hook
      [[0.76, 0.2], [0.5, 0.12], [0.24, 0.24], [0.2, 0.48], [0.38, 0.6], [0.64, 0.56], [0.78, 0.4]],
      [[0.78, 0.14], [0.78, 0.72], [0.66, 0.9], [0.4, 0.94], [0.2, 0.8]],
    ],
    [
      [[0.74, 0.22], [0.44, 0.12], [0.2, 0.28], [0.22, 0.54], [0.48, 0.6], [0.76, 0.46], [0.78, 0.16], [0.76, 0.74], [0.56, 0.94], [0.26, 0.9]],
    ],
  ],
  h: [
    [
      // 1. Left tall stem top->bottom, 2. arch right->down
      [[0.22, 0.08], [0.22, 0.9]],
      [[0.22, 0.58], [0.42, 0.42], [0.66, 0.44], [0.78, 0.62], [0.78, 0.9]],
    ],
  ],
  i: [
    [
      // 1. Short stem top->bottom, 2. upper dot
      [[0.5, 0.36], [0.5, 0.9]],
      [[0.5, 0.14], [0.52, 0.18]],
    ],
  ],
  j: [
    [
      // 1. Descending J-hook top->bottom->left, 2. upper dot
      [[0.62, 0.26], [0.62, 0.74], [0.48, 0.92], [0.24, 0.9], [0.18, 0.78]],
      [[0.62, 0.08], [0.64, 0.12]],
    ],
  ],
  k: [
    [
      // 1. Left tall stem top->bottom, 2. upper diagonal inward, 3. lower diagonal outward
      [[0.22, 0.08], [0.22, 0.9]],
      [[0.76, 0.38], [0.26, 0.62]],
      [[0.38, 0.56], [0.78, 0.9]],
    ],
    [
      [[0.22, 0.08], [0.22, 0.9]],
      [[0.76, 0.38], [0.26, 0.64], [0.78, 0.9]],
    ],
  ],
  l: [
    [[[0.48, 0.08], [0.48, 0.9]]],
    [[[0.45, 0.08], [0.45, 0.82], [0.58, 0.9], [0.7, 0.86]]],
  ],
  m: [
    [
      [[0.1, 0.22], [0.1, 0.86]],
      [[0.1, 0.42], [0.28, 0.2], [0.46, 0.3], [0.48, 0.56], [0.48, 0.86]],
      [[0.48, 0.42], [0.66, 0.2], [0.84, 0.3], [0.88, 0.56], [0.88, 0.86]],
    ],
    [
      [[0.1, 0.22], [0.1, 0.86], [0.1, 0.4], [0.28, 0.2], [0.48, 0.42], [0.48, 0.86], [0.48, 0.4], [0.68, 0.2], [0.88, 0.44], [0.88, 0.86]],
    ],
  ],
  n: [
    [
      [[0.2, 0.18], [0.2, 0.88]],
      [[0.2, 0.44], [0.42, 0.18], [0.68, 0.22], [0.8, 0.44], [0.8, 0.88]],
    ],
    [
      [[0.2, 0.18], [0.2, 0.88], [0.2, 0.44], [0.44, 0.18], [0.7, 0.24], [0.8, 0.46], [0.8, 0.88]],
    ],
  ],
  o: [
    // CCW oval starting near top-right
    [[[0.54, 0.14], [0.26, 0.22], [0.14, 0.5], [0.26, 0.8], [0.54, 0.88], [0.8, 0.74], [0.84, 0.44], [0.7, 0.18], [0.54, 0.14]]],
  ],
  p: [
    [
      [[0.22, 0.14], [0.22, 0.94]],
      [[0.22, 0.22], [0.52, 0.12], [0.78, 0.22], [0.82, 0.46], [0.64, 0.62], [0.22, 0.58]],
    ],
  ],
  q: [
    [
      [[0.76, 0.22], [0.48, 0.12], [0.22, 0.24], [0.18, 0.48], [0.38, 0.62], [0.72, 0.56]],
      [[0.76, 0.14], [0.76, 0.94]],
    ],
  ],
  r: [
    [
      [[0.26, 0.18], [0.26, 0.88]],
      [[0.26, 0.44], [0.46, 0.2], [0.72, 0.18], [0.82, 0.28]],
    ],
    [
      [[0.28, 0.18], [0.28, 0.88], [0.28, 0.44], [0.48, 0.2], [0.76, 0.22]],
    ],
  ],
  s: [
    [[[0.78, 0.26], [0.56, 0.14], [0.28, 0.22], [0.22, 0.4], [0.48, 0.52], [0.76, 0.62], [0.78, 0.8], [0.48, 0.9], [0.18, 0.78]]],
  ],
  t: [
    [
      // 1. Vertical stem top->bottom (optional hook), 2. horizontal crossbar left->right
      [[0.46, 0.1], [0.46, 0.78], [0.58, 0.88], [0.76, 0.82]],
      [[0.22, 0.36], [0.76, 0.34]],
    ],
    [
      [[0.5, 0.1], [0.5, 0.88]],
      [[0.22, 0.36], [0.78, 0.36]],
    ],
  ],
  u: [
    [
      [[0.2, 0.18], [0.2, 0.68], [0.38, 0.86], [0.64, 0.84], [0.8, 0.62], [0.8, 0.18]],
      [[0.8, 0.18], [0.8, 0.88]],
    ],
    [
      [[0.2, 0.18], [0.22, 0.68], [0.4, 0.86], [0.64, 0.84], [0.8, 0.6], [0.8, 0.18], [0.8, 0.88]],
    ],
  ],
  v: [
    [[[0.14, 0.18], [0.5, 0.88], [0.86, 0.18]]],
  ],
  w: [
    [[[0.08, 0.18], [0.26, 0.86], [0.5, 0.36], [0.74, 0.86], [0.92, 0.18]]],
  ],
  x: [
    [
      [[0.18, 0.18], [0.82, 0.86]],
      [[0.82, 0.18], [0.18, 0.86]],
    ],
  ],
  y: [
    [
      [[0.18, 0.16], [0.5, 0.56]],
      [[0.82, 0.16], [0.32, 0.94]],
    ],
    [
      [[0.18, 0.16], [0.22, 0.46], [0.44, 0.58], [0.72, 0.48], [0.8, 0.16]],
      [[0.8, 0.16], [0.76, 0.72], [0.56, 0.92], [0.28, 0.9]],
    ],
  ],
  z: [
    [[[0.18, 0.2], [0.82, 0.2], [0.18, 0.84], [0.84, 0.84]]],
    [
      [[0.18, 0.2], [0.82, 0.2], [0.18, 0.84], [0.84, 0.84]],
      [[0.3, 0.52], [0.72, 0.52]],
    ],
  ],
  // Canonical Uppercase Stroke Order Models
  A: [
    [
      [[0.5, 0.1], [0.16, 0.9]],
      [[0.5, 0.1], [0.84, 0.9]],
      [[0.26, 0.6], [0.74, 0.6]],
    ],
  ],
  B: [
    [
      [[0.2, 0.1], [0.2, 0.9]],
      [[0.2, 0.12], [0.64, 0.14], [0.76, 0.3], [0.62, 0.48], [0.2, 0.5], [0.7, 0.54], [0.82, 0.72], [0.66, 0.9], [0.2, 0.9]],
    ],
  ],
  C: [[[[0.82, 0.26], [0.6, 0.1], [0.3, 0.2], [0.16, 0.5], [0.3, 0.82], [0.6, 0.9], [0.84, 0.74]]]],
  D: [
    [
      [[0.2, 0.1], [0.2, 0.9]],
      [[0.2, 0.12], [0.62, 0.14], [0.82, 0.38], [0.82, 0.64], [0.62, 0.88], [0.2, 0.9]],
    ],
  ],
  E: [
    [
      [[0.22, 0.1], [0.22, 0.9]],
      [[0.22, 0.12], [0.8, 0.12]],
      [[0.22, 0.5], [0.7, 0.5]],
      [[0.22, 0.88], [0.82, 0.88]],
    ],
  ],
  F: [
    [
      [[0.22, 0.1], [0.22, 0.9]],
      [[0.22, 0.12], [0.8, 0.12]],
      [[0.22, 0.5], [0.7, 0.5]],
    ],
  ],
  H: [
    [
      [[0.2, 0.1], [0.2, 0.9]],
      [[0.8, 0.1], [0.8, 0.9]],
      [[0.2, 0.5], [0.8, 0.5]],
    ],
  ],
  I: [
    [[[0.5, 0.1], [0.5, 0.9]]],
    [
      [[0.26, 0.12], [0.74, 0.12]],
      [[0.5, 0.12], [0.5, 0.88]],
      [[0.26, 0.88], [0.74, 0.88]],
    ],
  ],
  K: [
    [
      [[0.2, 0.1], [0.2, 0.9]],
      [[0.8, 0.12], [0.24, 0.52]],
      [[0.36, 0.44], [0.82, 0.9]],
    ],
  ],
  L: [
    [
      [[0.24, 0.1], [0.24, 0.88]],
      [[0.24, 0.88], [0.8, 0.88]],
    ],
    [[[0.24, 0.1], [0.24, 0.88], [0.8, 0.88]]],
  ],
  M: [
    [
      [[0.12, 0.9], [0.16, 0.1], [0.5, 0.6], [0.84, 0.1], [0.88, 0.9]],
    ],
    [
      [[0.12, 0.1], [0.12, 0.9]],
      [[0.12, 0.1], [0.5, 0.62]],
      [[0.88, 0.1], [0.5, 0.62]],
      [[0.88, 0.1], [0.88, 0.9]],
    ],
  ],
  N: [
    [
      [[0.2, 0.1], [0.2, 0.9]],
      [[0.2, 0.1], [0.8, 0.9]],
      [[0.8, 0.1], [0.8, 0.9]],
    ],
    [[[0.2, 0.9], [0.2, 0.1], [0.8, 0.9], [0.8, 0.1]]],
  ],
  O: [[[[0.52, 0.1], [0.22, 0.22], [0.12, 0.5], [0.22, 0.8], [0.52, 0.9], [0.8, 0.78], [0.88, 0.5], [0.78, 0.2], [0.52, 0.1]]]],
  P: [
    [
      [[0.22, 0.1], [0.22, 0.9]],
      [[0.22, 0.12], [0.68, 0.14], [0.82, 0.3], [0.68, 0.52], [0.22, 0.52]],
    ],
  ],
  R: [
    [
      [[0.22, 0.1], [0.22, 0.9]],
      [[0.22, 0.12], [0.68, 0.14], [0.8, 0.3], [0.66, 0.5], [0.22, 0.52]],
      [[0.48, 0.52], [0.82, 0.9]],
    ],
  ],
  S: [[[[0.8, 0.24], [0.56, 0.1], [0.26, 0.2], [0.22, 0.38], [0.5, 0.5], [0.78, 0.62], [0.8, 0.8], [0.5, 0.9], [0.18, 0.76]]]],
  T: [
    [
      [[0.14, 0.14], [0.86, 0.14]],
      [[0.5, 0.14], [0.5, 0.9]],
    ],
  ],
  U: [[[[0.18, 0.12], [0.18, 0.66], [0.34, 0.88], [0.66, 0.88], [0.82, 0.66], [0.82, 0.12]]]],
  V: [[[[0.14, 0.12], [0.5, 0.9], [0.86, 0.12]]]],
  W: [[[[0.08, 0.12], [0.28, 0.88], [0.5, 0.34], [0.72, 0.88], [0.92, 0.12]]]],
  X: [
    [
      [[0.16, 0.12], [0.84, 0.88]],
      [[0.84, 0.12], [0.16, 0.88]],
    ],
  ],
  Y: [
    [
      [[0.18, 0.12], [0.5, 0.52]],
      [[0.82, 0.12], [0.5, 0.52]],
      [[0.5, 0.52], [0.5, 0.9]],
    ],
    [
      [[0.18, 0.12], [0.5, 0.52]],
      [[0.82, 0.12], [0.5, 0.52], [0.5, 0.9]],
    ],
  ],
  Z: [[[[0.16, 0.14], [0.84, 0.14], [0.16, 0.88], [0.84, 0.88]]]],
};

interface StrokeSignature {
  pts: NormPt[];        // RESAMPLE_N normalized points in [0..1, 0..1]
  tangents: NormPt[];   // RESAMPLE_N-1 unit direction vectors (dx, dy)
  start: NormPt;
  end: NormPt;
  netVec: NormPt;       // normalized overall displacement vector
  turning: number;      // signed total turning angle (CCW vs CW!)
  isDot: boolean;
}

interface CharTemplate {
  char: string;
  aspectVec: Float32Array;
  aspectNorm: number;
  stretchVec: Float32Array;
  stretchNorm: number;
  hogVec: Float32Array;
  hogNorm: number;
  aspectRatio: number;
  holes: number;
  hasAscender: boolean;
  hasDescender: boolean;
  isLower: boolean;
}

const TEMPLATE_FONTS = [
  '400 54px "Helvetica Neue", Arial, sans-serif',
  '500 52px Arial, Helvetica, sans-serif',
  '400 54px Verdana, Geneva, sans-serif',
  '400 54px Georgia, serif',
];

interface RuntimeCustomPrototype {
  char: string;
  aspectVec: Float32Array;
  aspectNorm: number;
  stretchVec: Float32Array;
  stretchNorm: number;
  hogVec: Float32Array;
  hogNorm: number;
  aspectRatio: number;
  holes: number;
  hasAscender: boolean;
  hasDescender: boolean;
  isLower: boolean;
  weight: number;
}

export type ActiveHandwritingModelSource = 'firestore' | 'sheets' | 'local' | 'none';

export interface ActiveModelDiagnostics {
  source: ActiveHandwritingModelSource;
  enabled: boolean;
  hasModel: boolean;
  charCount: number;
  prototypeCount: number;
  strokeExemplarCharCount: number;
  strokeExemplarCount: number;
  strokeCountStatCharCount: number;
  totalSamplesTrained: number;
  lastTrainedAt: number;
}

let cachedTemplates: CharTemplate[] | null = null;
let cachedStrokeModels: Map<string, StrokeSignature[][]> | null = null;

// Hot-reloadable custom trained multi-prototype model (loaded lazily from IndexedDB / Firestore / Sheets)
let customModelRaw: CompiledHandwritingModel | null = null;
let customModelSource: ActiveHandwritingModelSource = 'none';
let customPrototypes: RuntimeCustomPrototype[] = [];
let customStrokeModels: Map<string, StrokeSignature[][]> = new Map();
let customLoadAttempted = false;

export const HW_TRAINER_DB_NAME = 'leapest_hw_trainer_db';
export const HW_TRAINER_DB_VERSION = 1;
export const HW_TRAINER_MODEL_STORE = 'model';
export const HW_TRAINER_SAMPLES_STORE = 'samples';
export const HW_TRAINER_MODEL_KEY = 'active_compiled_model';

let rawDeepTrainingSamples: DeepModelPrototypeInput[] = [];
let rawCnnTrainingSamples: CnnTrainingSample[] = [];
let cnnHydrationRequested = false;

function ensureAdaptationCachesHydrated(): void {
  if (typeof window === 'undefined' || cnnHydrationRequested) return;
  cnnHydrationRequested = true;
  void hydrateAdaptationState();
  void hydrateCnnModelFromCache();
}

/**
 * Provides full raw user samples so Engine ②a (20x20+HOG MLP + pair specialists)
 * trains on rich sample diversity instead of compressed cluster centroids.
 */
export function setRawTrainingSamplesForDeepModel(samples: DeepModelPrototypeInput[]): void {
  rawDeepTrainingSamples = samples.slice(0, 2600);
  if (customModelRaw?.enabled) {
    const deepSig = `${customModelRaw.lastTrainedAt || 0}:${customModelRaw.totalSamplesTrained || 0}:raw-${rawDeepTrainingSamples.length}`;
    if (rawDeepTrainingSamples.length >= 2) {
      try {
        ensureDeepModelTrained(rawDeepTrainingSamples, deepSig, { usedRawSamples: true });
      } catch (e) {
        console.warn('Deep model raw training skipped:', e);
      }
    }
  }
}

/**
 * Provides raw stroke samples for Engine ②b (4-channel 28x28 2D-CNN with temporal stroke order)
 * merged with high-weight (x2.5) personal inline corrections stored in IndexedDB.
 */
export function setRawTrainingSamplesForCnnModel(samples: CnnTrainingSample[]): CnnModelStatus {
  ensureAdaptationCachesHydrated();
  rawCnnTrainingSamples = samples.slice(0, 2200);
  return trainActiveCnnModel();
}

function trainActiveCnnModel(forceTag?: string): CnnModelStatus {
  const adapt = getAdaptationStateSync();
  const hardSamples: CnnTrainingSample[] = adapt.corrections
    .filter(c => c.strokes.length > 0)
    .map(c => ({
      char: c.expectedChar,
      strokes: c.strokes,
      weight: c.weight || 2.5,
      id: c.id,
    }));
  const merged = [...rawCnnTrainingSamples, ...hardSamples];
  if (merged.length < 4) return getCnnModelStatus();
  const sig = `cnn:${rawCnnTrainingSamples.length}:hard-${hardSamples.length}:conf-${Object.keys(adapt.confusions).length}${forceTag ? `:${forceTag}` : ''}`;
  try {
    return ensureCnnModelTrained(merged, sig);
  } catch (e) {
    console.warn('CNN model training skipped:', e);
    return getCnnModelStatus();
  }
}

export function getHandwritingCnnStatus(): CnnModelStatus {
  ensureAdaptationCachesHydrated();
  return getCnnModelStatus();
}

/**
 * Records an inline correction directly into IndexedDB hard-example adaptation (x2.5),
 * updates confusion matrix & engine reliability, and immediately refreshes the 4ch CNN.
 * Note: remote saving remains strictly on Google Sheets via handwritingSheets.ts.
 */
export function applyInstantCorrectionAdaptation(params: {
  expectedChar: string;
  predictedChar: string;
  strokes: HandwritingStroke[];
  enginePredictions?: Partial<Record<CalibratedEngineId, string>>;
}): CnnModelStatus {
  recordPersonalCorrection(params);
  resetCnnModelCache();
  return trainActiveCnnModel(`cor-${Date.now()}`);
}

function trainActiveDeepModel(model: CompiledHandwritingModel | null, forceTag?: string): DeepModelStatus {
  if (!model || !model.enabled) {
    resetDeepModelCache();
    return getDeepModelStatus();
  }
  const useRaw = rawDeepTrainingSamples.length >= 6;
  const sourceInputs: DeepModelPrototypeInput[] = useRaw ? rawDeepTrainingSamples : customPrototypes;
  if (sourceInputs.length < 2) {
    resetDeepModelCache();
    return getDeepModelStatus();
  }
  const deepSig = `${model.lastTrainedAt || 0}:${model.totalSamplesTrained || 0}:${useRaw ? `raw-${sourceInputs.length}` : `proto-${sourceInputs.length}`}${forceTag ? `:${forceTag}` : ''}`;
  try {
    return ensureDeepModelTrained(sourceInputs, deepSig, { usedRawSamples: useRaw });
  } catch (e) {
    console.warn('Deep model training skipped:', e);
    resetDeepModelCache();
    return getDeepModelStatus();
  }
}

function compileRuntimeCustomModel(model: CompiledHandwritingModel | null): void {
  customModelRaw = model;
  customPrototypes = [];
  customStrokeModels = new Map();

  if (!model || !model.enabled) {
    resetDeepModelCache();
    return;
  }

  for (const [char, protos] of Object.entries(model.prototypesByChar || {})) {
    for (const p of protos) {
      const aspectVec = Float32Array.from(p.aspectVec);
      const stretchVec = Float32Array.from(p.stretchVec);
      const hogVec = Float32Array.from(p.hogVec);
      customPrototypes.push({
        char,
        aspectVec,
        aspectNorm: vectorNorm(aspectVec),
        stretchVec,
        stretchNorm: vectorNorm(stretchVec),
        hogVec,
        hogNorm: vectorNorm(hogVec),
        aspectRatio: p.aspectRatio,
        holes: p.holes,
        hasAscender: p.hasAscender,
        hasDescender: p.hasDescender,
        isLower: p.isLower,
        weight: p.weight ?? 1,
      });
    }
  }

  for (const [char, exemplars] of Object.entries(model.strokeModelsByChar || {})) {
    const sigLists: StrokeSignature[][] = exemplars
      .filter(strokes => strokes && strokes.length > 0)
      .map(strokes => strokes.map(s => buildStrokeSignature(s.pts, s.isDot)));
    if (sigLists.length > 0) {
      customStrokeModels.set(char, sigLists);
    }
  }

  // Retrain browser-side Engine ②a (20x20+HOG MLP + pair specialists)
  trainActiveDeepModel(model);
}

export function getHandwritingDeepModelStatus(): DeepModelStatus {
  return getDeepModelStatus();
}

export function retrainHandwritingDeepModel(): DeepModelStatus {
  resetDeepModelCache();
  return trainActiveDeepModel(customModelRaw, `manual-${Date.now()}`);
}

export function setCustomHandwritingModel(
  model: CompiledHandwritingModel | null,
  source: ActiveHandwritingModelSource = model ? 'local' : 'none'
): void {
  customLoadAttempted = true;
  customModelSource = model ? source : 'none';
  compileRuntimeCustomModel(model);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('leapest-hw-model-updated', {
        detail: {
          hasModel: Boolean(model),
          source: customModelSource,
          lastTrainedAt: model?.lastTrainedAt ?? 0,
          totalSamplesTrained: model?.totalSamplesTrained ?? 0,
        },
      })
    );
  }
}

export function getActiveModelDiagnostics(): ActiveModelDiagnostics {
  let prototypeCount = 0;
  let charCount = 0;
  let strokeExemplarCharCount = 0;
  let strokeExemplarCount = 0;
  let strokeCountStatCharCount = 0;

  if (customModelRaw) {
    for (const arr of Object.values(customModelRaw.prototypesByChar || {})) {
      if (arr.length > 0) {
        charCount++;
        prototypeCount += arr.length;
      }
    }
    for (const arr of Object.values(customModelRaw.strokeModelsByChar || {})) {
      if (arr.length > 0) {
        strokeExemplarCharCount++;
        strokeExemplarCount += arr.length;
      }
    }
    for (const stats of Object.values(customModelRaw.strokeCountStatsByChar || {})) {
      if (stats && Object.keys(stats).length > 0) {
        strokeCountStatCharCount++;
      }
    }
  }

  return {
    source: customModelRaw && prototypeCount > 0 ? customModelSource : 'none',
    enabled: Boolean(customModelRaw?.enabled),
    hasModel: Boolean(customModelRaw && prototypeCount > 0),
    charCount,
    prototypeCount,
    strokeExemplarCharCount,
    strokeExemplarCount,
    strokeCountStatCharCount,
    totalSamplesTrained: customModelRaw?.totalSamplesTrained ?? 0,
    lastTrainedAt: customModelRaw?.lastTrainedAt ?? 0,
  };
}

export function getCustomHandwritingModel(): CompiledHandwritingModel | null {
  return customModelRaw;
}

export function getCustomModelSummary(): {
  enabled: boolean;
  hasModel: boolean;
  prototypeCount: number;
  strokeExemplarCount: number;
  totalSamplesTrained: number;
  lastTrainedAt: number;
} {
  let prototypeCount = 0;
  let strokeExemplarCount = 0;
  if (customModelRaw) {
    for (const arr of Object.values(customModelRaw.prototypesByChar || {})) {
      prototypeCount += arr.length;
    }
    for (const arr of Object.values(customModelRaw.strokeModelsByChar || {})) {
      strokeExemplarCount += arr.length;
    }
  }
  return {
    enabled: Boolean(customModelRaw?.enabled),
    hasModel: Boolean(customModelRaw && prototypeCount > 0),
    prototypeCount,
    strokeExemplarCount,
    totalSamplesTrained: customModelRaw?.totalSamplesTrained ?? 0,
    lastTrainedAt: customModelRaw?.lastTrainedAt ?? 0,
  };
}

export function ensureCustomModelLoaded(): void {
  if (customLoadAttempted || typeof indexedDB === 'undefined') return;
  customLoadAttempted = true;
  try {
    const req = indexedDB.open(HW_TRAINER_DB_NAME, HW_TRAINER_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HW_TRAINER_SAMPLES_STORE)) {
        const store = db.createObjectStore(HW_TRAINER_SAMPLES_STORE, { keyPath: 'id' });
        store.createIndex('by_label', 'label', { unique: false });
        store.createIndex('by_createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(HW_TRAINER_MODEL_STORE)) {
        db.createObjectStore(HW_TRAINER_MODEL_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction(HW_TRAINER_MODEL_STORE, 'readonly');
        const store = tx.objectStore(HW_TRAINER_MODEL_STORE);
        const getReq = store.get(HW_TRAINER_MODEL_KEY);
        getReq.onsuccess = () => {
          if (getReq.result) {
            customModelSource = 'local';
            compileRuntimeCustomModel(getReq.result as CompiledHandwritingModel);
            db.close();
          } else {
            db.close();
            // No attached/bundled fallback: only pull user-created model from Google Sheets if available
            import('./handwritingSheets')
              .then(m => m.syncHandwritingModelFromGas(false))
              .catch(() => {
                // Keep empty custom model until user publishes or syncs their own data
              });
          }
        };
        getReq.onerror = () => db.close();
      } catch {
        db.close();
      }
    };
    req.onerror = () => {
      // Ignore silently — no bundled fallback
    };
  } catch {
    // IndexedDB unavailable
  }
}

export function resamplePolyline(raw: NormPt[], n = RESAMPLE_N): NormPt[] {
  if (raw.length === 0) return [];
  if (raw.length === 1) return Array.from({ length: n }, () => [raw[0][0], raw[0][1]] as NormPt);

  let totalLen = 0;
  for (let i = 1; i < raw.length; i++) {
    totalLen += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
  }
  if (totalLen < 1e-4) {
    return Array.from({ length: n }, () => [raw[0][0], raw[0][1]] as NormPt);
  }

  const interval = totalLen / (n - 1);
  const out: NormPt[] = [[raw[0][0], raw[0][1]]];
  let acc = 0;
  let idx = 1;
  let prev: NormPt = [raw[0][0], raw[0][1]];

  while (idx < raw.length && out.length < n) {
    const curr = raw[idx];
    const d = Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
    if (acc + d >= interval) {
      const t = d > 1e-6 ? (interval - acc) / d : 0;
      const nx = prev[0] + t * (curr[0] - prev[0]);
      const ny = prev[1] + t * (curr[1] - prev[1]);
      out.push([nx, ny]);
      prev = [nx, ny];
      acc = 0;
    } else {
      acc += d;
      prev = [curr[0], curr[1]];
      idx++;
    }
  }
  while (out.length < n) {
    const last = raw[raw.length - 1];
    out.push([last[0], last[1]]);
  }
  return out;
}

function buildStrokeSignature(normPts: NormPt[], isDot = false): StrokeSignature {
  const pts = resamplePolyline(normPts, RESAMPLE_N);
  const tangents: NormPt[] = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    const len = Math.hypot(dx, dy);
    tangents.push(len > 1e-5 ? [dx / len, dy / len] : [0, 0]);
  }

  const start = pts[0] || [0.5, 0.5];
  const end = pts[pts.length - 1] || [0.5, 0.5];
  const ndx = end[0] - start[0];
  const ndy = end[1] - start[1];
  const nlen = Math.hypot(ndx, ndy);
  const netVec: NormPt = nlen > 1e-5 ? [ndx / nlen, ndy / nlen] : [0, 0];

  // Signed turning angle (distinguishes clockwise vs counter-clockwise loops like o/a/d vs b/p!)
  let turning = 0;
  for (let i = 1; i < tangents.length; i++) {
    const a = tangents[i - 1];
    const b = tangents[i];
    const cross = a[0] * b[1] - a[1] * b[0];
    const dot = a[0] * b[0] + a[1] * b[1];
    turning += Math.atan2(cross, dot);
  }

  return { pts, tangents, start, end, netVec, turning, isDot };
}

function getStrokeModels(): Map<string, StrokeSignature[][]> {
  if (cachedStrokeModels) return cachedStrokeModels;
  const map = new Map<string, StrokeSignature[][]>();
  for (const [ch, variants] of Object.entries(CANONICAL_STROKE_MODELS)) {
    const sigVariants = variants.map(strokes =>
      strokes.map(poly => {
        const minX = Math.min(...poly.map(p => p[0]));
        const maxX = Math.max(...poly.map(p => p[0]));
        const minY = Math.min(...poly.map(p => p[1]));
        const maxY = Math.max(...poly.map(p => p[1]));
        const isDot = maxX - minX < 0.08 && maxY - minY < 0.08;
        return buildStrokeSignature(poly, isDot);
      })
    );
    map.set(ch, sigVariants);
  }
  cachedStrokeModels = map;
  return map;
}

/**
 * Compares a single user stroke signature against a template stroke signature,
 * strictly sensitive to DIRECTION (start->end tangent flow + CW/CCW turning + position).
 */
function compareStrokeSignatures(u: StrokeSignature, t: StrokeSignature): number {
  if (u.isDot && t.isDot) {
    const dist = Math.hypot(u.start[0] - t.start[0], u.start[1] - t.start[1]);
    return Math.max(0, 1 - dist * 1.4);
  }
  if (u.isDot !== t.isDot) return 0.15;

  // 1. Shift-tolerant directional tangent & spatial trajectory matching (handles slightly fast/slow starts)
  const tLen = Math.min(u.tangents.length, t.tangents.length);
  const pLen = Math.min(u.pts.length, t.pts.length);
  let bestTangentSim = 0;
  let bestRawAvgDot = -1;
  let bestPosSim = 0;

  for (const delta of [-2, -1, 0, 1, 2]) {
    let tangentDotSum = 0;
    let tCount = 0;
    for (let i = 0; i < tLen; i++) {
      const j = i + delta;
      if (j < 0 || j >= t.tangents.length) continue;
      tangentDotSum += u.tangents[i][0] * t.tangents[j][0] + u.tangents[i][1] * t.tangents[j][1];
      tCount++;
    }
    if (tCount > 0) {
      const rawAvg = tangentDotSum / tCount;
      const tSim = Math.max(0, (rawAvg + 1) / 2);
      if (tSim > bestTangentSim) {
        bestTangentSim = tSim;
        bestRawAvgDot = rawAvg;
      }
    }

    let posDistSum = 0;
    let pCount = 0;
    for (let i = 0; i < pLen; i++) {
      const j = i + delta;
      if (j < 0 || j >= t.pts.length) continue;
      posDistSum += Math.hypot(u.pts[i][0] - t.pts[j][0], u.pts[i][1] - t.pts[j][1]);
      pCount++;
    }
    if (pCount > 0) {
      const pSim = Math.max(0, 1 - (posDistSum / pCount) * 1.32);
      if (pSim > bestPosSim) bestPosSim = pSim;
    }
  }

  const tangentSim = tLen > 0 ? bestTangentSim : 0.5;
  const posSim = pLen > 0 ? bestPosSim : 0.5;
  // Sharpen penalty when direction is truly reversed!
  const dirPenalty =
    tLen > 0 && bestRawAvgDot < 0.05 ? Math.min(0.44, (0.05 - bestRawAvgDot) * 0.46) : 0;

  // 2. Start & end anchor agreement
  const startDist = Math.hypot(u.start[0] - t.start[0], u.start[1] - t.start[1]);
  const endDist = Math.hypot(u.end[0] - t.end[0], u.end[1] - t.end[1]);
  const anchorSim = Math.max(0, 1 - (startDist + endDist) * 0.62);

  // 3. Overall vector agreement + CW/CCW turning sign check
  const netDot = u.netVec[0] * t.netVec[0] + u.netVec[1] * t.netVec[1];
  const netSim = Math.max(0, (netDot + 1) / 2);

  let turnBonus = 0;
  if (Math.abs(t.turning) > 2.2) {
    if (Math.sign(u.turning) === Math.sign(t.turning) && Math.abs(u.turning) > 1.2) {
      turnBonus = 0.09;
    } else if (Math.sign(u.turning) !== Math.sign(t.turning) && Math.abs(u.turning) > 2.0) {
      turnBonus = -0.19;
    }
  }

  const dtwSim = pLen > 0 ? computePairwiseDtwSimilarity(u.pts, t.pts, 5) : 0.5;

  return Math.max(
    0,
    Math.min(
      1,
      tangentSim * 0.34 + dtwSim * 0.22 + posSim * 0.20 + anchorSim * 0.14 + netSim * 0.10 + turnBonus - dirPenalty
    )
  );
}

/**
 * Scores STROKE ORDER + STROKE DIRECTION + STROKE COUNT strictly against
 * USER-CREATED custom stroke exemplars and learned stroke-count statistics.
 * No built-in font/canonical stroke templates are mixed in.
 */
function scoreOrderDirectionAndCount(
  char: string,
  userSigs: StrokeSignature[],
  userCount: number
): { directionScore: number; orderScore: number; countScore: number; hasExemplars: boolean } {
  // 1. Learned Stroke Count Score (画数) — soft probability distribution from user data ONLY
  let countScore = 0.65;
  const stats = customModelRaw?.enabled ? customModelRaw.strokeCountStatsByChar?.[char] : undefined;
  if (stats) {
    let total = 0;
    let maxFreq = 0;
    for (const c of Object.values(stats)) {
      total += c;
      if (c > maxFreq) maxFreq = c;
    }
    if (total > 0 && maxFreq > 0) {
      const exactFreq = stats[userCount] ?? 0;
      if (exactFreq > 0) {
        const ratio = exactFreq / maxFreq;
        countScore = Math.max(0.58, Math.min(1.0, 0.58 + 0.42 * ratio));
      } else {
        let minDiff = Infinity;
        for (const k of Object.keys(stats)) {
          const diff = Math.abs(userCount - Number(k));
          if (diff < minDiff) minDiff = diff;
        }
        countScore = minDiff === 1 ? 0.42 : minDiff === 2 ? 0.18 : 0.06;
      }
    }
  }

  // 2. Learned Stroke Order & Direction Score (書き順 & 書く方向) — custom data ONLY
  const models = customModelRaw?.enabled ? customStrokeModels.get(char) ?? [] : [];
  if (models.length === 0) {
    return { directionScore: 0.5, orderScore: 0.5, countScore, hasExemplars: false };
  }

  let bestDir = 0;
  let bestOrder = 0;

  for (const model of models) {
    const mLen = model.length;
    const uLen = userSigs.length;

    if (uLen === mLen) {
      let sum = 0;
      for (let i = 0; i < mLen; i++) {
        sum += compareStrokeSignatures(userSigs[i], model[i]);
      }
      const inOrderAvg = sum / mLen;

      let outOfOrderBonus = 0;
      if (mLen >= 2) {
        const revSum =
          userSigs.reduce((acc, s, i) => acc + compareStrokeSignatures(s, model[mLen - 1 - i]), 0) /
          mLen;
        if (revSum > inOrderAvg + 0.14) {
          outOfOrderBonus = -0.26;
        }
      }

      const ordScore = Math.max(0, Math.min(1, inOrderAvg + outOfOrderBonus));
      if (ordScore > bestOrder) bestOrder = ordScore;
      if (inOrderAvg > bestDir) bestDir = inOrderAvg;
    } else {
      const minLen = Math.min(uLen, mLen);
      const maxLen = Math.max(uLen, mLen);
      let sum = 0;
      for (let i = 0; i < minLen; i++) {
        sum += compareStrokeSignatures(userSigs[i], model[i]);
      }
      const partialAvg = minLen > 0 ? sum / maxLen : 0;
      const ordScore = Math.max(0, partialAvg * 0.82);
      if (ordScore > bestOrder) bestOrder = ordScore;
      if (partialAvg > bestDir) bestDir = partialAvg;
    }
  }

  return { directionScore: bestDir, orderScore: bestOrder, countScore, hasExemplars: true };
}

export function blurGrid(src: Float32Array): Float32Array {
  const dst = new Float32Array(GRID_LEN);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      let sum = 0;
      let weight = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= GRID) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= GRID) continue;
          const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
          sum += src[ny * GRID + nx] * w;
          weight += w;
        }
      }
      dst[y * GRID + x] = sum / weight;
    }
  }
  return dst;
}

export function computeHOG(grid: Float32Array): Float32Array {
  const hog = new Float32Array(HOG_LEN);
  const cellSize = GRID / HOG_CELLS;

  for (let y = 1; y < GRID - 1; y++) {
    const cy = Math.min(HOG_CELLS - 1, Math.floor(y / cellSize));
    for (let x = 1; x < GRID - 1; x++) {
      const gx = grid[y * GRID + (x + 1)] - grid[y * GRID + (x - 1)];
      const gy = grid[(y + 1) * GRID + x] - grid[(y - 1) * GRID + x];
      const mag = Math.hypot(gx, gy);
      if (mag < 0.04) continue;

      let angle = Math.atan2(gy, gx);
      if (angle < 0) angle += Math.PI;
      const bin = Math.min(3, Math.floor((angle / Math.PI) * 4));
      const cx = Math.min(HOG_CELLS - 1, Math.floor(x / cellSize));
      hog[(cy * HOG_CELLS + cx) * 4 + bin] += mag;
    }
  }
  return hog;
}

export function vectorNorm(vec: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < vec.length; i++) sum += vec[i] * vec[i];
  return Math.sqrt(sum) || 1;
}

function cosineSim(a: Float32Array, aNorm: number, b: Float32Array, bNorm: number): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot / (aNorm * bNorm);
}

export function countEnclosedHoles(raw: Float32Array): number {
  const threshold = 0.22;
  const visited = new Uint8Array(GRID_LEN);
  const queue = new Int32Array(GRID_LEN);

  let head = 0;
  let tail = 0;
  const enqueue = (idx: number) => {
    if (!visited[idx] && raw[idx] < threshold) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < GRID; x++) {
    enqueue(x);
    enqueue((GRID - 1) * GRID + x);
  }
  for (let y = 0; y < GRID; y++) {
    enqueue(y * GRID);
    enqueue(y * GRID + (GRID - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % GRID;
    const y = (idx - x) / GRID;
    if (x > 0) enqueue(idx - 1);
    if (x < GRID - 1) enqueue(idx + 1);
    if (y > 0) enqueue(idx - GRID);
    if (y < GRID - 1) enqueue(idx + GRID);
  }

  let holes = 0;
  for (let i = 0; i < GRID_LEN; i++) {
    if (!visited[i] && raw[i] < threshold) {
      let count = 0;
      head = 0;
      tail = 0;
      visited[i] = 1;
      queue[tail++] = i;
      while (head < tail) {
        const idx = queue[head++];
        count++;
        const x = idx % GRID;
        const y = (idx - x) / GRID;
        if (x > 0 && !visited[idx - 1] && raw[idx - 1] < threshold) {
          visited[idx - 1] = 1;
          queue[tail++] = idx - 1;
        }
        if (x < GRID - 1 && !visited[idx + 1] && raw[idx + 1] < threshold) {
          visited[idx + 1] = 1;
          queue[tail++] = idx + 1;
        }
        if (y > 0 && !visited[idx - GRID] && raw[idx - GRID] < threshold) {
          visited[idx - GRID] = 1;
          queue[tail++] = idx - GRID;
        }
        if (y < GRID - 1 && !visited[idx + GRID] && raw[idx + GRID] < threshold) {
          visited[idx + GRID] = 1;
          queue[tail++] = idx + GRID;
        }
      }
      if (count >= 4) holes++;
    }
  }
  return holes;
}

function rasterizeCanvasBounds(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): { rawAspect: Float32Array; rawStretch: Float32Array; aspectRatio: number } | null {
  const img = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = img[(y * w + x) * 4 + 3];
      if (alpha > 24) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  const bw = Math.max(1, maxX - minX + 1);
  const bh = Math.max(1, maxY - minY + 1);
  const aspectRatio = bw / bh;

  const rawAspect = new Float32Array(GRID_LEN);
  const rawStretch = new Float32Array(GRID_LEN);
  const maxDim = Math.max(bw, bh);
  const pad = 2;
  const drawSize = GRID - pad * 2;
  const scaleA = drawSize / maxDim;
  const offsetX = pad + (drawSize - bw * scaleA) / 2;
  const offsetY = pad + (drawSize - bh * scaleA) / 2;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const alpha = img[(y * w + x) * 4 + 3] / 255;
      if (alpha < 0.08) continue;

      const ax = Math.min(GRID - 1, Math.max(0, Math.floor(offsetX + (x - minX) * scaleA)));
      const ay = Math.min(GRID - 1, Math.max(0, Math.floor(offsetY + (y - minY) * scaleA)));
      if (alpha > rawAspect[ay * GRID + ax]) rawAspect[ay * GRID + ax] = alpha;

      const sx = Math.min(GRID - 1, Math.max(0, Math.floor(pad + ((x - minX) / bw) * drawSize)));
      const sy = Math.min(GRID - 1, Math.max(0, Math.floor(pad + ((y - minY) / bh) * drawSize)));
      if (alpha > rawStretch[sy * GRID + sx]) rawStretch[sy * GRID + sx] = alpha;
    }
  }

  return { rawAspect, rawStretch, aspectRatio };
}

function pushTemplateFromCanvas(
  list: CharTemplate[],
  char: string,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  const ras = rasterizeCanvasBounds(ctx, w, h);
  if (!ras) return;
  const aspectVec = blurGrid(ras.rawAspect);
  const stretchVec = blurGrid(ras.rawStretch);
  const hogVec = computeHOG(aspectVec);
  list.push({
    char,
    aspectVec,
    aspectNorm: vectorNorm(aspectVec),
    stretchVec,
    stretchNorm: vectorNorm(stretchVec),
    hogVec,
    hogNorm: vectorNorm(hogVec),
    aspectRatio: ras.aspectRatio,
    holes: countEnclosedHoles(ras.rawStretch),
    hasAscender: ASCENDER_CHARS.has(char),
    hasDescender: DESCENDER_CHARS.has(char),
    isLower: char >= 'a' && char <= 'z',
  });
}

function getTemplates(): CharTemplate[] {
  if (cachedTemplates) return cachedTemplates;
  if (typeof document === 'undefined') return [];

  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  const list: CharTemplate[] = [];
  const slants = [0, -0.15];
  const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-'".split('');

  for (const ch of charset) {
    for (let fIdx = 0; fIdx < TEMPLATE_FONTS.length; fIdx++) {
      const font = TEMPLATE_FONTS[fIdx];
      const angleList = fIdx <= 1 ? slants : [0];
      for (const shear of angleList) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = font;
        if (shear !== 0) {
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.transform(1, 0, shear, 1, 0, 0);
          ctx.fillText(ch, 0, 0);
        } else {
          ctx.fillText(ch, canvas.width / 2, canvas.height / 2);
        }
        ctx.restore();
        pushTemplateFromCanvas(list, ch, ctx, canvas.width, canvas.height);
      }
    }
  }

  // Also rasterize canonical handwritten allographs so shape matching aligns with real handwriting!
  for (const [ch, variants] of Object.entries(CANONICAL_STROKE_MODELS)) {
    const isTall = ASCENDER_CHARS.has(ch) || DESCENDER_CHARS.has(ch);
    const boxW = WIDE_CHARS.has(ch) ? 62 : NARROW_CHARS.has(ch) ? 30 : 48;
    const boxH = isTall ? 68 : 48;
    const ox = (canvas.width - boxW) / 2;
    const oy = (canvas.height - boxH) / 2;

    for (const strokes of variants) {
      for (const shear of slants) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 5.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (shear !== 0) {
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.transform(1, 0, shear, 1, 0, 0);
          ctx.translate(-canvas.width / 2, -canvas.height / 2);
        }

        for (const poly of strokes) {
          if (poly.length === 0) continue;
          ctx.beginPath();
          ctx.moveTo(ox + poly[0][0] * boxW, oy + poly[0][1] * boxH);
          for (let i = 1; i < poly.length; i++) {
            ctx.lineTo(ox + poly[i][0] * boxW, oy + poly[i][1] * boxH);
          }
          ctx.stroke();
        }
        ctx.restore();
        pushTemplateFromCanvas(list, ch, ctx, canvas.width, canvas.height);
      }
    }
  }

  cachedTemplates = list;
  return list;
}

interface StrokeBox {
  stroke: HandwritingStroke;
  orderIndex: number; // Exact chronological stroke order written by the user!
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  rowIndex: number;
  isDot: boolean;
  isHBar: boolean;
  isMicroSpeck: boolean;
}

function computeStrokeBox(
  stroke: HandwritingStroke,
  orderIndex: number,
  rows: RulingRowGeometry[]
): StrokeBox {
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
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  let bestRow = 0;
  let bestDist = Infinity;
  for (const r of rows) {
    const center = (r.mid + r.base) / 2;
    const dist = Math.abs(cy - center);
    if (dist < bestDist) {
      bestDist = dist;
      bestRow = r.index;
    }
  }

  const row = rows[bestRow] || rows[0];
  const xHeight = Math.max(12, row ? row.base - row.mid : 24);
  const isMicroSpeck = stroke.points.length <= 2 && width < 4 && height < 4;
  const isDot = width < xHeight * 0.48 && height < xHeight * 0.48;
  const isHBar = width > height * 1.9 && width >= xHeight * 0.22 && height < xHeight * 0.56;

  return {
    stroke,
    orderIndex,
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    cx,
    cy,
    rowIndex: bestRow,
    isDot,
    isHBar,
    isMicroSpeck,
  };
}

interface CharCluster {
  /** Kept in exact chronological writing order (orderIndex asc) */
  boxes: StrokeBox[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  rowIndex: number;
  hasUpperDot: boolean;
  hasCrossbar: boolean;
}

function makeCluster(boxes: StrokeBox[], rowIndex: number): CharCluster {
  // CRITICAL: preserve chronological order for stroke order & direction analysis!
  const ordered = [...boxes].sort((a, b) => a.orderIndex - b.orderIndex);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of ordered) {
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  const hasUpperDot =
    ordered.length >= 2 &&
    ordered.some(b => {
      if (!b.isDot) return false;
      const others = ordered.filter(o => o !== b);
      const otherTop = Math.min(...others.map(o => o.minY));
      return b.maxY <= otherTop + Math.max(6, (maxY - minY) * 0.34);
    });
  const hasCrossbar = ordered.length >= 2 && ordered.some(b => b.isHBar);
  return { boxes: ordered, minX, minY, maxX, maxY, rowIndex, hasUpperDot, hasCrossbar };
}

function maybeSplitWideCluster(group: StrokeBox[], xHeight: number): StrokeBox[][] {
  if (group.length < 2) return [group];
  const gMinX = Math.min(...group.map(b => b.minX));
  const gMaxX = Math.max(...group.map(b => b.maxX));
  const totalW = gMaxX - gMinX;
  if (totalW <= xHeight * 1.75 || group.some(b => b.isHBar)) return [group];

  const sorted = [...group].sort((a, b) => a.cx - b.cx);
  let bestSplit = -1;
  let bestScore = Infinity;
  for (let i = 1; i < sorted.length; i++) {
    const leftMax = Math.max(...sorted.slice(0, i).map(b => b.maxX));
    const rightMin = Math.min(...sorted.slice(i).map(b => b.minX));
    const overlap = leftMax - rightMin;
    if (overlap < xHeight * 0.08 && overlap < bestScore) {
      bestScore = overlap;
      bestSplit = i;
    }
  }
  if (bestSplit > 0) {
    return [sorted.slice(0, bestSplit), sorted.slice(bestSplit)];
  }
  return [group];
}

function getGroupUpperCenterX(group: StrokeBox[], gMinY: number, gMaxY: number, fallbackCx: number): number {
  const upperCut = gMinY + Math.max(8, (gMaxY - gMinY) * 0.48);
  let sumX = 0;
  let cnt = 0;
  for (const gb of group) {
    for (const p of gb.stroke.points) {
      if (p.y <= upperCut) {
        sumX += p.x;
        cnt++;
      }
    }
  }
  return cnt > 0 ? sumX / cnt : fallbackCx;
}

function segmentRowIntoClusters(
  rowBoxes: StrokeBox[],
  row: RulingRowGeometry,
  allowPunctuation = true
): CharCluster[] {
  if (rowBoxes.length === 0) return [];
  const xHeight = Math.max(12, row.base - row.mid);

  const nonSpecks = rowBoxes.filter(b => !b.isMicroSpeck || b.cy < row.mid + xHeight * 0.35);
  const working = nonSpecks.length > 0 ? nonSpecks : rowBoxes;

  const dots: StrokeBox[] = [];
  const crossbars: StrokeBox[] = [];
  const main: StrokeBox[] = [];
  for (const b of working) {
    if (b.isDot && b.cy < row.base - xHeight * 0.35) {
      dots.push(b);
    } else if (b.isHBar && b.cy < row.base - xHeight * 0.12) {
      crossbars.push(b);
    } else {
      main.push(b);
    }
  }

  main.sort((a, b) => a.minX - b.minX);

  const clusters: StrokeBox[][] = [];
  for (const box of main) {
    let targetCluster: StrokeBox[] | null = null;
    let bestScore = -Infinity;

    for (const group of clusters) {
      let gMinX = Infinity;
      let gMaxX = -Infinity;
      let gMinY = Infinity;
      let gMaxY = -Infinity;
      for (const gb of group) {
        if (gb.minX < gMinX) gMinX = gb.minX;
        if (gb.maxX > gMaxX) gMaxX = gb.maxX;
        if (gb.minY < gMinY) gMinY = gb.minY;
        if (gb.maxY > gMaxY) gMaxY = gb.maxY;
      }

      const overlapX = Math.min(gMaxX, box.maxX) - Math.max(gMinX, box.minX);
      const minW = Math.min(gMaxX - gMinX, box.width);
      const xGap = Math.max(0, Math.max(gMinX - box.maxX, box.minX - gMaxX));
      const verticalOverlap = Math.min(gMaxY, box.maxY) - Math.max(gMinY, box.minY);
      const touches = verticalOverlap > -xHeight * 0.24;

      const isCrossMerge =
        (box.isHBar || group.some(gb => gb.isHBar)) &&
        touches &&
        (overlapX > -xHeight * 0.16 || Math.abs(box.cx - (gMinX + gMaxX) / 2) < xHeight * 0.56);

      const isOverlapMerge =
        touches &&
        ((minW > 0 && overlapX > minW * 0.22) || overlapX > xHeight * 0.11);

      const combinedW = Math.max(gMaxX, box.maxX) - Math.min(gMinX, box.minX);
      const notTooWide = combinedW < xHeight * 1.95 || box.isHBar || group.some(gb => gb.isHBar);

      const isClosePart =
        touches &&
        xGap <= xHeight * 0.08 &&
        notTooWide &&
        combinedW < xHeight * 1.3;

      if ((isCrossMerge || isOverlapMerge || isClosePart) && notTooWide) {
        const score = overlapX - xGap;
        if (score > bestScore) {
          bestScore = score;
          targetCluster = group;
        }
      }
    }

    if (targetCluster) {
      targetCluster.push(box);
    } else {
      clusters.push([box]);
    }
  }

  // Re-attach horizontal crossbars (t, f, T, H, I, E, F, A) to vertical/stem bodies before dots
  for (const bar of crossbars) {
    let bestGroup: StrokeBox[] | null = null;
    let bestScore = Infinity;
    for (const group of clusters) {
      let gMinX = Infinity;
      let gMaxX = -Infinity;
      let gMinY = Infinity;
      let gMaxY = -Infinity;
      for (const gb of group) {
        if (gb.minX < gMinX) gMinX = gb.minX;
        if (gb.maxX > gMaxX) gMaxX = gb.maxX;
        if (gb.minY < gMinY) gMinY = gb.minY;
        if (gb.maxY > gMaxY) gMaxY = gb.maxY;
      }
      const gCx = (gMinX + gMaxX) / 2;
      const gW = gMaxX - gMinX;
      const gH = gMaxY - gMinY;
      const overlapX = Math.min(gMaxX, bar.maxX) - Math.max(gMinX, bar.minX);
      const verticalOverlap = Math.min(gMaxY, bar.maxY) - Math.max(gMinY, bar.minY);
      const touchesVert = verticalOverlap > -xHeight * (allowPunctuation ? 0.3 : 0.45);
      const dxCenter = Math.abs(bar.cx - gCx);
      const dxLeftSpine = Math.abs(bar.minX - gMinX);
      const maxOverlapAllowed = allowPunctuation ? -xHeight * 0.18 : -xHeight * 0.55;
      const maxDxAllowed = allowPunctuation ? xHeight * 0.58 : xHeight * 1.05;

      if (
        touchesVert &&
        (overlapX > maxOverlapAllowed || dxCenter < maxDxAllowed || dxLeftSpine < xHeight * 0.42)
      ) {
        let dist = Math.min(dxCenter, dxLeftSpine + xHeight * 0.12);
        if (overlapX > 0) dist -= Math.min(xHeight * 0.45, overlapX);
        if (gH >= xHeight * 0.72) dist -= xHeight * 0.22;
        if (gW < xHeight * 0.75) dist -= xHeight * 0.12;
        if (dist < bestScore) {
          bestScore = dist;
          bestGroup = group;
        }
      }
    }
    if (!bestGroup && !allowPunctuation && clusters.length > 0) {
      let nearestDist = Infinity;
      for (const group of clusters) {
        const gMinX = Math.min(...group.map(g => g.minX));
        const gMaxX = Math.max(...group.map(g => g.maxX));
        const dx = Math.abs(bar.cx - (gMinX + gMaxX) / 2);
        if (dx < xHeight * 1.25 && dx < nearestDist) {
          nearestDist = dx;
          bestGroup = group;
        }
      }
    }
    if (bestGroup) {
      bestGroup.push(bar);
    } else if (allowPunctuation || clusters.length === 0) {
      clusters.push([bar]);
    }
  }

  // Re-attach dots (i, j) to closest compatible stem (using upper-stem center so hooked 'j' matches accurately)
  for (const dot of dots) {
    let bestGroup: StrokeBox[] | null = null;
    let bestDist = Infinity;
    for (const group of clusters) {
      const gMinX = Math.min(...group.map(g => g.minX));
      const gMaxX = Math.max(...group.map(g => g.maxX));
      const gMinY = Math.min(...group.map(g => g.minY));
      const gMaxY = Math.max(...group.map(g => g.maxY));
      const gCx = (gMinX + gMaxX) / 2;
      const topCx = getGroupUpperCenterX(group, gMinY, gMaxY, gCx);
      const dx = Math.min(
        Math.abs(dot.cx - topCx),
        Math.abs(dot.cx - (gCx + xHeight * 0.06))
      );
      const isStemWidth = gMaxX - gMinX < xHeight * 1.15;
      const maxDx = allowPunctuation ? xHeight * 0.8 : xHeight * 1.12;
      if (isStemWidth && dot.cy <= gMinY + xHeight * 0.5 && dx < maxDx) {
        const widthPenalty = (gMaxX - gMinX) * 0.15;
        const scoreDist = dx + widthPenalty;
        if (scoreDist < bestDist) {
          bestDist = scoreDist;
          bestGroup = group;
        }
      }
    }
    if (!bestGroup && !allowPunctuation && clusters.length > 0) {
      let nearestDist = Infinity;
      for (const group of clusters) {
        const gMinX = Math.min(...group.map(g => g.minX));
        const gMaxX = Math.max(...group.map(g => g.maxX));
        const gMinY = Math.min(...group.map(g => g.minY));
        const gMaxY = Math.max(...group.map(g => g.maxY));
        const topCx = getGroupUpperCenterX(group, gMinY, gMaxY, (gMinX + gMaxX) / 2);
        const dx = Math.abs(dot.cx - topCx);
        if (dot.cy <= gMinY + xHeight * 0.65 && dx < xHeight * 1.3 && dx < nearestDist) {
          nearestDist = dx;
          bestGroup = group;
        }
      }
    }
    if (bestGroup) {
      bestGroup.push(dot);
    } else if ((allowPunctuation || clusters.length === 0) && !dot.isMicroSpeck && (dot.width >= 3.5 || dot.height >= 3.5)) {
      clusters.push([dot]);
    }
  }

  // Final word-mode safeguard: never leave a lone small dot/horizontal bar as a standalone cluster
  if (!allowPunctuation && clusters.length >= 2) {
    const isLoneHelper = (group: StrokeBox[]): boolean => {
      if (group.length !== 1) return false;
      const b = group[0];
      return (
        b.isDot ||
        b.isHBar ||
        (b.width > b.height * 1.65 && b.height < xHeight * 0.52) ||
        (b.width < xHeight * 0.45 && b.height < xHeight * 0.45)
      );
    };
    let i = 0;
    while (i < clusters.length && clusters.length >= 2) {
      if (!isLoneHelper(clusters[i])) {
        i++;
        continue;
      }
      const lone = clusters[i][0];
      let targetIdx = -1;
      let minDx = Infinity;
      for (let j = 0; j < clusters.length; j++) {
        if (j === i || isLoneHelper(clusters[j])) continue;
        const gMinX = Math.min(...clusters[j].map(g => g.minX));
        const gMaxX = Math.max(...clusters[j].map(g => g.maxX));
        const dx = Math.abs(lone.cx - (gMinX + gMaxX) / 2);
        if (dx < xHeight * 1.35 && dx < minDx) {
          minDx = dx;
          targetIdx = j;
        }
      }
      if (targetIdx >= 0) {
        clusters[targetIdx].push(lone);
        clusters.splice(i, 1);
        continue;
      }
      i++;
    }
  }

  const finalGroups: StrokeBox[][] = [];
  for (const g of clusters) {
    finalGroups.push(...maybeSplitWideCluster(g, xHeight));
  }

  return finalGroups
    .map(group => makeCluster(group, row.index))
    .sort((a, b) => a.minX - b.minX);
}

function estimateAdaptiveRow(row: RulingRowGeometry, clusters: CharCluster[]): RulingRowGeometry {
  if (clusters.length < 3) return row;
  const xHeight = Math.max(12, row.base - row.mid);
  const bottoms = clusters
    .filter(c => c.maxY - c.minY > xHeight * 0.48 && c.maxY < row.bottom + xHeight * 0.2)
    .map(c => c.maxY)
    .sort((a, b) => a - b);

  if (bottoms.length < 3) return row;
  const estBase = bottoms[Math.min(bottoms.length - 1, Math.floor(bottoms.length * 0.52))];
  const drift = estBase - row.base;
  // Gentle clamp so intentional 4-line placement (upper / mid / descender) is always preserved
  const clampedDrift = Math.max(-xHeight * 0.14, Math.min(xHeight * 0.14, drift * 0.35));
  return {
    ...row,
    top: row.top + clampedDrift * 0.4,
    mid: row.mid + clampedDrift,
    base: row.base + clampedDrift,
    bottom: row.bottom + clampedDrift * 0.4,
  };
}

/** Map a Y coordinate linearly onto canonical 4-line landmarks: top=0.0, mid=0.35, base=0.75, bottom=1.0 */
function mapYToFourLine(y: number, row: RulingRowGeometry): number {
  const topSpan = Math.max(4, row.mid - row.top);
  const midSpan = Math.max(6, row.base - row.mid);
  const botSpan = Math.max(4, row.bottom - row.base);

  if (y < row.top) return ((y - row.top) / topSpan) * 0.35;
  if (y <= row.mid) return ((y - row.top) / topSpan) * 0.35;
  if (y <= row.base) return 0.35 + ((y - row.mid) / midSpan) * 0.4;
  if (y <= row.bottom) return 0.75 + ((y - row.base) / botSpan) * 0.25;
  return 1.0 + ((y - row.bottom) / botSpan) * 0.25;
}

const SAME_SHAPE_CASE_LOWER = new Set('ckopsuvwxz'.split(''));
const SAME_SHAPE_CASE_UPPER = new Set('CKOPSUVWXZ'.split(''));
const X_HEIGHT_ONLY_LOWER = new Set('acemnorsuvwxz'.split(''));
const PURE_ASCENDER_LOWER = new Set('bdhkl'.split(''));

/** Analyze exact ink placement relative to all 4 English ruling lines. */
export function computeFourLineRulingMetrics(
  cluster: { minY: number; maxY: number; boxes: Array<{ stroke: HandwritingStroke }> },
  row: RulingRowGeometry
): FourLineMetrics {
  const normTop = mapYToFourLine(cluster.minY, row);
  const normBot = mapYToFourLine(cluster.maxY, row);
  const normHeight = Math.max(0.02, normBot - normTop);
  const normCenterY = (normTop + normBot) * 0.5;

  let upperCount = 0;
  let midCount = 0;
  let descCount = 0;
  let totalPts = 0;
  for (const b of cluster.boxes) {
    const pts = b.stroke.points;
    for (let i = 0; i < pts.length; i++) {
      const y = pts[i].y;
      totalPts++;
      if (y < row.mid) upperCount++;
      else if (y <= row.base) midCount++;
      else descCount++;
    }
  }
  const denom = Math.max(1, totalPts);
  const upperInkRatio = upperCount / denom;
  const midInkRatio = midCount / denom;
  const descInkRatio = descCount / denom;

  // Slightly stricter than raw pixel touch so tiny line overshoot doesn't misclassify
  const hasAscender = normTop < 0.24 || (normTop < 0.28 && upperInkRatio >= 0.14);
  const hasDescender = normBot > 0.85 || (normBot > 0.81 && descInkRatio >= 0.08);

  let zone: RulingZoneId;
  let zoneLabel: string;
  if (normBot <= 0.42) {
    zone = 'upper_only';
    zoneLabel = '上線付近';
  } else if (normTop >= 0.72) {
    zone = 'lower_only';
    zoneLabel = '下線付近';
  } else if (hasAscender && hasDescender) {
    zone = 'full_desc';
    zoneLabel = '上線〜下線';
  } else if (hasAscender) {
    zone = 'upper_base';
    zoneLabel = '上線〜基準線';
  } else if (hasDescender) {
    zone = 'mid_desc';
    zoneLabel = '中線〜下線';
  } else {
    zone = 'mid_base';
    zoneLabel = '中線〜基準線';
  }

  return {
    normTop,
    normBot,
    normCenterY,
    normHeight,
    hasAscender,
    hasDescender,
    upperInkRatio,
    midInkRatio,
    descInkRatio,
    zone,
    zoneLabel,
  };
}

/**
 * Expected 4-line landmark adjustment (returns delta in roughly [-0.22, +0.16]).
 * Used both in Engine ① scoring and as a calibrated ruling gate after fusing Engine ① + ②a.
 */
function scoreFourLinePlacement(
  char: string,
  m: FourLineMetrics,
  hasUpperDot: boolean
): number {
  let adj = 0;

  const isUpper = char >= 'A' && char <= 'Z';
  const isDescLower = DESCENDER_CHARS.has(char); // g, j, p, q, y
  const isXHeight = X_HEIGHT_ONLY_LOWER.has(char);
  const isPureAscLower = PURE_ASCENDER_LOWER.has(char);

  // Determine canonical top & bottom landmarks for this letter
  let expTop = 0.35;
  let expBot = 0.75;
  if (isUpper) {
    expTop = 0.02;
    expBot = 0.75;
  } else if (isPureAscLower) {
    expTop = 0.03;
    expBot = 0.75;
  } else if (char === 't') {
    expTop = 0.14;
    expBot = 0.75;
  } else if (char === 'f') {
    expTop = 0.03;
    expBot = 0.80; // f can sit on baseline or dip slightly below
  } else if (char === 'i') {
    expTop = hasUpperDot ? 0.14 : 0.35;
    expBot = 0.75;
  } else if (char === 'j') {
    expTop = hasUpperDot ? 0.14 : 0.35;
    expBot = 0.98;
  } else if (isDescLower) {
    expTop = 0.35;
    expBot = 0.98;
  }

  // Smooth continuous alignment bonuses/penalties vs 1st/2nd/3rd/4th lines
  const topErr = Math.abs(m.normTop - expTop);
  const botErr = Math.abs(m.normBot - expBot);

  if (topErr <= 0.11) adj += 0.035;
  else if (topErr >= 0.21) adj -= Math.min(0.11, (topErr - 0.18) * 0.42);

  // Allow f/J/Q/Y slight baseline tolerance; keep baseline tight for others
  const botTol = char === 'f' ? 0.20 : char === 'J' || char === 'Q' ? 0.16 : 0.11;
  if (botErr <= botTol) adj += 0.04;
  else if (botErr >= botTol + 0.08) adj -= Math.min(0.13, (botErr - (botTol + 0.05)) * 0.5);

  // Decisive same-shape uppercase vs lowercase disambiguation (C/c, K/k, O/o, P/p, S/s, U/u, V/v, W/w, X/x, Z/z)
  const clearlyUpperBand = m.normTop < 0.20 && m.normBot <= 0.84;
  const clearlyMidBand = m.normTop >= 0.25 && m.normBot <= 0.84;
  const clearlyDescBand = m.normBot > 0.85;

  if (clearlyUpperBand) {
    if (SAME_SHAPE_CASE_UPPER.has(char)) adj += 0.085;
    if (SAME_SHAPE_CASE_LOWER.has(char) && char !== 'p') adj -= 0.095;
    if (isXHeight) adj -= 0.05;
  } else if (clearlyMidBand) {
    if (SAME_SHAPE_CASE_LOWER.has(char) && char !== 'p') adj += 0.085;
    if (SAME_SHAPE_CASE_UPPER.has(char)) adj -= 0.095;
    if (isUpper && m.upperInkRatio < 0.08) adj -= 0.06;
    if (isPureAscLower && m.upperInkRatio < 0.08) adj -= 0.075;
  }

  // Descender zone gate (g, j, p, q, y vs non-descenders including P/Y/J/a/d/o/q)
  if (clearlyDescBand) {
    if (isDescLower) adj += 0.095;
    else if (char === 'f' || char === 'J' || char === 'Q') adj -= 0.01;
    else if (char === 'P') adj -= 0.13;
    else adj -= 0.09;
  } else if (m.normBot <= 0.80) {
    if (char === 'p') adj -= 0.10;
    else if (isDescLower) adj -= 0.09;
  }

  // Ink-in-upper-zone check for lowercase x-height letters vs tall letters
  if (isXHeight && m.upperInkRatio >= 0.22 && m.normBot <= 0.84) {
    adj -= 0.06;
  }
  if ((isUpper || isPureAscLower) && m.upperInkRatio <= 0.04 && m.normTop >= 0.26) {
    adj -= 0.055;
  }

  return Math.max(-0.24, Math.min(0.16, adj));
}

/** Produce a compact plain-text 4-line placement hint for server-side AI-OCR. */
export function describeFourLinePlacementForOcr(
  strokes: HandwritingStroke[],
  rows: RulingRowGeometry[]
): string | undefined {
  const ink = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (ink.length === 0 || rows.length === 0) return undefined;

  let minY = Infinity;
  let maxY = -Infinity;
  let sumY = 0;
  let cnt = 0;
  for (const s of ink) {
    for (const p of s.points) {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      sumY += p.y;
      cnt++;
    }
  }
  if (!Number.isFinite(minY) || cnt === 0) return undefined;
  const avgY = sumY / cnt;

  let bestRow = rows[0];
  let bestDist = Infinity;
  for (const r of rows) {
    const center = (r.top + r.bottom) * 0.5;
    const d = Math.abs(avgY - center);
    if (d < bestDist) {
      bestDist = d;
      bestRow = r;
    }
  }

  const m = computeFourLineRulingMetrics(
    { minY, maxY, boxes: ink.map(stroke => ({ stroke })) },
    bestRow
  );
  const topPct = Math.round(m.normTop * 100);
  const botPct = Math.round(m.normBot * 100);
  return `4-line ruling coordinates (Line1_top=0%, Line2_mid=35%, Line3_base=75%, Line4_bottom=100%): ink spans ${topPct}%..${botPct}% (zone=${m.zone}, upper=${Math.round(m.upperInkRatio * 100)}%, mid=${Math.round(m.midInkRatio * 100)}%, desc=${Math.round(m.descInkRatio * 100)}%).`;
}

function rasterizeCluster(cluster: CharCluster): {
  aspectVec: Float32Array;
  aspectNorm: number;
  stretchVec: Float32Array;
  stretchNorm: number;
  hogVec: Float32Array;
  hogNorm: number;
  aspectRatio: number;
  holes: number;
  strokeSignatures: StrokeSignature[];
} {
  const rawAspect = new Float32Array(GRID_LEN);
  const rawStretch = new Float32Array(GRID_LEN);
  const bw = Math.max(1, cluster.maxX - cluster.minX);
  const bh = Math.max(1, cluster.maxY - cluster.minY);
  // Clamp extreme aspect ratios for ultra-thin strokes (e.g. 'l', 'I', 'i')
  const aspectRatio = Math.max(0.08, Math.min(8.0, bw / bh));

  const pad = 2;
  const drawSize = GRID - pad * 2;
  const maxDim = Math.max(bw, bh);
  const scaleA = drawSize / maxDim;
  const offsetX = pad + (drawSize - bw * scaleA) / 2;
  const offsetY = pad + (drawSize - bh * scaleA) / 2;

  const stamp = (grid: Float32Array, gx: number, gy: number) => {
    const ix = Math.round(gx);
    const iy = Math.round(gy);
    for (let dy = -1; dy <= 1; dy++) {
      const ny = iy + dy;
      if (ny < 0 || ny >= GRID) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = ix + dx;
        if (nx < 0 || nx >= GRID) continue;
        const val = dx === 0 && dy === 0 ? 1.0 : dx === 0 || dy === 0 ? 0.58 : 0.28;
        const idx = ny * GRID + nx;
        if (val > grid[idx]) grid[idx] = val;
      }
    }
  };

  // Build normalized chronological stroke signatures for order/direction evaluation
  const strokeSignatures: StrokeSignature[] = [];

  for (const box of cluster.boxes) {
    const pts: HandwritingPoint[] = box.stroke.points;
    if (pts.length === 0) continue;

    // Normalize stroke coordinates inside the character bounding box [0..1, 0..1]
    const normPts: NormPt[] = pts.map(p => [
      (p.x - cluster.minX) / bw,
      (p.y - cluster.minY) / bh,
    ]);
    strokeSignatures.push(buildStrokeSignature(normPts, box.isDot));

    if (pts.length === 1) {
      const p = pts[0];
      stamp(rawAspect, offsetX + (p.x - cluster.minX) * scaleA, offsetY + (p.y - cluster.minY) * scaleA);
      stamp(
        rawStretch,
        pad + ((p.x - cluster.minX) / bw) * drawSize,
        pad + ((p.y - cluster.minY) / bh) * drawSize
      );
      continue;
    }

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.min(48, Math.ceil((segLen / maxDim) * GRID * 2.8)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        stamp(rawAspect, offsetX + (x - cluster.minX) * scaleA, offsetY + (y - cluster.minY) * scaleA);
        stamp(
          rawStretch,
          pad + ((x - cluster.minX) / bw) * drawSize,
          pad + ((y - cluster.minY) / bh) * drawSize
        );
      }
    }
  }

  const holes = countEnclosedHoles(rawStretch);
  const aspectVec = blurGrid(rawAspect);
  const stretchVec = blurGrid(rawStretch);
  const hogVec = computeHOG(aspectVec);

  return {
    aspectVec,
    aspectNorm: vectorNorm(aspectVec),
    stretchVec,
    stretchNorm: vectorNorm(stretchVec),
    hogVec,
    hogNorm: vectorNorm(hogVec),
    aspectRatio,
    holes,
    strokeSignatures,
  };
}

function classifyCluster(
  cluster: CharCluster,
  row: RulingRowGeometry,
  _templates: CharTemplate[],
  allowPunctuation = true
): CharacterCandidate[] {
  const xHeight = Math.max(12, row.base - row.mid);
  const cw = Math.max(1, cluster.maxX - cluster.minX);
  const ch = Math.max(1, cluster.maxY - cluster.minY);
  const strokeCount = cluster.boxes.length;

  // Punctuation fast-paths (only active when punctuation is allowed, e.g. idioms/sentences — never in word mode)
  if (allowPunctuation) {
    if (strokeCount === 1 && cluster.boxes[0].isHBar && cw > ch * 1.9 && ch < xHeight * 0.48) {
      return [
        {
          char: '-',
          score: 0.76,
          shapeScore: 0.76,
          directionScore: 0.85,
          orderScore: 1,
          countScore: 1,
          scanScore: 0.76,
          strokeComponent: 0.76,
        },
      ];
    }
    if (cluster.maxY < row.mid + xHeight * 0.35 && ch < xHeight * 0.65 && cw < xHeight * 0.55) {
      return [
        {
          char: "'",
          score: 0.72,
          shapeScore: 0.72,
          directionScore: 0.82,
          orderScore: 1,
          countScore: 1,
          scanScore: 0.72,
          strokeComponent: 0.72,
        },
      ];
    }
  }

  // STRICT CUSTOM-ONLY ENGINE: Never score built-in font templates!
  if (!customModelRaw?.enabled || customPrototypes.length === 0) {
    return [];
  }

  const rulingMetrics = computeFourLineRulingMetrics(cluster, row);
  const { hasAscender, hasDescender } = rulingMetrics;

  const features = rasterizeCluster(cluster);
  const evidence = extractCharEvidence(
    features.stretchVec,
    GRID,
    features.strokeSignatures.map(sig => ({ pts: sig.pts, isDot: sig.isDot })),
    {
      aspectRatio: features.aspectRatio,
      holes: features.holes,
      hasUpperDot: Boolean(cluster.hasUpperDot),
      hasCrossbar: Boolean(cluster.hasCrossbar),
      ruling: {
        normTop: rulingMetrics.normTop,
        normBot: rulingMetrics.normBot,
        upperInkRatio: rulingMetrics.upperInkRatio,
        midInkRatio: rulingMetrics.midInkRatio,
        descInkRatio: rulingMetrics.descInkRatio,
      },
    }
  );
  const topScoresByChar = new Map<string, [number, number]>();

  // 1. Score ONLY user-created custom prototypes with top-K pooling (best * 0.78 + second * 0.22)
  for (const proto of customPrototypes) {
    if (!allowPunctuation && (proto.char === '-' || proto.char === "'")) continue;
    const simAspect = cosineSim(features.aspectVec, features.aspectNorm, proto.aspectVec, proto.aspectNorm);
    const simStretch = cosineSim(features.stretchVec, features.stretchNorm, proto.stretchVec, proto.stretchNorm);
    const simHog = cosineSim(features.hogVec, features.hogNorm, proto.hogVec, proto.hogNorm);

    let shape = simAspect * 0.42 + simHog * 0.36 + simStretch * 0.22;

    const arDiff = Math.abs(Math.log((features.aspectRatio + 0.1) / (proto.aspectRatio + 0.1)));
    shape -= Math.min(0.22, arDiff * 0.12);

    // Classic boolean match + continuous 4-line English ruling placement scoring
    if (hasAscender === proto.hasAscender) shape += 0.05;
    else shape -= hasAscender ? 0.065 : 0.075;

    if (hasDescender === proto.hasDescender) shape += 0.06;
    else shape -= hasDescender ? 0.08 : 0.09;

    shape += scoreFourLinePlacement(proto.char, rulingMetrics, cluster.hasUpperDot) * 0.65;

    if (features.holes >= 1 && LOOP_CHARS.has(proto.char)) shape += 0.05;
    else if (features.holes >= 1 && !LOOP_CHARS.has(proto.char)) shape -= 0.055;

    if (cluster.hasUpperDot) {
      if (DOT_CHARS.has(proto.char)) shape += 0.16;
      else if (proto.char === 'l' || proto.char === 'I' || proto.char === 't') shape -= 0.07;
    } else if (DOT_CHARS.has(proto.char)) {
      shape -= 0.07;
    }

    if (cluster.hasCrossbar && CROSS_CHARS.has(proto.char)) shape += 0.07;

    if (WIDE_CHARS.has(proto.char) && features.aspectRatio < 0.65) shape -= 0.12;
    if (NARROW_CHARS.has(proto.char) && features.aspectRatio > 1.05) shape -= 0.14;

    if (proto.isLower) shape += 0.01;

    // Gentle weight boost for prototypes supported by more user samples
    shape = Math.max(0, Math.min(1, shape * (1 + Math.min(0.04, (proto.weight ?? 1) * 0.02))));

    const pair = topScoresByChar.get(proto.char);
    if (!pair) {
      topScoresByChar.set(proto.char, [shape, -1]);
    } else if (shape > pair[0]) {
      pair[1] = pair[0];
      pair[0] = shape;
    } else if (shape > pair[1]) {
      pair[1] = shape;
    }
  }

  // 2. Engine ②a: Local Deep Learning MLP probability distribution (with dot & crossbar flags)
  const deepProbs = predictWithDeepModel(
    features.aspectVec,
    features.hogVec,
    features.aspectRatio,
    features.holes,
    hasAscender,
    hasDescender,
    cluster.hasUpperDot,
    cluster.hasCrossbar
  );
  const hasDeep = deepProbs.size > 0;

  // 2b. Engine ②b: 4-Channel 28x28 2D-CNN (ink + X/Y gradients + temporal stroke order)
  const clusterStrokes = cluster.boxes.map(b => b.stroke);
  const cnnRes = predictWithCnnModel(clusterStrokes, {
    aspectRatio: features.aspectRatio,
    holes: features.holes,
    hasAscender,
    hasDescender,
    hasUpperDot: Boolean(cluster.hasUpperDot),
    hasCrossbar: Boolean(cluster.hasCrossbar),
  });
  const hasCnn = cnnRes.probs.size > 0;

  // Adaptive per-user engine reliability multipliers (neutral 1.0 until enough feedback)
  const adaptiveWeights = getAdaptiveEngineWeights();
  const mult = adaptiveWeights.multipliers;

  // 3. Engine ③ per-character 2D scan score (4-line placement + loop/dot/crossbar/aspect geometry in [0, 1])
  const computeCharScanScore = (char: string): number => {
    let scan = 0.65;
    scan += scoreFourLinePlacement(char, rulingMetrics, cluster.hasUpperDot) * 1.45;
    if (features.holes >= 1) {
      scan += LOOP_CHARS.has(char) ? 0.08 : -0.12;
    }
    if (cluster.hasUpperDot) {
      if (DOT_CHARS.has(char)) scan += 0.14;
      else if (char === 'l' || char === 'I' || char === 't') scan -= 0.1;
    } else if (DOT_CHARS.has(char)) {
      scan -= 0.1;
    }
    if (cluster.hasCrossbar && CROSS_CHARS.has(char)) scan += 0.08;
    if (WIDE_CHARS.has(char) && features.aspectRatio < 0.65) scan -= 0.14;
    else if (NARROW_CHARS.has(char) && features.aspectRatio > 1.05) scan -= 0.14;
    else scan += 0.03;
    return Math.max(0, Math.min(1, scan));
  };

  // 4. Adaptive weighted fusion across Learned Data + MLP + 4ch 2D-CNN + 2D/4-line Scan + 16-cue Evidence
  const candidates: CharacterCandidate[] = [];
  for (const [char, [best, second]] of topScoresByChar.entries()) {
    const shapeScore = second >= 0 ? best * 0.78 + second * 0.22 : best;
    const { directionScore, orderScore, countScore, hasExemplars } = scoreOrderDirectionAndCount(
      char,
      features.strokeSignatures,
      strokeCount
    );
    const strokeTotal = hasExemplars
      ? shapeScore * 0.48 + directionScore * 0.24 + orderScore * 0.16 + countScore * 0.12
      : shapeScore * 0.8 + countScore * 0.2;
    const deepProb = hasDeep ? (deepProbs.get(char) ?? 0) : undefined;
    const deepCalibrated = deepProb !== undefined ? Math.pow(deepProb, 0.42) : undefined;
    const cnnProb = hasCnn ? (cnnRes.probs.get(char) ?? 0) : undefined;
    const cnnCalibrated = cnnProb !== undefined ? Math.pow(cnnProb, 0.46) : undefined;
    const scanScore = computeCharScanScore(char);
    const evEval = scoreCharByEvidence(char, evidence);

    let wSum = 0.56 * mult.stroke + 0.18 * mult.scan;
    let weighted = strokeTotal * (0.56 * mult.stroke) + scanScore * (0.18 * mult.scan);
    if (deepCalibrated !== undefined) {
      const wd = 0.16 * mult.deep;
      wSum += wd;
      weighted += deepCalibrated * wd;
    }
    if (cnnCalibrated !== undefined) {
      const wc = 0.18 * mult.cnn;
      wSum += wc;
      weighted += cnnCalibrated * wc;
    }
    const baseFused = wSum > 0 ? weighted / wSum : strokeTotal;
    const fused = baseFused + evEval.delta * 0.55 * mult.evidence;

    candidates.push({
      char,
      score: Math.max(0, Math.min(1, fused)),
      shapeScore,
      directionScore,
      orderScore,
      countScore,
      deepScore: deepProb,
      cnnScore: cnnProb,
      scanScore,
      strokeComponent: strokeTotal,
      evidenceScore: evEval.evidenceScore,
      evidenceTags: evEval.matchedTags.slice(0, 3),
    });
  }

  candidates.sort((a, b) => b.score - a.score);

  // 5. Specialist binary pair discriminator tie-breaker (MLP specialists + CNN dynamic personal specialists)
  if (candidates.length >= 2) {
    const topLimit = Math.min(3, candidates.length);
    for (let a = 0; a < topLimit; a++) {
      for (let b = a + 1; b < topLimit; b++) {
        const ca = candidates[a];
        const cb = candidates[b];
        if (Math.abs(ca.score - cb.score) > 0.15) continue;
        const spec = resolveConfusablePair(
          ca.char,
          cb.char,
          features.aspectVec,
          features.hogVec,
          features.aspectRatio,
          features.holes,
          hasAscender,
          hasDescender,
          cluster.hasUpperDot,
          cluster.hasCrossbar
        );
        if (spec && spec.margin >= 0.22) {
          const boost = Math.min(0.055, spec.margin * 0.045 * spec.accuracy);
          if (spec.winner === ca.char) {
            ca.score = Math.min(1, ca.score + boost);
            cb.score = Math.max(0, cb.score - boost * 0.55);
          } else {
            cb.score = Math.min(1, cb.score + boost);
            ca.score = Math.max(0, ca.score - boost * 0.55);
          }
        }
        // Dynamic CNN confusion specialist trained from the user's real recurring mistakes
        const cnnSpec = resolveCnnDynamicPair(ca.char, cb.char, cnnRes.features);
        if (cnnSpec && cnnSpec.margin >= 0.2) {
          const boost = Math.min(0.06, cnnSpec.margin * 0.05 * cnnSpec.accuracy);
          if (cnnSpec.winner === ca.char) {
            ca.score = Math.min(1, ca.score + boost);
            cb.score = Math.max(0, cb.score - boost * 0.5);
          } else {
            cb.score = Math.min(1, cb.score + boost);
            ca.score = Math.max(0, ca.score - boost * 0.5);
          }
        }
      }
    }
    candidates.sort((a, b) => b.score - a.score);
  }

  return candidates.slice(0, 8);
}

/**
 * Shared feature extraction from raw user strokes (used by Admin Handwriting Trainer).
 * Produces vectors 100% identical to recognizeHandwriting().
 */
export function extractFeaturesFromStrokes(strokes: HandwritingStroke[]): ExtractedCharFeatures | null {
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of inkStrokes) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);

  const dummyRow: RulingRowGeometry = {
    index: 0,
    top: minY,
    mid: minY + bh * 0.35,
    base: maxY,
    bottom: maxY + bh * 0.2,
    height: bh * 1.2,
  };
  const boxes = inkStrokes.map((s, idx) => computeStrokeBox(s, idx, [dummyRow]));
  const cluster = makeCluster(boxes, 0);
  const ras = rasterizeCluster(cluster);

  const orderedStrokes: OrderedNormStroke[] = cluster.boxes
    .filter(b => b.stroke.points.length > 0)
    .map(b => {
      const rawNorm: NormPt[] = b.stroke.points.map(p => [
        Number(((p.x - cluster.minX) / bw).toFixed(3)),
        Number(((p.y - cluster.minY) / bh).toFixed(3)),
      ]);
      const resampled = resamplePolyline(rawNorm, RESAMPLE_N).map(
        pt => [Number(pt[0].toFixed(3)), Number(pt[1].toFixed(3))] as NormPt
      );
      return { pts: resampled, isDot: b.isDot };
    });

  return {
    aspectVec: ras.aspectVec,
    stretchVec: ras.stretchVec,
    hogVec: ras.hogVec,
    aspectRatio: ras.aspectRatio,
    holes: ras.holes,
    orderedStrokes,
    strokeCount: cluster.boxes.length,
    hasUpperDot: cluster.hasUpperDot,
    hasCrossbar: cluster.hasCrossbar,
  };
}

export interface WordCharExtractionItem {
  label: string;
  features: ExtractedCharFeatures;
  strokeCount: number;
}

export interface WordCharExtractionResult {
  matched: boolean;
  expectedCount: number;
  clusterCount: number;
  items: WordCharExtractionItem[];
}

/**
 * Segments a written word on the 4-line pad into individual character clusters
 * using the exact same logic as recognizeHandwriting().
 * Returns 1-to-1 labeled feature items ONLY when cluster count matches the
 * expected ASCII letter count (prevents mislabeled training data).
 */
export function extractLabeledCharSamplesFromWord(
  strokes: HandwritingStroke[],
  rows: RulingRowGeometry[],
  expectedWord: string
): WordCharExtractionResult {
  const expectedLetters = expectedWord.replace(/[^a-zA-Z]/g, '');
  const expectedCount = expectedLetters.length;
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (expectedCount === 0 || inkStrokes.length === 0 || rows.length === 0) {
    return { matched: false, expectedCount, clusterCount: 0, items: [] };
  }

  const strokeBoxes = inkStrokes.map((s, idx) => computeStrokeBox(s, idx, rows));
  const byRow = new Map<number, StrokeBox[]>();
  for (const sb of strokeBoxes) {
    const arr = byRow.get(sb.rowIndex);
    if (arr) arr.push(sb);
    else byRow.set(sb.rowIndex, [sb]);
  }

  const sortedRowIds = Array.from(byRow.keys()).sort((a, b) => a - b);
  const allClusters: CharCluster[] = [];
  for (const rowId of sortedRowIds) {
    const baseRow = rows[rowId] || rows[0];
    const clusters = segmentRowIntoClusters(byRow.get(rowId)!, baseRow, false);
    for (const c of clusters) {
      allClusters.push(c);
    }
  }

  if (allClusters.length !== expectedCount) {
    return {
      matched: false,
      expectedCount,
      clusterCount: allClusters.length,
      items: [],
    };
  }

  const items: WordCharExtractionItem[] = [];
  for (let i = 0; i < expectedCount; i++) {
    const clusterStrokes = allClusters[i].boxes.map(b => b.stroke);
    const features = extractFeaturesFromStrokes(clusterStrokes);
    if (!features) {
      return {
        matched: false,
        expectedCount,
        clusterCount: allClusters.length,
        items: [],
      };
    }
    items.push({
      label: expectedLetters[i],
      features,
      strokeCount: clusterStrokes.length,
    });
  }

  return {
    matched: true,
    expectedCount,
    clusterCount: allClusters.length,
    items,
  };
}

/**
 * Shared feature extraction from a rendered canvas (used by synthetic bulk trainer & benchmark).
 */
export function extractFeaturesFromCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): ExtractedCharFeatures | null {
  const ras = rasterizeCanvasBounds(ctx, width, height);
  if (!ras) return null;
  const aspectVec = blurGrid(ras.rawAspect);
  const stretchVec = blurGrid(ras.rawStretch);
  const hogVec = computeHOG(aspectVec);
  return {
    aspectVec,
    stretchVec,
    hogVec,
    aspectRatio: ras.aspectRatio,
    holes: countEnclosedHoles(ras.rawStretch),
    orderedStrokes: [],
    strokeCount: 1,
    hasUpperDot: false,
    hasCrossbar: false,
  };
}

/**
 * Shared feature extraction from 28x28 grayscale pixel data (0..255),
 * compatible with both Kaggle A-Z Handwritten CSV and EMNIST-Letters CSV.
 */
export function extractFeaturesFromGrayscale28(
  pixels: ArrayLike<number>,
  transpose = false
): ExtractedCharFeatures | null {
  const SIZE = 28;
  if (pixels.length < SIZE * SIZE) return null;

  let minX = SIZE;
  let maxX = -1;
  let minY = SIZE;
  let maxY = -1;
  const getPix = (x: number, y: number) => {
    const idx = transpose ? x * SIZE + y : y * SIZE + x;
    return (pixels[idx] || 0) / 255;
  };

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (getPix(x, y) > 0.14) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;

  const bw = Math.max(1, maxX - minX + 1);
  const bh = Math.max(1, maxY - minY + 1);
  const maxDim = Math.max(bw, bh);
  const pad = 2;
  const drawSize = GRID - pad * 2;
  const rawAspect = new Float32Array(GRID_LEN);
  const rawStretch = new Float32Array(GRID_LEN);

  const aspectDrawW = (bw / maxDim) * drawSize;
  const aspectDrawH = (bh / maxDim) * drawSize;
  const offX = pad + (drawSize - aspectDrawW) / 2;
  const offY = pad + (drawSize - aspectDrawH) / 2;

  // Bilinear sample into aspect-preserving and stretched 20x20 grids
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      // Aspect-preserving
      const ax = (gx - offX) / aspectDrawW;
      const ay = (gy - offY) / aspectDrawH;
      if (ax >= 0 && ax <= 1 && ay >= 0 && ay <= 1) {
        const sx = minX + ax * (bw - 1);
        const sy = minY + ay * (bh - 1);
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const x1 = Math.min(SIZE - 1, x0 + 1);
        const y1 = Math.min(SIZE - 1, y0 + 1);
        const fx = sx - x0;
        const fy = sy - y0;
        const v0 = getPix(x0, y0) * (1 - fx) + getPix(x1, y0) * fx;
        const v1 = getPix(x0, y1) * (1 - fx) + getPix(x1, y1) * fx;
        rawAspect[gy * GRID + gx] = v0 * (1 - fy) + v1 * fy;
      }

      // Stretched
      const tx = (gx - pad) / drawSize;
      const ty = (gy - pad) / drawSize;
      if (tx >= 0 && tx <= 1 && ty >= 0 && ty <= 1) {
        const sx = minX + tx * (bw - 1);
        const sy = minY + ty * (bh - 1);
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const x1 = Math.min(SIZE - 1, x0 + 1);
        const y1 = Math.min(SIZE - 1, y0 + 1);
        const fx = sx - x0;
        const fy = sy - y0;
        const v0 = getPix(x0, y0) * (1 - fx) + getPix(x1, y0) * fx;
        const v1 = getPix(x0, y1) * (1 - fx) + getPix(x1, y1) * fx;
        rawStretch[gy * GRID + gx] = v0 * (1 - fy) + v1 * fy;
      }
    }
  }

  const aspectVec = blurGrid(rawAspect);
  const stretchVec = blurGrid(rawStretch);
  const hogVec = computeHOG(aspectVec);

  return {
    aspectVec,
    stretchVec,
    hogVec,
    aspectRatio: bw / bh,
    holes: countEnclosedHoles(rawStretch),
    orderedStrokes: [],
    strokeCount: 1,
    hasUpperDot: false,
    hasCrossbar: false,
  };
}

/**
 * Classifies a pre-extracted single-character feature set against built-in + custom models.
 * Used by the Admin Handwriting Trainer accuracy benchmark.
 */
export function classifyExtractedFeatures(
  features: ExtractedCharFeatures,
  charHint: { hasAscender: boolean; hasDescender: boolean },
  options?: { shapeOnly?: boolean; useCustomModel?: boolean }
): CharacterCandidate[] {
  const templates = getTemplates();
  const shapeOnly = options?.shapeOnly ?? features.orderedStrokes.length === 0;
  const useCustom = (options?.useCustomModel ?? true) && customModelRaw?.enabled && customPrototypes.length > 0;
  const aNorm = vectorNorm(features.aspectVec);
  const sNorm = vectorNorm(features.stretchVec);
  const hNorm = vectorNorm(features.hogVec);

  const bestShapeByChar = new Map<string, number>();

  const evalProto = (
    char: string,
    aspectVec: Float32Array,
    aspectNorm: number,
    stretchVec: Float32Array,
    stretchNorm: number,
    hogVec: Float32Array,
    hogNorm: number,
    aspectRatio: number,
    hasAscender: boolean,
    hasDescender: boolean,
    isLower: boolean,
    boost: number
  ) => {
    if (char === '-' || char === "'") return;
    const simAspect = cosineSim(features.aspectVec, aNorm, aspectVec, aspectNorm);
    const simStretch = cosineSim(features.stretchVec, sNorm, stretchVec, stretchNorm);
    const simHog = cosineSim(features.hogVec, hNorm, hogVec, hogNorm);
    let shape = simAspect * 0.42 + simHog * 0.36 + simStretch * 0.22;

    const arDiff = Math.abs(Math.log((features.aspectRatio + 0.1) / (aspectRatio + 0.1)));
    shape -= Math.min(0.22, arDiff * 0.12);

    if (charHint.hasAscender === hasAscender) shape += 0.06;
    else shape -= charHint.hasAscender ? 0.075 : 0.085;

    if (charHint.hasDescender === hasDescender) shape += 0.07;
    else shape -= charHint.hasDescender ? 0.09 : 0.1;

    if (features.holes >= 1 && LOOP_CHARS.has(char)) shape += 0.05;
    else if (features.holes >= 1 && !LOOP_CHARS.has(char)) shape -= 0.055;

    if (features.hasUpperDot) {
      if (DOT_CHARS.has(char)) shape += 0.16;
      else if (char === 'l' || char === 'I' || char === 't') shape -= 0.07;
    } else if (DOT_CHARS.has(char)) {
      shape -= 0.07;
    }

    if (features.hasCrossbar && CROSS_CHARS.has(char)) shape += 0.07;
    if (WIDE_CHARS.has(char) && features.aspectRatio < 0.65) shape -= 0.12;
    if (NARROW_CHARS.has(char) && features.aspectRatio > 1.05) shape -= 0.14;
    if (isLower) shape += 0.02;

    shape = Math.max(0, Math.min(1, shape * boost));
    const prev = bestShapeByChar.get(char);
    if (prev === undefined || shape > prev) bestShapeByChar.set(char, shape);
  };

  for (const tpl of templates) {
    evalProto(
      tpl.char,
      tpl.aspectVec,
      tpl.aspectNorm,
      tpl.stretchVec,
      tpl.stretchNorm,
      tpl.hogVec,
      tpl.hogNorm,
      tpl.aspectRatio,
      tpl.hasAscender,
      tpl.hasDescender,
      tpl.isLower,
      1.0
    );
  }

  if (useCustom) {
    for (const proto of customPrototypes) {
      evalProto(
        proto.char,
        proto.aspectVec,
        proto.aspectNorm,
        proto.stretchVec,
        proto.stretchNorm,
        proto.hogVec,
        proto.hogNorm,
        proto.aspectRatio,
        proto.hasAscender,
        proto.hasDescender,
        proto.isLower,
        1 + Math.min(0.05, proto.weight * 0.03)
      );
    }
  }

  const userSigs = shapeOnly
    ? []
    : features.orderedStrokes.map(s => buildStrokeSignature(s.pts, s.isDot));

  const candidates: CharacterCandidate[] = [];
  for (const [char, shapeScore] of bestShapeByChar.entries()) {
    if (shapeOnly) {
      candidates.push({
        char,
        score: shapeScore,
        shapeScore,
        directionScore: shapeScore,
        orderScore: shapeScore,
        countScore: 1,
      });
    } else {
      const { directionScore, orderScore, countScore } = scoreOrderDirectionAndCount(
        char,
        userSigs,
        features.strokeCount
      );
      const total =
        shapeScore * 0.42 +
        directionScore * 0.26 +
        orderScore * 0.18 +
        countScore * 0.14;
      candidates.push({
        char,
        score: Math.max(0, Math.min(1, total)),
        shapeScore,
        directionScore,
        orderScore,
        countScore,
      });
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 5);
}

/**
 * Instantly recognize English handwriting holistically (shape + stroke count + stroke order + direction).
 * Zero network calls, zero AI.
 */
export function recognizeHandwriting(
  strokes: HandwritingStroke[],
  rows: RulingRowGeometry[],
  options?: HandwritingRecognitionOptions
): HandwritingRecognitionResult {
  ensureCustomModelLoaded();
  ensureAdaptationCachesHydrated();
  const allowPunctuation = options?.allowPunctuation ?? true;
  const useBeamSearch = options?.useBeamSearch ?? true;
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0 || rows.length === 0) {
    return { text: '', chars: [], durationMs: 0, hasStrokes: false };
  }

  const templates = getTemplates();
  if (templates.length === 0) {
    return { text: '', chars: [], durationMs: 0, hasStrokes: true };
  }

  // Preserve chronological order index for every stroke!
  const strokeBoxes = inkStrokes.map((s, idx) => computeStrokeBox(s, idx, rows));
  const byRow = new Map<number, StrokeBox[]>();
  for (const sb of strokeBoxes) {
    const arr = byRow.get(sb.rowIndex);
    if (arr) arr.push(sb);
    else byRow.set(sb.rowIndex, [sb]);
  }

  const sortedRowIds = Array.from(byRow.keys()).sort((a, b) => a - b);
  const recognizedChars: RecognizedCharBox[] = [];
  const textParts: string[] = [];
  const strokeParts: string[] = [];
  const deepParts: string[] = [];
  const cnnParts: string[] = [];

  const adaptiveRowMap = new Map<number, RulingRowGeometry>();
  const deskewByRow = new Map<number, DeskewEstimate>();
  let primaryDeskewMeta: HandwritingDeskewMeta | undefined;
  let totalBeamPaths = 0;
  let totalBeamSplits = 0;
  let beamOverrideCount = 0;
  let caseAdjustedTotal = 0;

  for (let rIdx = 0; rIdx < sortedRowIds.length; rIdx++) {
    const rowId = sortedRowIds[rIdx];
    const baseRow = rows[rowId] || rows[0];
    const xHeight = Math.max(12, baseRow.base - baseRow.mid);
    const origRowBoxes = byRow.get(rowId)!;
    const origRowStrokes = origRowBoxes.map(b => b.stroke);

    // Estimate baseline tilt & slant per row without mutating original strokes (keeps crisp UI overlay boxes)
    const deskew = estimateRowDeskew(origRowStrokes, baseRow);
    deskewByRow.set(rowId, deskew);
    if (!primaryDeskewMeta && deskew.applied) {
      primaryDeskewMeta = {
        baselineAngleDeg: deskew.baselineAngleDeg,
        slantAngleDeg: deskew.slantAngleDeg,
        applied: true,
      };
    } else if (!primaryDeskewMeta) {
      primaryDeskewMeta = {
        baselineAngleDeg: deskew.baselineAngleDeg,
        slantAngleDeg: deskew.slantAngleDeg,
        applied: false,
      };
    }

    const deskewedStrokes = applyDeskewToStrokes(origRowStrokes, deskew);
    const deskewedBoxes = deskewedStrokes.map((st, idx) =>
      computeStrokeBox(st, origRowBoxes[idx].orderIndex, [baseRow])
    );

    let deskewedClusters = segmentRowIntoClusters(deskewedBoxes, baseRow, allowPunctuation);
    const adaptiveRow = estimateAdaptiveRow(baseRow, deskewedClusters);
    adaptiveRowMap.set(rowId, adaptiveRow);

    // Dictionary-free Beam Search segmentation DAG when row contains wide/connected cursive strokes
    const hasWideConnected =
      useBeamSearch &&
      deskewedClusters.some(c => c.maxX - c.minX > xHeight * 1.48 && c.boxes.length >= 1);
    if (hasWideConnected && deskewedBoxes.length <= 24) {
      let prevEndT: number | undefined;
      const expandedItems: BeamStrokeItem[] = [];
      for (const db of deskewedBoxes) {
        const pts = db.stroke.points;
        const startT = pts[0]?.t;
        const penLift =
          prevEndT !== undefined && startT !== undefined && startT >= prevEndT
            ? Math.min(30000, startT - prevEndT)
            : 0;
        const splitParts = splitStrokeAtVerticalValleys(db.stroke, xHeight, 2);
        splitParts.forEach((sp, sIdx) => {
          const sb = computeStrokeBox(sp, db.orderIndex, [adaptiveRow]);
          expandedItems.push({
            stroke: sp,
            orderIndex: db.orderIndex,
            minX: sb.minX,
            maxX: sb.maxX,
            minY: sb.minY,
            maxY: sb.maxY,
            isDot: sb.isDot,
            isHBar: sb.isHBar,
            penLiftBeforeMs: sIdx === 0 ? penLift : 0,
          });
        });
        const endT = pts[pts.length - 1]?.t;
        if (endT !== undefined) prevEndT = endT;
      }

      if (expandedItems.length > deskewedBoxes.length || expandedItems.length >= 3) {
        const beamRes = runSegmentationBeamSearch(
          expandedItems,
          adaptiveRow,
          group => {
            const gBoxes = group.map(g => computeStrokeBox(g.stroke, g.orderIndex, [adaptiveRow]));
            const gCluster = makeCluster(gBoxes, rowId);
            const gCands = classifyCluster(gCluster, adaptiveRow, templates, allowPunctuation);
            return gCands[0] ? { score: gCands[0].score, char: gCands[0].char } : { score: 0, char: '?' };
          },
          { beamWidth: 8, maxSpan: 4 }
        );
        totalBeamPaths += beamRes.summary.alternatePathCount;
        totalBeamSplits += beamRes.summary.splitDecisions;
        if (
          beamRes.summary.splitDecisions > 0 &&
          beamRes.groups.length > deskewedClusters.length &&
          beamRes.summary.avgBoundaryConfidence >= 0.56
        ) {
          deskewedClusters = beamRes.groups
            .map(grp => makeCluster(grp.map(g => computeStrokeBox(g.stroke, g.orderIndex, [adaptiveRow])), rowId))
            .sort((a, b) => a.minX - b.minX);
          beamOverrideCount++;
        }
      }
    }

    if (rIdx > 0 && deskewedClusters.length > 0 && textParts.length > 0) {
      textParts.push(' ');
      strokeParts.push(' ');
      deepParts.push(' ');
      cnnParts.push(' ');
    }

    // Lookup map from original orderIndex -> original un-deskewed stroke bounds for overlay rendering
    const origBoxByOrder = new Map<number, StrokeBox>();
    for (const ob of origRowBoxes) origBoxByOrder.set(ob.orderIndex, ob);

    const rowRecognized: RecognizedCharBox[] = [];
    let prevMaxX: number | null = null;
    for (let i = 0; i < deskewedClusters.length; i++) {
      const cluster = deskewedClusters[i];
      const gap = prevMaxX !== null ? cluster.minX - prevMaxX : 0;
      const isSpaceBefore = prevMaxX !== null && gap > xHeight * 0.68;

      const candidates = classifyCluster(cluster, adaptiveRow, templates, allowPunctuation);
      const top = candidates[0] || {
        char: '?',
        score: 0,
        shapeScore: 0,
        directionScore: 0,
        orderScore: 0,
        countScore: 0,
      };
      // Track Engine ① (custom stroke), Engine ②a (deep MLP), and Engine ②b (4ch CNN) top chars
      let strokeBestChar = top.char;
      let strokeBestVal = -1;
      let deepBestChar = '';
      let deepBestVal = -1;
      let cnnBestChar = '';
      let cnnBestVal = -1;
      for (const c of candidates) {
        const sVal =
          c.directionScore > 0 || c.orderScore > 0
            ? c.shapeScore * 0.48 + c.directionScore * 0.24 + c.orderScore * 0.16 + c.countScore * 0.12
            : c.shapeScore * 0.8 + c.countScore * 0.2;
        if (sVal > strokeBestVal) {
          strokeBestVal = sVal;
          strokeBestChar = c.char;
        }
        if (c.deepScore !== undefined && c.deepScore > deepBestVal) {
          deepBestVal = c.deepScore;
          deepBestChar = c.char;
        }
        if (c.cnnScore !== undefined && c.cnnScore > cnnBestVal) {
          cnnBestVal = c.cnnScore;
          cnnBestChar = c.char;
        }
      }

      const clusterRuling = computeFourLineRulingMetrics(cluster, adaptiveRow);
      const clusterRas = rasterizeCluster(cluster);
      const clusterEvidence = extractCharEvidence(
        clusterRas.stretchVec,
        GRID,
        clusterRas.strokeSignatures.map(sig => ({ pts: sig.pts, isDot: sig.isDot })),
        {
          aspectRatio: clusterRas.aspectRatio,
          holes: clusterRas.holes,
          hasUpperDot: Boolean(cluster.hasUpperDot),
          hasCrossbar: Boolean(cluster.hasCrossbar),
          ruling: {
            normTop: clusterRuling.normTop,
            normBot: clusterRuling.normBot,
            upperInkRatio: clusterRuling.upperInkRatio,
            midInkRatio: clusterRuling.midInkRatio,
            descInkRatio: clusterRuling.descInkRatio,
          },
        }
      );
      const strokeIndices = cluster.boxes.map(b => b.orderIndex).sort((a, b) => a - b);

      // Compute UI bounding box in original (un-deskewed) canvas coordinates
      let uiMinX = cluster.minX;
      let uiMinY = cluster.minY;
      let uiMaxX = cluster.maxX;
      let uiMaxY = cluster.maxY;
      if (deskew.applied && strokeIndices.length > 0) {
        uiMinX = Infinity;
        uiMinY = Infinity;
        uiMaxX = -Infinity;
        uiMaxY = -Infinity;
        for (const oi of strokeIndices) {
          const ob = origBoxByOrder.get(oi);
          if (!ob) continue;
          if (ob.minX < uiMinX) uiMinX = ob.minX;
          if (ob.minY < uiMinY) uiMinY = ob.minY;
          if (ob.maxX > uiMaxX) uiMaxX = ob.maxX;
          if (ob.maxY > uiMaxY) uiMaxY = ob.maxY;
        }
        if (!Number.isFinite(uiMinX)) {
          uiMinX = cluster.minX;
          uiMinY = cluster.minY;
          uiMaxX = cluster.maxX;
          uiMaxY = cluster.maxY;
        }
      }

      rowRecognized.push({
        char: top.char,
        confidence: top.score,
        candidates,
        strokeCount: cluster.boxes.length,
        minX: uiMinX,
        minY: uiMinY,
        maxX: uiMaxX,
        maxY: uiMaxY,
        rowIndex: rowId,
        isSpaceBefore,
        strokeTopChar: strokeBestChar,
        deepTopChar: deepBestVal >= 0 ? deepBestChar : undefined,
        deepConfidence: deepBestVal >= 0 ? deepBestVal : undefined,
        cnnTopChar: cnnBestVal >= 0 ? cnnBestChar : undefined,
        cnnConfidence: cnnBestVal >= 0 ? cnnBestVal : undefined,
        rulingZone: clusterRuling.zone,
        rulingLabel: clusterRuling.zoneLabel,
        normTop: Math.round(clusterRuling.normTop * 100) / 100,
        normBot: Math.round(clusterRuling.normBot * 100) / 100,
        strokeIndices,
        evidence: clusterEvidence,
      });
      prevMaxX = cluster.maxX;
    }

    // Apply Word-Relative Case Specialist per row (solves c/C, o/O, s/S, v/V, w/W, x/X, z/Z, p/P, k/K!)
    const caseAdjustments = applyWordRelativeCaseCalibration(
      rowRecognized,
      adaptiveRow.mid,
      adaptiveRow.base
    );
    caseAdjustedTotal += caseAdjustments.length;
    for (const adj of caseAdjustments) {
      const target = rowRecognized[adj.charIndex];
      if (!target) continue;
      target.char = target.candidates[0]?.char || adj.nextChar;
      target.confidence = target.candidates[0]?.score ?? target.confidence;
      target.caseReason = adj.reason;
    }

    // Populate margins & uncertainty flags for Active Learning UI highlighting
    for (const rc of rowRecognized) {
      const top1 = rc.candidates[0]?.score ?? rc.confidence;
      const top2 = rc.candidates[1]?.score ?? 0;
      const margin = Math.max(0, Math.round((top1 - top2) * 1000) / 1000);
      rc.margin = margin;
      const disagreeCnn = Boolean(rc.cnnTopChar && rc.cnnTopChar !== rc.char);
      const disagreeDeep = Boolean(rc.deepTopChar && rc.deepTopChar !== rc.char);
      if (top1 < 0.62) {
        rc.isUncertain = true;
        rc.uncertaintyReason = `信頼度低 (${Math.round(top1 * 100)}%)`;
      } else if (margin < 0.1) {
        rc.isUncertain = true;
        rc.uncertaintyReason = `僅差 (${rc.char}/${rc.candidates[1]?.char || '?'})`;
      } else if (disagreeCnn && disagreeDeep) {
        rc.isUncertain = true;
        rc.uncertaintyReason = `エンジン不一致 (${rc.strokeTopChar}/${rc.cnnTopChar})`;
      } else {
        rc.isUncertain = false;
      }

      if (rc.isSpaceBefore) {
        textParts.push(' ');
        strokeParts.push(' ');
        deepParts.push(' ');
        cnnParts.push(' ');
      }
      recognizedChars.push(rc);
      textParts.push(rc.char);
      strokeParts.push(rc.strokeTopChar || rc.char);
      deepParts.push(rc.deepTopChar || rc.strokeTopChar || rc.char);
      cnnParts.push(rc.cnnTopChar || rc.strokeTopChar || rc.char);
    }
  }

  const rawText = textParts.join('').trim();
  const classifySlice = (
    sliceStrokes: HandwritingStroke[],
    row: { index: number; top: number; mid: number; base: number; bottom: number; height: number }
  ): WholeShapeScannedChar | null => {
    if (sliceStrokes.length === 0) return null;
    const effectiveRow = adaptiveRowMap.get(row.index) || row;
    const rowDeskew = deskewByRow.get(row.index);
    const workingSlice =
      rowDeskew && rowDeskew.applied ? applyDeskewToStrokes(sliceStrokes, rowDeskew) : sliceStrokes;
    const boxes = workingSlice.map((st, idx) => computeStrokeBox(st, idx, [effectiveRow]));
    const cluster = makeCluster(boxes, row.index);
    const candidates = classifyCluster(cluster, effectiveRow, templates, allowPunctuation);
    const top = candidates[0] || {
      char: '?',
      score: 0,
      shapeScore: 0,
      directionScore: 0,
      orderScore: 0,
      countScore: 0,
    };
    let strokeBestChar = top.char;
    let strokeBestVal = -1;
    let deepBestChar = '';
    let deepBestVal = -1;
    for (const c of candidates) {
      const sVal =
        c.directionScore > 0 || c.orderScore > 0
          ? c.shapeScore * 0.48 + c.directionScore * 0.24 + c.orderScore * 0.16 + c.countScore * 0.12
          : c.shapeScore * 0.8 + c.countScore * 0.2;
      if (sVal > strokeBestVal) {
        strokeBestVal = sVal;
        strokeBestChar = c.char;
      }
      if (c.deepScore !== undefined && c.deepScore > deepBestVal) {
        deepBestVal = c.deepScore;
        deepBestChar = c.char;
      }
    }
    const clusterRuling = computeFourLineRulingMetrics(cluster, effectiveRow);
    return {
      char: top.char,
      confidence: top.score,
      candidates,
      strokeCount: cluster.boxes.length,
      minX: cluster.minX,
      minY: cluster.minY,
      maxX: cluster.maxX,
      maxY: cluster.maxY,
      rowIndex: row.index,
      isSpaceBefore: false,
      strokeTopChar: strokeBestChar,
      deepTopChar: deepBestVal >= 0 ? deepBestChar : undefined,
      deepConfidence: deepBestVal >= 0 ? deepBestVal : undefined,
      rulingZone: clusterRuling.zone,
      rulingLabel: clusterRuling.zoneLabel,
      normTop: Math.round(clusterRuling.normTop * 100) / 100,
      normBot: Math.round(clusterRuling.normBot * 100) / 100,
    };
  };

  const wholeShape =
    recognizedChars.length >= 2
      ? evaluateWholeShape({
          strokes: inkStrokes,
          rows,
          chars: recognizedChars,
          baseText: rawText,
          classifySlice,
          allowPunctuation,
        }) ?? undefined
      : undefined;

  const finalChars: RecognizedCharBox[] =
    wholeShape?.shouldOverrideText && wholeShape.refinedChars && wholeShape.refinedChars.length > 0
      ? wholeShape.refinedChars.map((sc, scIdx) => ({
          char: sc.char,
          confidence: sc.confidence,
          candidates: sc.candidates.map(c => ({
            char: c.char,
            score: c.score,
            shapeScore: c.shapeScore ?? c.score,
            directionScore: c.directionScore ?? 0,
            orderScore: c.orderScore ?? 0,
            countScore: c.countScore ?? 0,
            deepScore: c.deepScore,
            scanScore: c.scanScore,
            strokeComponent: c.strokeComponent,
          })),
          strokeCount: sc.strokeCount,
          minX: sc.minX,
          minY: sc.minY,
          maxX: sc.maxX,
          maxY: sc.maxY,
          rowIndex: sc.rowIndex,
          isSpaceBefore: sc.isSpaceBefore,
          strokeTopChar: sc.strokeTopChar,
          deepTopChar: sc.deepTopChar,
          deepConfidence: sc.deepConfidence,
          rulingZone: (sc.rulingZone as RulingZoneId) || 'mid_base',
          rulingLabel: sc.rulingLabel,
          normTop: sc.normTop,
          normBot: sc.normBot,
          strokeIndices: sc.strokeIndices,
          evidence: recognizedChars[scIdx]?.evidence,
        }))
      : recognizedChars;

  const finalText =
    wholeShape && wholeShape.shouldOverrideText && wholeShape.matchedText
      ? wholeShape.matchedText
      : rawText;

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const deepStatus = getDeepModelStatus();
  const cnnStatus = getCnnModelStatus();
  const adaptiveMeta = getAdaptiveEngineWeights();

  let strokeScoreSum = 0;
  let deepScoreSum = 0;
  let deepScoredCount = 0;
  let cnnScoreSum = 0;
  let cnnScoredCount = 0;
  let scanScoreSum = 0;
  let evidenceScoreSum = 0;
  let evidenceScoredCount = 0;
  let finalScoreSum = 0;
  let uncertainCharCount = 0;
  const finalStrokeParts: string[] = [];
  const finalDeepParts: string[] = [];
  const finalCnnParts: string[] = [];

  for (let i = 0; i < finalChars.length; i++) {
    const rc = finalChars[i];
    if (rc.isUncertain) uncertainCharCount++;
    if (i > 0 && rc.isSpaceBefore) {
      finalStrokeParts.push(' ');
      finalDeepParts.push(' ');
      finalCnnParts.push(' ');
    }
    const topCand = rc.candidates[0];
    const stVal = topCand?.strokeComponent ?? rc.confidence;
    const scVal = topCand?.scanScore ?? rc.confidence;
    const evVal = topCand?.evidenceScore;
    const dlProb =
      topCand?.deepScore !== undefined
        ? topCand.deepScore
        : rc.deepConfidence;
    const dlCal = dlProb !== undefined ? Math.pow(dlProb, 0.42) : undefined;
    const cnnProb =
      topCand?.cnnScore !== undefined
        ? topCand.cnnScore
        : rc.cnnConfidence;
    const cnnCal = cnnProb !== undefined ? Math.pow(cnnProb, 0.46) : undefined;

    strokeScoreSum += stVal;
    scanScoreSum += scVal;
    if (evVal !== undefined) {
      evidenceScoreSum += evVal;
      evidenceScoredCount++;
    }
    finalScoreSum += rc.confidence;
    if (dlCal !== undefined) {
      deepScoreSum += dlCal;
      deepScoredCount++;
    }
    if (cnnCal !== undefined) {
      cnnScoreSum += cnnCal;
      cnnScoredCount++;
    }
    finalStrokeParts.push(rc.strokeTopChar || rc.char);
    finalDeepParts.push(rc.deepTopChar || rc.strokeTopChar || rc.char);
    finalCnnParts.push(rc.cnnTopChar || rc.strokeTopChar || rc.char);
  }

  const charCount = Math.max(1, finalChars.length);
  const avgStrokeScore = strokeScoreSum / charCount;
  const avgDeepScore = deepScoredCount > 0 ? deepScoreSum / deepScoredCount : undefined;
  const avgCnnScore = cnnScoredCount > 0 ? cnnScoreSum / cnnScoredCount : undefined;
  const avgScanScore = scanScoreSum / charCount;
  const avgEvidenceScore = evidenceScoredCount > 0 ? evidenceScoreSum / evidenceScoredCount : undefined;
  const avgFinalScore = finalScoreSum / charCount;
  const evidenceSummary = buildWordEvidenceSummary(finalChars);

  return {
    text: finalText,
    chars: finalChars,
    durationMs: Math.round((end - start) * 10) / 10,
    hasStrokes: true,
    wholeShape,
    deskewMeta: primaryDeskewMeta,
    evidenceSummary,
    uncertainCharCount,
    beamMeta:
      totalBeamPaths > 0
        ? {
            alternatePathCount: totalBeamPaths,
            splitDecisions: totalBeamSplits,
            bestPathScore: Math.round(avgFinalScore * 1000) / 1000,
            usedBeamOverride: beamOverrideCount > 0,
            avgBoundaryConfidence: Math.round(avgFinalScore * 1000) / 1000,
          }
        : undefined,
    engineSummary: {
      strokeText: (wholeShape?.shouldOverrideText ? finalStrokeParts : strokeParts).join('').trim(),
      deepText: (wholeShape?.shouldOverrideText ? finalDeepParts : deepParts).join('').trim(),
      deepTrained: deepStatus.trained,
      deepClassCount: deepStatus.classCount,
      deepTrainAccuracy: deepStatus.trainAccuracy,
      deepValAccuracy: deepStatus.valAccuracy,
      deepPairSpecialists: deepStatus.pairSpecialistCount,
      deepUsedRawSamples: deepStatus.usedRawSamples,
      cnnText: (wholeShape?.shouldOverrideText ? finalCnnParts : cnnParts).join('').trim(),
      cnnScore: avgCnnScore !== undefined ? Math.round(avgCnnScore * 1000) / 1000 : undefined,
      cnnTrained: cnnStatus.trained,
      cnnValAccuracy: cnnStatus.valAccuracy,
      cnnDynamicSpecialists: cnnStatus.dynamicSpecialistCount,
      cnnHardExamples: cnnStatus.hardExampleCount,
      cnnLoadedFromCache: cnnStatus.loadedFromCache,
      strokeScore: Math.round(avgStrokeScore * 1000) / 1000,
      deepScore: avgDeepScore !== undefined ? Math.round(avgDeepScore * 1000) / 1000 : undefined,
      scanScore: Math.round(avgScanScore * 1000) / 1000,
      evidenceScore: avgEvidenceScore !== undefined ? Math.round(avgEvidenceScore * 1000) / 1000 : undefined,
      finalScore: Math.round(avgFinalScore * 1000) / 1000,
      wholeShapeText: wholeShape?.matchedText ?? undefined,
      wholeShapeScore: wholeShape?.score,
      wholeShapeSource: wholeShape?.source,
      wholeShapeEnvelope: wholeShape?.envelopeCode,
      beamPathCount: totalBeamPaths > 0 ? totalBeamPaths : undefined,
      beamSplitDecisions: totalBeamSplits > 0 ? totalBeamSplits : undefined,
      beamUsedOverride: beamOverrideCount > 0,
      caseAdjustedCount: caseAdjustedTotal > 0 ? caseAdjustedTotal : undefined,
      personalWeightApplied: adaptiveMeta.applied,
    },
  };
}

function normalizeForCompare(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * STRICT, spelling-accurate holistic evaluation.
 * Requires exact character count and order, plus solid holistic score across
 * shape, stroke count, stroke order, and writing direction.
 * Does NOT expose decoded characters in the returned evaluation UI objects.
 */
export function evaluateHandwritingAgainstTarget(
  result: HandwritingRecognitionResult,
  targetWord: string
): TargetMatchEvaluation {
  const expectedClean = targetWord.trim();
  const expectedNorm = normalizeForCompare(expectedClean);
  const expNoSpace = expectedNorm.replace(/\s+/g, '');
  const recognizedNorm = normalizeForCompare(result.text);
  const recNoSpace = recognizedNorm.replace(/\s+/g, '');

  const charMatches: Array<{ status: 'match' | 'close' | 'miss' }> = [];
  let exactCharHits = 0;
  let closeCharHits = 0;
  let sumDir = 0;
  let sumOrder = 0;
  let sumCount = 0;
  let sumTotal = 0;
  let scoredCount = 0;

  const exactLen = result.chars.length === expNoSpace.length && expNoSpace.length > 0;
  const maxLen = Math.max(expNoSpace.length, result.chars.length);

  for (let i = 0; i < maxLen; i++) {
    const expCh = expNoSpace[i] || '';
    const rec = result.chars[i];

    if (!expCh) {
      charMatches.push({ status: 'miss' });
      continue;
    }
    if (!rec) {
      charMatches.push({ status: 'miss' });
      continue;
    }

    const topCand = rec.candidates[0];
    const targetCand = rec.candidates.find(c => c.char.toLowerCase() === expCh);

    if (rec.char.toLowerCase() === expCh && topCand && topCand.score >= 0.42) {
      exactCharHits++;
      sumDir += topCand.directionScore;
      sumOrder += topCand.orderScore;
      sumCount += topCand.countScore;
      sumTotal += topCand.score;
      scoredCount++;
      charMatches.push({ status: 'match' });
    } else if (
      exactLen &&
      targetCand &&
      rec.candidates[1] &&
      rec.candidates[1].char.toLowerCase() === expCh &&
      rec.confidence - targetCand.score <= 0.055 &&
      targetCand.score >= 0.46
    ) {
      // Strictly razor-thin #2 tie ONLY (e.g. near-identical stroke/shape/order)
      closeCharHits++;
      sumDir += targetCand.directionScore;
      sumOrder += targetCand.orderScore;
      sumCount += targetCand.countScore;
      sumTotal += targetCand.score;
      scoredCount++;
      charMatches.push({ status: 'close' });
    } else {
      sumDir += targetCand?.directionScore ?? topCand?.directionScore ?? 0;
      sumOrder += targetCand?.orderScore ?? topCand?.orderScore ?? 0;
      sumCount += targetCand?.countScore ?? topCand?.countScore ?? 0;
      sumTotal += targetCand?.score ?? 0;
      scoredCount++;
      charMatches.push({ status: 'miss' });
    }
  }

  const avgDirectionScore = scoredCount > 0 ? sumDir / scoredCount : 0;
  const avgOrderScore = scoredCount > 0 ? sumOrder / scoredCount : 0;
  const avgCountScore = scoredCount > 0 ? sumCount / scoredCount : 0;
  const avgTotalScore = scoredCount > 0 ? sumTotal / scoredCount : 0;

  // Strict exact spelling check WITH minimum holistic stroke quality!
  const qualityOk = avgTotalScore >= 0.46 && avgCountScore >= 0.5 && avgDirectionScore >= 0.42;

  const isExactMatch =
    exactLen &&
    (recognizedNorm === expectedNorm || recNoSpace === expNoSpace) &&
    exactCharHits === expNoSpace.length &&
    qualityOk;

  // Only allow at most 1 razor-thin #2 tie on words with >= 5 letters (zero misses allowed!)
  const allowedClose = expNoSpace.length >= 5 ? 1 : 0;
  const isCandidateMatch =
    !isExactMatch &&
    exactLen &&
    closeCharHits > 0 &&
    closeCharHits <= allowedClose &&
    exactCharHits + closeCharHits === expNoSpace.length &&
    qualityOk;

  const similarity =
    maxLen > 0 ? Math.max(0, Math.min(1, (exactCharHits + closeCharHits * 0.75) / maxLen)) : 0;

  return {
    expected: expectedClean,
    isExactMatch,
    isCandidateMatch,
    similarity,
    avgDirectionScore,
    avgOrderScore,
    avgCountScore,
    charMatches,
  };
}
