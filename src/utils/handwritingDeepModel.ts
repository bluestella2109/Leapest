/**
 * In-browser Deep Learning Engine ②a (v2):
 *   1. High-res 20x20 aspect-preserving ink grid (400 dims)
 *      + 4x4x4 HOG edge orientation histogram (64 dims)
 *      + 6 geometry & ruling flags (log aspect ratio, holes, ascender, descender, upper dot, crossbar)
 *      = 470-dim input vector (was 168-dim / 10x10!)
 *   2. Trained on FULL RAW user samples whenever available (falls back cleanly to prototypes).
 *   3. Always-on spatial/slant/thickness augmentation regardless of sample count.
 *   4. Adam optimizer + Cosine LR decay + Dropout + Temperature Scaling calibration.
 *   5. Honest held-out 80/20 Validation split (valAccuracy & valLoss alongside trainAccuracy).
 *   6. Specialist binary pair discriminators for confusable pairs (b/d, p/q, a/o, u/v, n/m, i/l, c/C, o/O, s/S, k/K, etc.).
 */

export interface DeepModelPrototypeInput {
  char: string;
  aspectVec: Float32Array;
  hogVec: Float32Array;
  aspectRatio: number;
  holes: number;
  hasAscender: boolean;
  hasDescender: boolean;
  hasUpperDot?: boolean;
  hasCrossbar?: boolean;
  weight?: number;
  id?: string;
}

export interface DeepModelPrediction {
  char: string;
  probability: number;
}

export interface DeepModelClassAccuracy {
  char: string;
  count: number;
  correct: number;
  accuracy: number;
}

export interface DeepModelStatus {
  trained: boolean;
  classCount: number;
  sampleCount: number;
  augmentedSampleCount: number;
  trainAccuracy: number;
  valAccuracy: number;
  valLoss: number;
  valSampleCount: number;
  finalLoss: number;
  temperature: number;
  lastTrainedAt: number;
  trainingMs: number;
  inputDim: number;
  hiddenDim: number;
  parameterCount: number;
  pairSpecialistCount: number;
  epochs: number;
  baseLr: number;
  weightDecay: number;
  memoryBytes: number;
  signature: string;
  usedRawSamples: boolean;
  classAccuracies: DeepModelClassAccuracy[];
}

export const CONFUSABLE_PAIRS: ReadonlyArray<[string, string]> = [
  ['b', 'd'],
  ['p', 'q'],
  ['a', 'o'],
  ['a', 'e'],
  ['c', 'e'],
  ['u', 'v'],
  ['r', 'v'],
  ['n', 'm'],
  ['h', 'n'],
  ['i', 'l'],
  ['I', 'l'],
  ['c', 'C'],
  ['o', 'O'],
  ['s', 'S'],
  ['k', 'K'],
  ['p', 'P'],
  ['v', 'V'],
  ['w', 'W'],
  ['x', 'X'],
  ['z', 'Z'],
  ['u', 'U'],
];

const GRID = 20;
const GRID_FEAT_LEN = GRID * GRID; // 400
const HOG_LEN = 64;
const EXTRA_LEN = 6;
const INPUT_DIM = GRID_FEAT_LEN + HOG_LEN + EXTRA_LEN; // 470
const HIDDEN_DIM = 96;
const DEFAULT_BASE_LR = 0.008; // Adam LR
const DEFAULT_WEIGHT_DECAY = 0.0003;
const DROPOUT_RATE = 0.12;

interface BinaryPairSpecialist {
  a: string;
  b: string;
  w: Float32Array;
  bias: number;
  accuracy: number;
  sampleCount: number;
}

interface TrainedDeepState {
  signature: string;
  classes: string[];
  classToIdx: Map<string, number>;
  w1: Float32Array; // HIDDEN_DIM x INPUT_DIM
  b1: Float32Array; // HIDDEN_DIM
  w2: Float32Array; // C x HIDDEN_DIM
  b2: Float32Array; // C
  temperature: number;
  pairSpecialists: BinaryPairSpecialist[];
  sampleCount: number;
  augmentedSampleCount: number;
  trainAccuracy: number;
  valAccuracy: number;
  valLoss: number;
  valSampleCount: number;
  finalLoss: number;
  trainedAt: number;
  trainingMs: number;
  epochs: number;
  usedRawSamples: boolean;
  classAccuracies: DeepModelClassAccuracy[];
}

let cachedState: TrainedDeepState | null = null;

function buildFeatureVector(
  aspectVec: Float32Array,
  hogVec: Float32Array,
  aspectRatio: number,
  holes: number,
  hasAscender: boolean,
  hasDescender: boolean,
  hasUpperDot = false,
  hasCrossbar = false
): Float32Array {
  const out = new Float32Array(INPUT_DIM);

  // Full 20x20 aspect-preserving ink grid (no 10x10 downsampling loss!)
  const aLen = Math.min(GRID_FEAT_LEN, aspectVec.length);
  for (let i = 0; i < aLen; i++) {
    out[i] = aspectVec[i];
  }

  // Gently normalized HOG (64 dims)
  let hMax = 0.001;
  const hLen = Math.min(HOG_LEN, hogVec.length);
  for (let i = 0; i < hLen; i++) {
    if (hogVec[i] > hMax) hMax = hogVec[i];
  }
  for (let i = 0; i < hLen; i++) {
    out[GRID_FEAT_LEN + i] = hogVec[i] / hMax;
  }

  // Geometry & 4-line flags (6 dims)
  const arClamped = Math.max(-2.0, Math.min(2.0, Math.log(Math.max(0.12, aspectRatio))));
  out[GRID_FEAT_LEN + HOG_LEN] = arClamped * 0.5;
  out[GRID_FEAT_LEN + HOG_LEN + 1] = holes >= 1 ? 1.0 : 0.0;
  out[GRID_FEAT_LEN + HOG_LEN + 2] = hasAscender ? 1.0 : -0.45;
  out[GRID_FEAT_LEN + HOG_LEN + 3] = hasDescender ? 1.0 : -0.45;
  out[GRID_FEAT_LEN + HOG_LEN + 4] = hasUpperDot ? 1.0 : -0.2;
  out[GRID_FEAT_LEN + HOG_LEN + 5] = hasCrossbar ? 1.0 : -0.2;

  return out;
}

/** Deterministic shift + mild shear/slant + stroke-thickness jitter on the 20x20 grid */
function augmentFeatureVector(
  base: Float32Array,
  dx: number,
  dy: number,
  shear: number,
  gain: number
): Float32Array {
  const out = new Float32Array(base);
  const half = (GRID - 1) * 0.5;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const sy = y - dy;
      const sx = x - dx - shear * (y - half);
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      if (x0 < 0 || x0 >= GRID - 1 || y0 < 0 || y0 >= GRID - 1) {
        out[y * GRID + x] = 0;
        continue;
      }
      const fx = sx - x0;
      const fy = sy - y0;
      const v0 = base[y0 * GRID + x0] * (1 - fx) + base[y0 * GRID + x0 + 1] * fx;
      const v1 = base[(y0 + 1) * GRID + x0] * (1 - fx) + base[(y0 + 1) * GRID + x0 + 1] * fx;
      const val = (v0 * (1 - fy) + v1 * fy) * gain;
      out[y * GRID + x] = val > 1 ? 1 : val;
    }
  }
  return out;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function resetDeepModelCache(): void {
  cachedState = null;
}

function emptyDeepStatus(classCount = 0, sampleCount = 0): DeepModelStatus {
  return {
    trained: false,
    classCount,
    sampleCount,
    augmentedSampleCount: 0,
    trainAccuracy: 0,
    valAccuracy: 0,
    valLoss: 0,
    valSampleCount: 0,
    finalLoss: 0,
    temperature: 1.0,
    lastTrainedAt: 0,
    trainingMs: 0,
    inputDim: INPUT_DIM,
    hiddenDim: HIDDEN_DIM,
    parameterCount: 0,
    pairSpecialistCount: 0,
    epochs: 0,
    baseLr: DEFAULT_BASE_LR,
    weightDecay: DEFAULT_WEIGHT_DECAY,
    memoryBytes: 0,
    signature: '',
    usedRawSamples: false,
    classAccuracies: [],
  };
}

function buildStatusFromState(state: TrainedDeepState): DeepModelStatus {
  const parameterCount =
    state.w1.length + state.b1.length + state.w2.length + state.b2.length;
  const pairParams = state.pairSpecialists.reduce((acc, s) => acc + s.w.length + 1, 0);
  const memoryBytes = (parameterCount + pairParams) * 4;
  return {
    trained: true,
    classCount: state.classes.length,
    sampleCount: state.sampleCount,
    augmentedSampleCount: state.augmentedSampleCount,
    trainAccuracy: state.trainAccuracy,
    valAccuracy: state.valAccuracy,
    valLoss: state.valLoss,
    valSampleCount: state.valSampleCount,
    finalLoss: state.finalLoss,
    temperature: Math.round(state.temperature * 100) / 100,
    lastTrainedAt: state.trainedAt,
    trainingMs: state.trainingMs,
    inputDim: INPUT_DIM,
    hiddenDim: HIDDEN_DIM,
    parameterCount: parameterCount + pairParams,
    pairSpecialistCount: state.pairSpecialists.length,
    epochs: state.epochs,
    baseLr: DEFAULT_BASE_LR,
    weightDecay: DEFAULT_WEIGHT_DECAY,
    memoryBytes,
    signature: state.signature,
    usedRawSamples: state.usedRawSamples,
    classAccuracies: state.classAccuracies,
  };
}

/**
 * Trains compact regularized logistic binary specialist classifiers for confusable
 * letter pairs (e.g. b/d, p/q, a/o, u/v, c/C, o/O, s/S, k/K).
 */
function trainPairSpecialists(
  features: Float32Array[],
  labels: string[],
  weights: number[]
): BinaryPairSpecialist[] {
  const byChar = new Map<string, number[]>();
  for (let i = 0; i < labels.length; i++) {
    const arr = byChar.get(labels[i]);
    if (arr) arr.push(i);
    else byChar.set(labels[i], [i]);
  }

  const specialists: BinaryPairSpecialist[] = [];
  for (const [charA, charB] of CONFUSABLE_PAIRS) {
    const idxA = byChar.get(charA);
    const idxB = byChar.get(charB);
    if (!idxA || !idxB || idxA.length < 2 || idxB.length < 2) continue;

    // Combine indices (label 0 = charA, label 1 = charB)
    const pairIdx: number[] = [...idxA, ...idxB];
    const pairY = new Uint8Array(pairIdx.length);
    for (let i = idxA.length; i < pairIdx.length; i++) pairY[i] = 1;

    const w = new Float32Array(INPUT_DIM);
    let bias = 0;
    const epochs = 26;
    const lr0 = 0.09;
    const reg = 0.0025;

    for (let ep = 0; ep < epochs; ep++) {
      const lr = lr0 * (1 - (ep / epochs) * 0.65);
      for (let k = 0; k < pairIdx.length; k++) {
        const idx = pairIdx[k];
        const x = features[idx];
        const y = pairY[k];
        const sw = Math.min(1.8, weights[idx] || 1);
        let z = bias;
        for (let d = 0; d < INPUT_DIM; d++) z += w[d] * x[d];
        const pred = 1 / (1 + Math.exp(-Math.max(-18, Math.min(18, z))));
        const err = (pred - y) * sw;
        bias -= lr * err;
        for (let d = 0; d < INPUT_DIM; d++) {
          const xd = x[d];
          if (xd !== 0) {
            w[d] -= lr * (err * xd + reg * w[d]);
          } else {
            w[d] *= 1 - lr * reg;
          }
        }
      }
    }

    let ok = 0;
    for (let k = 0; k < pairIdx.length; k++) {
      const x = features[pairIdx[k]];
      let z = bias;
      for (let d = 0; d < INPUT_DIM; d++) z += w[d] * x[d];
      const predY = z >= 0 ? 1 : 0;
      if (predY === pairY[k]) ok++;
    }
    const accuracy = ok / pairIdx.length;
    if (accuracy >= 0.65) {
      specialists.push({
        a: charA,
        b: charB,
        w,
        bias,
        accuracy,
        sampleCount: pairIdx.length,
      });
    }
  }

  return specialists;
}

/**
 * Finds a temperature scaling factor T in [0.6, 2.2] minimizing NLL on validation logits.
 */
function fitTemperatureScaling(
  valLogits: Float32Array[],
  valLabels: number[],
  numClasses: number
): number {
  if (valLogits.length < 4) return 1.0;
  let bestT = 1.0;
  let bestNll = Infinity;
  for (const T of [0.65, 0.8, 0.9, 1.0, 1.15, 1.3, 1.5, 1.75, 2.0]) {
    const invT = 1 / T;
    let nll = 0;
    for (let i = 0; i < valLogits.length; i++) {
      const l = valLogits[i];
      let maxL = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        const s = l[c] * invT;
        if (s > maxL) maxL = s;
      }
      let sumE = 0;
      for (let c = 0; c < numClasses; c++) {
        sumE += Math.exp(l[c] * invT - maxL);
      }
      const pTrue = Math.exp(l[valLabels[i]] * invT - maxL) / Math.max(1e-9, sumE);
      nll += -Math.log(Math.max(1e-7, pTrue));
    }
    if (nll < bestNll) {
      bestNll = nll;
      bestT = T;
    }
  }
  return bestT;
}

export function ensureDeepModelTrained(
  inputs: DeepModelPrototypeInput[],
  modelSignature: string,
  options?: { usedRawSamples?: boolean }
): DeepModelStatus {
  if (cachedState && cachedState.signature === modelSignature) {
    return buildStatusFromState(cachedState);
  }

  if (inputs.length === 0) {
    cachedState = null;
    return emptyDeepStatus();
  }

  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const classSet = new Set<string>();
  for (const p of inputs) {
    if (p.char && p.char !== '-' && p.char !== "'") classSet.add(p.char);
  }
  const classes = Array.from(classSet).sort();
  if (classes.length < 2) {
    cachedState = null;
    return emptyDeepStatus(classes.length, inputs.length);
  }

  const classToIdx = new Map<string, number>();
  classes.forEach((c, i) => classToIdx.set(c, i));
  const numClasses = classes.length;
  const usedRawSamples = Boolean(options?.usedRawSamples);

  // Cap raw sample count per class so browser training stays fast (~120-350ms)
  const MAX_PER_CLASS = 40;
  const grouped = new Map<string, DeepModelPrototypeInput[]>();
  for (const item of inputs) {
    if (!classToIdx.has(item.char)) continue;
    const arr = grouped.get(item.char);
    if (arr) arr.push(item);
    else grouped.set(item.char, [item]);
  }

  const filteredInputs: DeepModelPrototypeInput[] = [];
  for (const [, arr] of grouped.entries()) {
    if (arr.length <= MAX_PER_CLASS) {
      filteredInputs.push(...arr);
    } else {
      // Evenly stride through samples to keep maximum diversity
      const step = arr.length / MAX_PER_CLASS;
      for (let i = 0; i < MAX_PER_CLASS; i++) {
        filteredInputs.push(arr[Math.floor(i * step)]);
      }
    }
  }

  // Build deterministic stratified 80/20 Train/Val split
  const trainBaseX: Float32Array[] = [];
  const trainBaseY: number[] = [];
  const trainBaseLabels: string[] = [];
  const trainBaseW: number[] = [];

  const valX: Float32Array[] = [];
  const valY: number[] = [];

  const perCharCount = new Map<string, number>();
  for (let i = 0; i < filteredInputs.length; i++) {
    const p = filteredInputs[i];
    const labelIdx = classToIdx.get(p.char);
    if (labelIdx === undefined) continue;
    const cCount = grouped.get(p.char)?.length ?? 1;
    const seen = perCharCount.get(p.char) ?? 0;
    perCharCount.set(p.char, seen + 1);

    const x = buildFeatureVector(
      p.aspectVec,
      p.hogVec,
      p.aspectRatio,
      p.holes,
      p.hasAscender,
      p.hasDescender,
      p.hasUpperDot,
      p.hasCrossbar
    );
    const weight = Math.min(2.2, Math.max(0.75, 0.85 + Math.log1p(p.weight ?? 1) * 0.42));

    // Only put into held-out val set if that class has >= 3 samples so train retains coverage
    const h = hashString(`${p.id ?? i}:${p.char}`);
    const toVal = cCount >= 3 && (seen === cCount - 1 || (cCount >= 5 && h % 5 === 0));
    if (toVal) {
      valX.push(x);
      valY.push(labelIdx);
    } else {
      trainBaseX.push(x);
      trainBaseY.push(labelIdx);
      trainBaseLabels.push(p.char);
      trainBaseW.push(weight);
    }
  }

  // Always-on augmentation (shift + slant/shear + thickness jitter) regardless of total sample count
  const augX: Float32Array[] = [];
  const augY: number[] = [];
  const augW: number[] = [];
  const augRng = mulberry32(20261223 ^ numClasses ^ filteredInputs.length);
  const augCopiesPerSample = trainBaseX.length <= 250 ? 2 : 1;

  for (let i = 0; i < trainBaseX.length; i++) {
    augX.push(trainBaseX[i]);
    augY.push(trainBaseY[i]);
    augW.push(trainBaseW[i]);

    for (let k = 0; k < augCopiesPerSample; k++) {
      const dx = (augRng() * 2 - 1) * 1.15;
      const dy = (augRng() * 2 - 1) * 1.05;
      const shear = (augRng() * 2 - 1) * 0.14;
      const gain = 0.88 + augRng() * 0.24;
      augX.push(augmentFeatureVector(trainBaseX[i], dx, dy, shear, gain));
      augY.push(trainBaseY[i]);
      augW.push(trainBaseW[i] * 0.55);
    }
  }

  const N = augX.length;
  const rng = mulberry32(20261222 ^ numClasses ^ N);

  // He initialization
  const w1 = new Float32Array(HIDDEN_DIM * INPUT_DIM);
  const b1 = new Float32Array(HIDDEN_DIM);
  const w2 = new Float32Array(numClasses * HIDDEN_DIM);
  const b2 = new Float32Array(numClasses);

  const scale1 = Math.sqrt(2.0 / INPUT_DIM);
  for (let i = 0; i < w1.length; i++) w1[i] = (rng() * 2 - 1) * scale1;
  const scale2 = Math.sqrt(2.0 / HIDDEN_DIM);
  for (let i = 0; i < w2.length; i++) w2[i] = (rng() * 2 - 1) * scale2;

  // Adam optimizer moments
  const m1 = new Float32Array(w1.length);
  const v1 = new Float32Array(w1.length);
  const mb1 = new Float32Array(b1.length);
  const vb1 = new Float32Array(b1.length);
  const m2 = new Float32Array(w2.length);
  const v2 = new Float32Array(w2.length);
  const mb2 = new Float32Array(b2.length);
  const vb2 = new Float32Array(b2.length);

  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;
  let stepT = 0;

  const hidden = new Float32Array(HIDDEN_DIM);
  const dropMask = new Uint8Array(HIDDEN_DIM);
  const dHidden = new Float32Array(HIDDEN_DIM);
  const logits = new Float32Array(numClasses);
  const probs = new Float32Array(numClasses);
  const dLogits = new Float32Array(numClasses);

  const indices = new Int32Array(N);
  for (let i = 0; i < N; i++) indices[i] = i;

  const epochs = N <= 350 ? 22 : N <= 900 ? 15 : 10;
  const baseLr = DEFAULT_BASE_LR;
  const weightDecay = DEFAULT_WEIGHT_DECAY;
  const dropScale = 1 / (1 - DROPOUT_RATE);

  for (let ep = 0; ep < epochs; ep++) {
    // Cosine LR decay
    const progress = ep / Math.max(1, epochs - 1);
    const lr = baseLr * (0.15 + 0.85 * 0.5 * (1 + Math.cos(Math.PI * progress)));

    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }

    for (let k = 0; k < N; k++) {
      stepT++;
      const idx = indices[k];
      const x = augX[idx];
      const label = augY[idx];
      const sw = augW[idx];

      // Forward Layer 1 with ReLU + Dropout
      for (let h = 0; h < HIDDEN_DIM; h++) {
        if (rng() < DROPOUT_RATE) {
          dropMask[h] = 0;
          hidden[h] = 0;
          continue;
        }
        dropMask[h] = 1;
        let sum = b1[h];
        const rowOff = h * INPUT_DIM;
        for (let d = 0; d < INPUT_DIM; d++) {
          const xd = x[d];
          if (xd !== 0) sum += w1[rowOff + d] * xd;
        }
        hidden[h] = sum > 0 ? sum * dropScale : 0;
      }

      // Forward Layer 2
      let maxLogit = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        let sum = b2[c];
        const rowOff = c * HIDDEN_DIM;
        for (let h = 0; h < HIDDEN_DIM; h++) {
          const hv = hidden[h];
          if (hv !== 0) sum += w2[rowOff + h] * hv;
        }
        logits[c] = sum;
        if (sum > maxLogit) maxLogit = sum;
      }

      let expSum = 0;
      for (let c = 0; c < numClasses; c++) {
        const e = Math.exp(logits[c] - maxLogit);
        probs[c] = e;
        expSum += e;
      }
      const invSum = 1 / Math.max(1e-9, expSum);
      for (let c = 0; c < numClasses; c++) {
        probs[c] *= invSum;
        dLogits[c] = (probs[c] - (c === label ? 1 : 0)) * sw;
      }

      const b1Corr = 1 / (1 - Math.pow(beta1, Math.min(2000, stepT)));
      const b2Corr = 1 / (1 - Math.pow(beta2, Math.min(2000, stepT)));

      // Backprop Layer 2 (Adam)
      dHidden.fill(0);
      for (let c = 0; c < numClasses; c++) {
        const dl = dLogits[c];
        const rowOff = c * HIDDEN_DIM;
        mb2[c] = beta1 * mb2[c] + (1 - beta1) * dl;
        vb2[c] = beta2 * vb2[c] + (1 - beta2) * dl * dl;
        b2[c] -= (lr * (mb2[c] * b1Corr)) / (Math.sqrt(vb2[c] * b2Corr) + eps);

        for (let h = 0; h < HIDDEN_DIM; h++) {
          const wi = rowOff + h;
          const wVal = w2[wi];
          dHidden[h] += wVal * dl;
          const g = dl * hidden[h] + weightDecay * wVal;
          m2[wi] = beta1 * m2[wi] + (1 - beta1) * g;
          v2[wi] = beta2 * v2[wi] + (1 - beta2) * g * g;
          w2[wi] = wVal - (lr * (m2[wi] * b1Corr)) / (Math.sqrt(v2[wi] * b2Corr) + eps);
        }
      }

      // Backprop Layer 1 (Adam)
      for (let h = 0; h < HIDDEN_DIM; h++) {
        if (!dropMask[h] || hidden[h] <= 0) continue;
        const dh = dHidden[h] * dropScale;
        const rowOff = h * INPUT_DIM;
        mb1[h] = beta1 * mb1[h] + (1 - beta1) * dh;
        vb1[h] = beta2 * vb1[h] + (1 - beta2) * dh * dh;
        b1[h] -= (lr * (mb1[h] * b1Corr)) / (Math.sqrt(vb1[h] * b2Corr) + eps);

        for (let d = 0; d < INPUT_DIM; d++) {
          const xd = x[d];
          if (xd === 0) continue;
          const wi = rowOff + d;
          const wVal = w1[wi];
          const g = dh * xd + weightDecay * wVal;
          m1[wi] = beta1 * m1[wi] + (1 - beta1) * g;
          v1[wi] = beta2 * v1[wi] + (1 - beta2) * g * g;
          w1[wi] = wVal - (lr * (m1[wi] * b1Corr)) / (Math.sqrt(v1[wi] * b2Corr) + eps);
        }
      }
    }
  }

  // Forward helper for evaluation
  const evalForward = (x: Float32Array): Float32Array => {
    for (let h = 0; h < HIDDEN_DIM; h++) {
      let sum = b1[h];
      const rowOff = h * INPUT_DIM;
      for (let d = 0; d < INPUT_DIM; d++) {
        const xd = x[d];
        if (xd !== 0) sum += w1[rowOff + d] * xd;
      }
      hidden[h] = sum > 0 ? sum : 0;
    }
    const out = new Float32Array(numClasses);
    for (let c = 0; c < numClasses; c++) {
      let sum = b2[c];
      const rowOff = c * HIDDEN_DIM;
      for (let h = 0; h < HIDDEN_DIM; h++) sum += w2[rowOff + h] * hidden[h];
      out[c] = sum;
    }
    return out;
  };

  // Evaluate Train set
  let trainCorrect = 0;
  let trainLossSum = 0;
  const classCounts = new Int32Array(numClasses);
  const classCorrect = new Int32Array(numClasses);
  for (let i = 0; i < trainBaseX.length; i++) {
    const label = trainBaseY[i];
    classCounts[label]++;
    const out = evalForward(trainBaseX[i]);
    let bestC = 0;
    let bestL = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      if (out[c] > bestL) {
        bestL = out[c];
        bestC = c;
      }
    }
    let expSum = 0;
    for (let c = 0; c < numClasses; c++) expSum += Math.exp(out[c] - bestL);
    const pTrue = Math.exp(out[label] - bestL) / Math.max(1e-9, expSum);
    trainLossSum += -Math.log(Math.max(1e-7, pTrue));
    if (bestC === label) {
      trainCorrect++;
      classCorrect[label]++;
    }
  }

  // Evaluate held-out Validation set + fit temperature scaling
  const valLogits: Float32Array[] = [];
  let valCorrect = 0;
  for (let i = 0; i < valX.length; i++) {
    const out = evalForward(valX[i]);
    valLogits.push(out);
    let bestC = 0;
    let bestL = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      if (out[c] > bestL) {
        bestL = out[c];
        bestC = c;
      }
    }
    if (bestC === valY[i]) valCorrect++;
  }

  const temperature = fitTemperatureScaling(valLogits, valY, numClasses);
  let valLossSum = 0;
  for (let i = 0; i < valLogits.length; i++) {
    const l = valLogits[i];
    const invT = 1 / temperature;
    let maxL = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      const s = l[c] * invT;
      if (s > maxL) maxL = s;
    }
    let expSum = 0;
    for (let c = 0; c < numClasses; c++) expSum += Math.exp(l[c] * invT - maxL);
    const pTrue = Math.exp(l[valY[i]] * invT - maxL) / Math.max(1e-9, expSum);
    valLossSum += -Math.log(Math.max(1e-7, pTrue));
  }

  // Train Specialist Pair Discriminators
  const pairSpecialists = trainPairSpecialists(trainBaseX, trainBaseLabels, trainBaseW);

  const classAccuracies: DeepModelClassAccuracy[] = classes.map((ch, idx) => ({
    char: ch,
    count: classCounts[idx],
    correct: classCorrect[idx],
    accuracy: classCounts[idx] > 0 ? classCorrect[idx] / classCounts[idx] : 0,
  }));

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const trainAccuracy = trainBaseX.length > 0 ? trainCorrect / trainBaseX.length : 0;
  const finalLoss = trainBaseX.length > 0 ? trainLossSum / trainBaseX.length : 0;
  const valAccuracy = valX.length > 0 ? valCorrect / valX.length : trainAccuracy;
  const valLoss = valX.length > 0 ? valLossSum / valX.length : finalLoss;

  cachedState = {
    signature: modelSignature,
    classes,
    classToIdx,
    w1,
    b1,
    w2,
    b2,
    temperature,
    pairSpecialists,
    sampleCount: filteredInputs.length,
    augmentedSampleCount: N,
    trainAccuracy,
    valAccuracy,
    valLoss,
    valSampleCount: valX.length,
    finalLoss,
    trainedAt: Date.now(),
    trainingMs: Math.round(end - start),
    epochs,
    usedRawSamples,
    classAccuracies,
  };

  return buildStatusFromState(cachedState);
}

export function predictWithDeepModel(
  aspectVec: Float32Array,
  hogVec: Float32Array,
  aspectRatio: number,
  holes: number,
  hasAscender: boolean,
  hasDescender: boolean,
  hasUpperDot = false,
  hasCrossbar = false
): Map<string, number> {
  const out = new Map<string, number>();
  const state = cachedState;
  if (!state) return out;

  const x = buildFeatureVector(
    aspectVec,
    hogVec,
    aspectRatio,
    holes,
    hasAscender,
    hasDescender,
    hasUpperDot,
    hasCrossbar
  );
  const { classes, w1, b1, w2, b2, temperature } = state;
  const numClasses = classes.length;
  const invT = 1 / Math.max(0.5, temperature || 1);

  const hidden = new Float32Array(HIDDEN_DIM);
  for (let h = 0; h < HIDDEN_DIM; h++) {
    let sum = b1[h];
    const rowOff = h * INPUT_DIM;
    for (let d = 0; d < INPUT_DIM; d++) {
      const xd = x[d];
      if (xd !== 0) sum += w1[rowOff + d] * xd;
    }
    hidden[h] = sum > 0 ? sum : 0;
  }

  const logits = new Float32Array(numClasses);
  let maxLogit = -Infinity;
  for (let c = 0; c < numClasses; c++) {
    let sum = b2[c];
    const rowOff = c * HIDDEN_DIM;
    for (let h = 0; h < HIDDEN_DIM; h++) sum += w2[rowOff + h] * hidden[h];
    const scaled = sum * invT;
    logits[c] = scaled;
    if (scaled > maxLogit) maxLogit = scaled;
  }

  let expSum = 0;
  for (let c = 0; c < numClasses; c++) {
    const e = Math.exp(logits[c] - maxLogit);
    logits[c] = e;
    expSum += e;
  }
  const invSum = 1 / Math.max(1e-9, expSum);
  for (let c = 0; c < numClasses; c++) {
    out.set(classes[c], logits[c] * invSum);
  }
  return out;
}

/**
 * Evaluates specialist binary classifier score adjustment between two confusable letters.
 * Returns { winner, margin } where margin is confidence gap in [0, 1].
 */
export function resolveConfusablePair(
  char1: string,
  char2: string,
  aspectVec: Float32Array,
  hogVec: Float32Array,
  aspectRatio: number,
  holes: number,
  hasAscender: boolean,
  hasDescender: boolean,
  hasUpperDot = false,
  hasCrossbar = false
): { winner: string; margin: number; accuracy: number } | null {
  const state = cachedState;
  if (!state || state.pairSpecialists.length === 0) return null;
  const spec = state.pairSpecialists.find(
    s => (s.a === char1 && s.b === char2) || (s.a === char2 && s.b === char1)
  );
  if (!spec) return null;

  const x = buildFeatureVector(
    aspectVec,
    hogVec,
    aspectRatio,
    holes,
    hasAscender,
    hasDescender,
    hasUpperDot,
    hasCrossbar
  );
  let z = spec.bias;
  for (let d = 0; d < INPUT_DIM; d++) z += spec.w[d] * x[d];
  const probB = 1 / (1 + Math.exp(-Math.max(-18, Math.min(18, z))));
  const winner = probB >= 0.5 ? spec.b : spec.a;
  const margin = Math.abs(probB - 0.5) * 2;
  return { winner, margin, accuracy: spec.accuracy };
}

export function getDeepModelStatus(): DeepModelStatus {
  if (!cachedState) {
    return emptyDeepStatus();
  }
  return buildStatusFromState(cachedState);
}
