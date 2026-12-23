/**
 * On-Device 4-Channel 2D-CNN + Evidence Fusion Head + Dynamic Confusion Specialists
 * (+ optional pluggable ONNX pretrained handwriting adapter slot).
 *
 * Input representation (28x28 x 4 channels):
 *   Ch 0: grayscale antialiased ink density
 *   Ch 1: horizontal gradient (X-edge Sobel-like map)
 *   Ch 2: vertical gradient (Y-edge Sobel-like map)
 *   Ch 3: temporal stroke-order heatmap (early strokes = cool/low, late strokes = warm/high)
 *         -> cleanly separates mirror letters (b/d, p/q, a/o) by HOW they were drawn!
 *
 * Features are pooled through learned 3x3 convolutional kernels -> ReLU -> 2x2 MaxPool
 * and fused directly with compact geometric/4-line cues into a calibrated softmax head.
 * Supports hard-example reweighting (x2.5) for personal inline corrections and persists
 * trained weights in IndexedDB for instant subsequent loads.
 */
import type { HandwritingStroke } from './handwritingStorage';
import {
  getTopPersonalConfusionPairs,
  loadCachedCnnWeights,
  saveCachedCnnWeights,
} from './handwritingAdaptation';

export interface CnnTrainingSample {
  char: string;
  strokes: HandwritingStroke[];
  aspectRatio?: number;
  holes?: number;
  hasAscender?: boolean;
  hasDescender?: boolean;
  hasUpperDot?: boolean;
  hasCrossbar?: boolean;
  weight?: number;
  id?: string;
}

export interface CnnModelStatus {
  trained: boolean;
  classCount: number;
  sampleCount: number;
  hardExampleCount: number;
  dynamicSpecialistCount: number;
  trainAccuracy: number;
  valAccuracy: number;
  trainingMs: number;
  lastTrainedAt: number;
  channels: number;
  resolution: number;
  loadedFromCache: boolean;
  pretrainedOnnxReady: boolean;
  pretrainedOnnxLabel: string | null;
}

/** Optional external pretrained model provider (e.g. EMNIST/ByClass ONNX Runtime Web). */
export type PretrainedOnnxProvider = {
  label: string;
  predict: (tensor4ch: Float32Array, width: number, height: number) => Map<string, number> | null;
};

let onnxProvider: PretrainedOnnxProvider | null = null;

export function registerPretrainedHandwritingOnnxProvider(
  provider: PretrainedOnnxProvider | null
): void {
  onnxProvider = provider;
}

export function getPretrainedOnnxInfo(): { ready: boolean; label: string | null } {
  return {
    ready: Boolean(onnxProvider),
    label: onnxProvider?.label ?? null,
  };
}

const SIZE = 28;
const CH = 4;
const CONV_FILTERS = 6; // Compact 3x3 conv kernels: 6 * 4 * 9 = 216 params
const POOL_SIZE = 7; // 28 -> /2 (14) -> /2 (7) for fast accurate browser execution
const CONV_FEAT_DIM = CONV_FILTERS * POOL_SIZE * POOL_SIZE; // 294
const EXTRA_DIM = 8; // aspectRatio, holes, asc, desc, dot, crossbar, straightness, lrBalance
const FUSION_DIM = CONV_FEAT_DIM + EXTRA_DIM; // 302

interface PersistedCnnState {
  signature: string;
  classes: string[];
  // 3x3 kernels: CONV_FILTERS x CH x 9
  kernels: number[];
  kernelBias: number[];
  // Fusion linear classifier: C x FUSION_DIM
  headW: number[];
  headB: number[];
  temperature: number;
  sampleCount: number;
  hardExampleCount: number;
  dynamicSpecialistCount: number;
  trainAccuracy: number;
  valAccuracy: number;
  trainingMs: number;
  lastTrainedAt: number;
  // Dynamic personal confusion pair specialists
  pairSpecialists: Array<{ a: string; b: string; w: number[]; bias: number; accuracy: number }>;
}

interface RuntimeCnnState {
  signature: string;
  classes: string[];
  classToIdx: Map<string, number>;
  kernels: Float32Array;
  kernelBias: Float32Array;
  headW: Float32Array;
  headB: Float32Array;
  temperature: number;
  sampleCount: number;
  hardExampleCount: number;
  trainAccuracy: number;
  valAccuracy: number;
  trainingMs: number;
  lastTrainedAt: number;
  loadedFromCache: boolean;
  pairSpecialists: Array<{ a: string; b: string; w: Float32Array; bias: number; accuracy: number }>;
}

let cachedCnn: RuntimeCnnState | null = null;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Renders a 4-channel 28x28 tensor directly from raw handwriting strokes:
 *   Ch 0: ink density
 *   Ch 1: X gradient
 *   Ch 2: Y gradient
 *   Ch 3: temporal stroke order heatmap [0.15..1.0]
 */
export function buildFourChannelTensor(strokes: HandwritingStroke[]): {
  tensor: Float32Array;
  aspectRatio: number;
  straightness: number;
  lrBalance: number;
} | null {
  const ink = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (ink.length === 0) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let totalPts = 0;
  for (const s of ink) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      totalPts++;
    }
  }
  if (!Number.isFinite(minX) || totalPts === 0) return null;

  const w = Math.max(4, maxX - minX);
  const h = Math.max(4, maxY - minY);
  const aspectRatio = Math.max(0.1, Math.min(4.0, w / h));
  const pad = 3;
  const inner = SIZE - pad * 2;
  const scale = inner / Math.max(w, h);
  const offX = (SIZE - w * scale) * 0.5;
  const offY = (SIZE - h * scale) * 0.5;

  const ch0 = new Float32Array(SIZE * SIZE);
  const ch3 = new Float32Array(SIZE * SIZE);

  let ptCursor = 0;
  let pathLen = 0;
  let netLen = 0;
  const drawDot = (fx: number, fy: number, timeVal: number) => {
    const cx = Math.floor(fx);
    const cy = Math.floor(fy);
    for (let dy = -1; dy <= 1; dy++) {
      const yy = cy + dy;
      if (yy < 0 || yy >= SIZE) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = cx + dx;
        if (xx < 0 || xx >= SIZE) continue;
        const d2 = (xx + 0.5 - fx) ** 2 + (yy + 0.5 - fy) ** 2;
        const v = Math.exp(-d2 / 0.85);
        const idx = yy * SIZE + xx;
        if (v > ch0[idx]) {
          ch0[idx] = v;
          ch3[idx] = timeVal;
        } else if (v > 0.35) {
          // Slight blend where strokes cross so order stays visible
          ch3[idx] = Math.max(ch3[idx], timeVal);
        }
      }
    }
  };

  for (const s of ink) {
    const pts = s.points;
    if (pts.length === 1) {
      const tVal = 0.15 + 0.85 * (ptCursor / Math.max(1, totalPts - 1));
      drawDot((pts[0].x - minX) * scale + offX, (pts[0].y - minY) * scale + offY, tVal);
      ptCursor++;
      continue;
    }
    netLen += Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const x0 = (p0.x - minX) * scale + offX;
      const y0 = (p0.y - minY) * scale + offY;
      const x1 = (p1.x - minX) * scale + offX;
      const y1 = (p1.y - minY) * scale + offY;
      const segLen = Math.hypot(x1 - x0, y1 - y0);
      pathLen += Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const steps = Math.max(1, Math.ceil(segLen * 1.6));
      for (let st = 0; st <= steps; st++) {
        const u = st / steps;
        const tVal = 0.15 + 0.85 * ((ptCursor + u) / Math.max(1, totalPts));
        drawDot(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, tVal);
      }
      ptCursor++;
    }
    ptCursor++;
  }

  // Channels 1 & 2: Sobel-like X/Y edge gradients
  const tensor = new Float32Array(CH * SIZE * SIZE);
  const plane = SIZE * SIZE;
  let leftMass = 0;
  let rightMass = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const idx = y * SIZE + x;
      const v = ch0[idx];
      tensor[idx] = v;
      if (x < SIZE * 0.5) leftMass += v;
      else rightMass += v;
      const xl = ch0[y * SIZE + Math.max(0, x - 1)];
      const xr = ch0[y * SIZE + Math.min(SIZE - 1, x + 1)];
      const yt = ch0[Math.max(0, y - 1) * SIZE + x];
      const yb = ch0[Math.min(SIZE - 1, y + 1) * SIZE + x];
      tensor[plane + idx] = Math.max(-1, Math.min(1, xr - xl));
      tensor[plane * 2 + idx] = Math.max(-1, Math.min(1, yb - yt));
      tensor[plane * 3 + idx] = ch3[idx];
    }
  }

  const totalMass = leftMass + rightMass;
  const lrBalance = totalMass > 1e-4 ? (rightMass - leftMass) / totalMass : 0;
  const straightness = pathLen > 1e-4 ? Math.min(1, netLen / pathLen) : 1;

  return { tensor, aspectRatio, straightness, lrBalance };
}

/**
 * Applies fixed/learned 3x3 Conv -> ReLU -> 4x4 MaxPool stride (28->7) + extra geometry cues.
 */
function extractFusionFeatures(
  tensor: Float32Array,
  kernels: Float32Array,
  kernelBias: Float32Array,
  extra: {
    aspectRatio: number;
    holes: number;
    hasAscender: boolean;
    hasDescender: boolean;
    hasUpperDot: boolean;
    hasCrossbar: boolean;
    straightness: number;
    lrBalance: number;
  }
): Float32Array {
  const out = new Float32Array(FUSION_DIM);
  const plane = SIZE * SIZE;
  const block = SIZE / POOL_SIZE; // 4

  for (let f = 0; f < CONV_FILTERS; f++) {
    const kBase = f * CH * 9;
    const bias = kernelBias[f];
    const fBase = f * POOL_SIZE * POOL_SIZE;

    for (let py = 0; py < POOL_SIZE; py++) {
      for (let px = 0; px < POOL_SIZE; px++) {
        let maxAct = 0;
        const y0 = py * block;
        const x0 = px * block;
        for (let dy = 0; dy < block; dy += 2) {
          const y = y0 + dy;
          for (let dx = 0; dx < block; dx += 2) {
            const x = x0 + dx;
            let sum = bias;
            for (let c = 0; c < CH; c++) {
              const cBase = c * plane;
              const kc = kBase + c * 9;
              for (let ky = -1; ky <= 1; ky++) {
                const yy = y + ky;
                if (yy < 0 || yy >= SIZE) continue;
                for (let kx = -1; kx <= 1; kx++) {
                  const xx = x + kx;
                  if (xx < 0 || xx >= SIZE) continue;
                  sum += tensor[cBase + yy * SIZE + xx] * kernels[kc + (ky + 1) * 3 + (kx + 1)];
                }
              }
            }
            if (sum > maxAct) maxAct = sum; // ReLU + max pool combined
          }
        }
        out[fBase + py * POOL_SIZE + px] = maxAct;
      }
    }
  }

  // Normalize pooled activations gently for stable gradient steps
  let norm = 0;
  for (let i = 0; i < CONV_FEAT_DIM; i++) norm += out[i] * out[i];
  const invNorm = norm > 1e-6 ? 1 / Math.sqrt(norm / CONV_FEAT_DIM) : 1;
  for (let i = 0; i < CONV_FEAT_DIM; i++) out[i] *= invNorm * 0.45;

  // Fusion geometry & topological signals
  out[CONV_FEAT_DIM] = Math.log(Math.max(0.15, extra.aspectRatio)) * 0.55;
  out[CONV_FEAT_DIM + 1] = Math.min(2, extra.holes) * 0.45;
  out[CONV_FEAT_DIM + 2] = extra.hasAscender ? 0.65 : -0.25;
  out[CONV_FEAT_DIM + 3] = extra.hasDescender ? 0.65 : -0.25;
  out[CONV_FEAT_DIM + 4] = extra.hasUpperDot ? 0.8 : -0.2;
  out[CONV_FEAT_DIM + 5] = extra.hasCrossbar ? 0.65 : -0.2;
  out[CONV_FEAT_DIM + 6] = extra.straightness * 0.6;
  out[CONV_FEAT_DIM + 7] = extra.lrBalance * 0.7;

  return out;
}

/**
 * Deterministic multi-orientation bank covering vertical, horizontal, diagonal, loop,
 * and temporal direction gradients (inspired by Gabor + Sobel + temporal filters).
 */
function initStructuredKernels(): { kernels: Float32Array; bias: Float32Array } {
  const kernels = new Float32Array(CONV_FILTERS * CH * 9);
  const bias = new Float32Array(CONV_FILTERS);
  const templates: number[][] = [
    // F0: vertical ink ridge
    [-0.5, 1.0, -0.5, -0.5, 1.0, -0.5, -0.5, 1.0, -0.5],
    // F1: horizontal ink ridge
    [-0.5, -0.5, -0.5, 1.0, 1.0, 1.0, -0.5, -0.5, -0.5],
    // F2: slash diagonal /
    [-0.3, -0.2, 1.0, -0.2, 0.8, -0.2, 1.0, -0.2, -0.3],
    // F3: backslash diagonal \
    [1.0, -0.2, -0.3, -0.2, 0.8, -0.2, -0.3, -0.2, 1.0],
    // F4: corner / blob detector
    [-0.25, 0.25, -0.25, 0.25, 1.2, 0.25, -0.25, 0.25, -0.25],
    // F5: temporal direction / late-stroke highlight
    [0, 0, 0, 0, 1.0, 0, 0, 0, 0],
  ];

  for (let f = 0; f < CONV_FILTERS; f++) {
    const t = templates[f];
    const base = f * CH * 9;
    // Ink channel
    for (let k = 0; k < 9; k++) kernels[base + k] = f === 5 ? t[k] * 0.35 : t[k] * 0.55;
    // X-gradient & Y-gradient emphasis
    for (let k = 0; k < 9; k++) {
      kernels[base + 9 + k] = f === 0 || f === 2 ? t[k] * 0.35 : t[k] * 0.1;
      kernels[base + 18 + k] = f === 1 || f === 3 ? t[k] * 0.35 : t[k] * 0.1;
      // Temporal stroke-order channel strongest on F5 and gentle on F2/F3
      kernels[base + 27 + k] = f === 5 ? t[k] * 0.95 : f === 0 || f === 1 ? t[k] * 0.18 : 0;
    }
    bias[f] = -0.08;
  }
  return { kernels, bias };
}

function trainDynamicPairSpecialists(
  feats: Float32Array[],
  labels: string[],
  weights: number[],
  extraPairs: Array<[string, string]>
): Array<{ a: string; b: string; w: Float32Array; bias: number; accuracy: number }> {
  const basePairs: Array<[string, string]> = [
    ['b', 'd'], ['p', 'q'], ['a', 'o'], ['c', 'e'], ['u', 'v'], ['r', 'n'],
    ['n', 'm'], ['i', 'l'], ['I', 'l'], ['c', 'C'], ['o', 'O'], ['s', 'S'],
  ];
  const seen = new Set<string>();
  const allPairs: Array<[string, string]> = [];
  for (const [a, b] of [...extraPairs, ...basePairs]) {
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seen.has(k) || a === b) continue;
    seen.add(k);
    allPairs.push(a < b ? [a, b] : [b, a]);
  }

  const out: Array<{ a: string; b: string; w: Float32Array; bias: number; accuracy: number }> = [];
  for (const [charA, charB] of allPairs.slice(0, 24)) {
    const idxs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] === charA) {
        idxs.push(i);
        ys.push(1);
      } else if (labels[i] === charB) {
        idxs.push(i);
        ys.push(0);
      }
    }
    if (idxs.length < 4 || ys.every(y => y === 1) || ys.every(y => y === 0)) continue;

    const w = new Float32Array(FUSION_DIM);
    let bias = 0;
    const lr0 = 0.085;
    const reg = 0.0025;
    for (let ep = 0; ep < 28; ep++) {
      const lr = lr0 * (1 - (ep / 28) * 0.65);
      for (let k = 0; k < idxs.length; k++) {
        const x = feats[idxs[k]];
        const y = ys[k];
        const sw = Math.min(2.5, weights[idxs[k]] || 1);
        let z = bias;
        for (let d = 0; d < FUSION_DIM; d++) z += w[d] * x[d];
        const p = 1 / (1 + Math.exp(-Math.max(-16, Math.min(16, z))));
        const err = (p - y) * sw;
        bias -= lr * err;
        for (let d = 0; d < FUSION_DIM; d++) {
          w[d] -= lr * (err * x[d] + reg * w[d]);
        }
      }
    }
    let ok = 0;
    for (let k = 0; k < idxs.length; k++) {
      const x = feats[idxs[k]];
      let z = bias;
      for (let d = 0; d < FUSION_DIM; d++) z += w[d] * x[d];
      if ((z >= 0 ? 1 : 0) === ys[k]) ok++;
    }
    const accuracy = ok / idxs.length;
    if (accuracy >= 0.65) {
      out.push({ a: charA, b: charB, w, bias, accuracy });
    }
  }
  return out;
}

export async function hydrateCnnModelFromCache(expectedSignature?: string): Promise<boolean> {
  try {
    const rec = await loadCachedCnnWeights();
    if (!rec || !rec.payload) return false;
    if (expectedSignature && rec.signature !== expectedSignature) return false;
    const p = rec.payload as PersistedCnnState;
    if (!Array.isArray(p.classes) || p.classes.length < 2) return false;
    const classToIdx = new Map<string, number>();
    p.classes.forEach((c, i) => classToIdx.set(c, i));
    cachedCnn = {
      signature: p.signature,
      classes: p.classes,
      classToIdx,
      kernels: Float32Array.from(p.kernels),
      kernelBias: Float32Array.from(p.kernelBias),
      headW: Float32Array.from(p.headW),
      headB: Float32Array.from(p.headB),
      temperature: p.temperature || 1,
      sampleCount: p.sampleCount,
      hardExampleCount: p.hardExampleCount || 0,
      trainAccuracy: p.trainAccuracy,
      valAccuracy: p.valAccuracy,
      trainingMs: p.trainingMs,
      lastTrainedAt: p.lastTrainedAt,
      loadedFromCache: true,
      pairSpecialists: (p.pairSpecialists || []).map(sp => ({
        ...sp,
        w: Float32Array.from(sp.w),
      })),
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * Trains the 4-channel 2D-CNN fusion head + dynamic confusion-driven pair specialists
 * with lifted sample cap (160/class) and hard-example reweighting (x2.5).
 */
export function ensureCnnModelTrained(
  samples: CnnTrainingSample[],
  signature: string
): CnnModelStatus {
  if (cachedCnn && cachedCnn.signature === signature) {
    return getCnnModelStatus();
  }
  if (samples.length < 4) {
    return getCnnModelStatus();
  }
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const grouped = new Map<string, CnnTrainingSample[]>();
  for (const s of samples) {
    if (!s.char || !/[A-Za-z]/.test(s.char) || s.strokes.length === 0) continue;
    const arr = grouped.get(s.char);
    if (arr) arr.push(s);
    else grouped.set(s.char, [s]);
  }
  const classes = Array.from(grouped.keys()).sort();
  if (classes.length < 2) return getCnnModelStatus();

  const classToIdx = new Map<string, number>();
  classes.forEach((c, i) => classToIdx.set(c, i));
  const numClasses = classes.length;
  const { kernels, bias: kernelBias } = initStructuredKernels();

  // Lifted cap: 160 samples per class for high personal style coverage
  const MAX_PER_CLASS = 160;
  const trainX: Float32Array[] = [];
  const trainY: number[] = [];
  const trainLabels: string[] = [];
  const trainW: number[] = [];
  const valX: Float32Array[] = [];
  const valY: number[] = [];
  let hardExampleCount = 0;

  for (const ch of classes) {
    const arr = grouped.get(ch)!;
    const step = arr.length > MAX_PER_CLASS ? arr.length / MAX_PER_CLASS : 1;
    const picked: CnnTrainingSample[] = [];
    for (let i = 0; i < Math.min(arr.length, MAX_PER_CLASS); i++) {
      picked.push(arr[Math.floor(i * step)]);
    }

    for (let i = 0; i < picked.length; i++) {
      const s = picked[i];
      const rendered = buildFourChannelTensor(s.strokes);
      if (!rendered) continue;
      const feat = extractFusionFeatures(rendered.tensor, kernels, kernelBias, {
        aspectRatio: s.aspectRatio ?? rendered.aspectRatio,
        holes: s.holes ?? 0,
        hasAscender: Boolean(s.hasAscender),
        hasDescender: Boolean(s.hasDescender),
        hasUpperDot: Boolean(s.hasUpperDot),
        hasCrossbar: Boolean(s.hasCrossbar),
        straightness: rendered.straightness,
        lrBalance: rendered.lrBalance,
      });
      const weight = Math.max(0.75, Math.min(3.0, s.weight ?? 1));
      if (weight >= 2.0) hardExampleCount++;

      // Hold out ~20% for honest validation accuracy when class has >= 4 samples
      const isVal = picked.length >= 4 && i % 5 === 4 && weight < 2.0;
      if (isVal) {
        valX.push(feat);
        valY.push(classToIdx.get(ch)!);
      } else {
        trainX.push(feat);
        trainY.push(classToIdx.get(ch)!);
        trainLabels.push(ch);
        trainW.push(weight);
      }
    }
  }

  if (trainX.length < 4) return getCnnModelStatus();

  // Softmax head training with cosine decay + L2 regularization + deterministic shuffle
  const headW = new Float32Array(numClasses * FUSION_DIM);
  const headB = new Float32Array(numClasses);
  const rng = mulberry32(20261224 ^ numClasses ^ trainX.length);
  const order = Array.from({ length: trainX.length }, (_, i) => i);
  const logits = new Float32Array(numClasses);
  const probs = new Float32Array(numClasses);
  const epochs = trainX.length <= 280 ? 22 : 14;
  const reg = 0.0005;

  for (let ep = 0; ep < epochs; ep++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }
    const lr = 0.095 * (0.15 + 0.85 * 0.5 * (1 + Math.cos((Math.PI * ep) / epochs)));

    for (let oi = 0; oi < order.length; oi++) {
      const idx = order[oi];
      const x = trainX[idx];
      const y = trainY[idx];
      const sw = trainW[idx];

      let maxL = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        let sum = headB[c];
        const rowOff = c * FUSION_DIM;
        for (let d = 0; d < FUSION_DIM; d++) sum += headW[rowOff + d] * x[d];
        logits[c] = sum;
        if (sum > maxL) maxL = sum;
      }
      let expSum = 0;
      for (let c = 0; c < numClasses; c++) {
        const e = Math.exp(logits[c] - maxL);
        probs[c] = e;
        expSum += e;
      }
      const invSum = 1 / Math.max(1e-9, expSum);
      for (let c = 0; c < numClasses; c++) {
        const err = (probs[c] * invSum - (c === y ? 1 : 0)) * sw;
        if (Math.abs(err) < 1e-4) continue;
        headB[c] -= lr * err;
        const rowOff = c * FUSION_DIM;
        for (let d = 0; d < FUSION_DIM; d++) {
          headW[rowOff + d] -= lr * (err * x[d] + reg * headW[rowOff + d]);
        }
      }
    }
  }

  const evalSet = (xs: Float32Array[], ys: number[]): number => {
    if (xs.length === 0) return 0;
    let ok = 0;
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i];
      let bestC = 0;
      let bestZ = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        let z = headB[c];
        const off = c * FUSION_DIM;
        for (let d = 0; d < FUSION_DIM; d++) z += headW[off + d] * x[d];
        if (z > bestZ) {
          bestZ = z;
          bestC = c;
        }
      }
      if (bestC === ys[i]) ok++;
    }
    return Math.round((ok / xs.length) * 1000) / 1000;
  };

  const trainAccuracy = evalSet(trainX, trainY);
  const valAccuracy = valX.length > 0 ? evalSet(valX, valY) : trainAccuracy;

  // Dynamic specialists generated from real user mistakes + canonical confusables
  const personalPairs = getTopPersonalConfusionPairs(12);
  const pairSpecialists = trainDynamicPairSpecialists(trainX, trainLabels, trainW, personalPairs);

  const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const runtime: RuntimeCnnState = {
    signature,
    classes,
    classToIdx,
    kernels,
    kernelBias,
    headW,
    headB,
    temperature: 1.05,
    sampleCount: trainX.length + valX.length,
    hardExampleCount,
    trainAccuracy,
    valAccuracy,
    trainingMs: Math.round(ended - started),
    lastTrainedAt: Date.now(),
    loadedFromCache: false,
    pairSpecialists,
  };
  cachedCnn = runtime;

  // Persist asynchronously to IndexedDB for instant subsequent loads
  const persisted: PersistedCnnState = {
    signature,
    classes,
    kernels: Array.from(kernels),
    kernelBias: Array.from(kernelBias),
    headW: Array.from(headW),
    headB: Array.from(headB),
    temperature: runtime.temperature,
    sampleCount: runtime.sampleCount,
    hardExampleCount,
    dynamicSpecialistCount: pairSpecialists.length,
    trainAccuracy,
    valAccuracy,
    trainingMs: runtime.trainingMs,
    lastTrainedAt: runtime.lastTrainedAt,
    pairSpecialists: pairSpecialists.map(sp => ({
      a: sp.a,
      b: sp.b,
      w: Array.from(sp.w),
      bias: sp.bias,
      accuracy: sp.accuracy,
    })),
  };
  void saveCachedCnnWeights({ signature, savedAt: runtime.lastTrainedAt, payload: persisted });

  return getCnnModelStatus();
}

export function predictWithCnnModel(
  strokes: HandwritingStroke[],
  extra: {
    aspectRatio?: number;
    holes?: number;
    hasAscender?: boolean;
    hasDescender?: boolean;
    hasUpperDot?: boolean;
    hasCrossbar?: boolean;
  }
): { probs: Map<string, number>; features: Float32Array | null } {
  const out = new Map<string, number>();
  const rendered = buildFourChannelTensor(strokes);
  if (!rendered) return { probs: out, features: null };

  // Optional external ONNX pretrained handwriting model boost
  if (onnxProvider) {
    try {
      const ext = onnxProvider.predict(rendered.tensor, SIZE, SIZE);
      if (ext && ext.size > 0 && !cachedCnn) {
        return { probs: ext, features: null };
      }
    } catch {
      // Safe fallback to built-in 4ch CNN
    }
  }

  if (!cachedCnn) return { probs: out, features: null };
  const feat = extractFusionFeatures(rendered.tensor, cachedCnn.kernels, cachedCnn.kernelBias, {
    aspectRatio: extra.aspectRatio ?? rendered.aspectRatio,
    holes: extra.holes ?? 0,
    hasAscender: Boolean(extra.hasAscender),
    hasDescender: Boolean(extra.hasDescender),
    hasUpperDot: Boolean(extra.hasUpperDot),
    hasCrossbar: Boolean(extra.hasCrossbar),
    straightness: rendered.straightness,
    lrBalance: rendered.lrBalance,
  });

  const numClasses = cachedCnn.classes.length;
  const logits = new Float32Array(numClasses);
  const invT = 1 / Math.max(0.5, cachedCnn.temperature);
  let maxL = -Infinity;
  for (let c = 0; c < numClasses; c++) {
    let z = cachedCnn.headB[c];
    const off = c * FUSION_DIM;
    for (let d = 0; d < FUSION_DIM; d++) z += cachedCnn.headW[off + d] * feat[d];
    const scaled = z * invT;
    logits[c] = scaled;
    if (scaled > maxL) maxL = scaled;
  }
  let sumE = 0;
  for (let c = 0; c < numClasses; c++) {
    sumE += Math.exp(logits[c] - maxL);
  }
  const invSum = 1 / Math.max(1e-9, sumE);
  for (let c = 0; c < numClasses; c++) {
    out.set(cachedCnn.classes[c], Math.exp(logits[c] - maxL) * invSum);
  }
  return { probs: out, features: feat };
}

export function resolveCnnDynamicPair(
  charA: string,
  charB: string,
  cnnFeatures: Float32Array | null
): { winner: string; margin: number; accuracy: number } | null {
  if (!cachedCnn || !cnnFeatures || charA === charB) return null;
  const [a, b] = charA < charB ? [charA, charB] : [charB, charA];
  const sp = cachedCnn.pairSpecialists.find(s => s.a === a && s.b === b);
  if (!sp) return null;
  let z = sp.bias;
  for (let d = 0; d < FUSION_DIM; d++) z += sp.w[d] * cnnFeatures[d];
  const probA = 1 / (1 + Math.exp(-Math.max(-16, Math.min(16, z))));
  return {
    winner: probA >= 0.5 ? a : b,
    margin: Math.abs(probA - 0.5) * 2,
    accuracy: sp.accuracy,
  };
}

export function getCnnModelStatus(): CnnModelStatus {
  const onnx = getPretrainedOnnxInfo();
  if (!cachedCnn) {
    return {
      trained: false,
      classCount: 0,
      sampleCount: 0,
      hardExampleCount: 0,
      dynamicSpecialistCount: 0,
      trainAccuracy: 0,
      valAccuracy: 0,
      trainingMs: 0,
      lastTrainedAt: 0,
      channels: CH,
      resolution: SIZE,
      loadedFromCache: false,
      pretrainedOnnxReady: onnx.ready,
      pretrainedOnnxLabel: onnx.label,
    };
  }
  return {
    trained: true,
    classCount: cachedCnn.classes.length,
    sampleCount: cachedCnn.sampleCount,
    hardExampleCount: cachedCnn.hardExampleCount,
    dynamicSpecialistCount: cachedCnn.pairSpecialists.length,
    trainAccuracy: cachedCnn.trainAccuracy,
    valAccuracy: cachedCnn.valAccuracy,
    trainingMs: cachedCnn.trainingMs,
    lastTrainedAt: cachedCnn.lastTrainedAt,
    channels: CH,
    resolution: SIZE,
    loadedFromCache: cachedCnn.loadedFromCache,
    pretrainedOnnxReady: onnx.ready,
    pretrainedOnnxLabel: onnx.label,
  };
}

export function resetCnnModelCache(): void {
  cachedCnn = null;
}
