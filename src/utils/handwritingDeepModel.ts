/**
 * In-browser Deep Learning classifier (2-layer MLP Neural Network: Input -> Dense(96, ReLU) -> Softmax)
 * trained EXCLUSIVELY on the user's collected handwriting prototypes (no built-in fonts).
 *
 * Feature vector (168 dims):
 *   - Downsampled 10x10 aspect-preserving ink density grid (100 dims)
 *   - 4x4x4 HOG edge orientation histogram (64 dims)
 *   - Log aspect ratio, enclosed hole flag, ascender flag, descender flag (4 dims)
 *
 * Trains quickly (~60-180ms) with mini-batch Adam/SGD + light augmentation jitter,
 * and caches weights keyed by model signature (charCount + prototypeCount + lastTrainedAt).
 */

export interface DeepModelPrototypeInput {
  char: string;
  aspectVec: Float32Array;
  hogVec: Float32Array;
  aspectRatio: number;
  holes: number;
  hasAscender: boolean;
  hasDescender: boolean;
  weight?: number;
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
  finalLoss: number;
  lastTrainedAt: number;
  trainingMs: number;
  inputDim: number;
  hiddenDim: number;
  parameterCount: number;
  epochs: number;
  baseLr: number;
  weightDecay: number;
  memoryBytes: number;
  signature: string;
  classAccuracies: DeepModelClassAccuracy[];
}

const GRID = 20;
const DOWN = 10;
const GRID_FEAT_LEN = DOWN * DOWN; // 100
const HOG_LEN = 64;
const EXTRA_LEN = 4;
const INPUT_DIM = GRID_FEAT_LEN + HOG_LEN + EXTRA_LEN; // 168
const HIDDEN_DIM = 96;
const DEFAULT_BASE_LR = 0.045;
const DEFAULT_WEIGHT_DECAY = 0.0004;

interface TrainedMlpState {
  signature: string;
  classes: string[];
  classToIdx: Map<string, number>;
  w1: Float32Array; // HIDDEN_DIM x INPUT_DIM
  b1: Float32Array; // HIDDEN_DIM
  w2: Float32Array; // C x HIDDEN_DIM
  b2: Float32Array; // C
  sampleCount: number;
  augmentedSampleCount: number;
  trainAccuracy: number;
  finalLoss: number;
  trainedAt: number;
  trainingMs: number;
  epochs: number;
  classAccuracies: DeepModelClassAccuracy[];
}

let cachedState: TrainedMlpState | null = null;

function buildFeatureVector(
  aspectVec: Float32Array,
  hogVec: Float32Array,
  aspectRatio: number,
  holes: number,
  hasAscender: boolean,
  hasDescender: boolean
): Float32Array {
  const out = new Float32Array(INPUT_DIM);

  // Average-pool 20x20 aspectVec -> 10x10
  for (let dy = 0; dy < DOWN; dy++) {
    for (let dx = 0; dx < DOWN; dx++) {
      const y0 = dy * 2;
      const x0 = dx * 2;
      const v =
        (aspectVec[y0 * GRID + x0] +
          aspectVec[y0 * GRID + (x0 + 1)] +
          aspectVec[(y0 + 1) * GRID + x0] +
          aspectVec[(y0 + 1) * GRID + (x0 + 1)]) *
        0.25;
      out[dy * DOWN + dx] = v;
    }
  }

  // Copy & gently normalize HOG (64 dims)
  let hMax = 0.001;
  const hLen = Math.min(HOG_LEN, hogVec.length);
  for (let i = 0; i < hLen; i++) {
    if (hogVec[i] > hMax) hMax = hogVec[i];
  }
  for (let i = 0; i < hLen; i++) {
    out[GRID_FEAT_LEN + i] = hogVec[i] / hMax;
  }

  // Ruling & geometry features (4 dims)
  const arClamped = Math.max(-2.0, Math.min(2.0, Math.log(Math.max(0.12, aspectRatio))));
  out[GRID_FEAT_LEN + HOG_LEN] = arClamped * 0.5;
  out[GRID_FEAT_LEN + HOG_LEN + 1] = holes >= 1 ? 1.0 : 0.0;
  out[GRID_FEAT_LEN + HOG_LEN + 2] = hasAscender ? 1.0 : -0.4;
  out[GRID_FEAT_LEN + HOG_LEN + 3] = hasDescender ? 1.0 : -0.4;

  return out;
}

/** Light deterministic shift augmentation on the 10x10 grid so small offsets generalize better */
function shiftGrid10(base: Float32Array, dx: number, dy: number): Float32Array {
  const out = new Float32Array(base);
  for (let y = 0; y < DOWN; y++) {
    for (let x = 0; x < DOWN; x++) {
      const sx = x - dx;
      const sy = y - dy;
      if (sx >= 0 && sx < DOWN && sy >= 0 && sy < DOWN) {
        out[y * DOWN + x] = base[sy * DOWN + sx];
      } else {
        out[y * DOWN + x] = 0;
      }
    }
  }
  return out;
}

// Fast deterministic PRNG (Mulberry32) so training is reproducible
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
    finalLoss: 0,
    lastTrainedAt: 0,
    trainingMs: 0,
    inputDim: INPUT_DIM,
    hiddenDim: HIDDEN_DIM,
    parameterCount: 0,
    epochs: 0,
    baseLr: DEFAULT_BASE_LR,
    weightDecay: DEFAULT_WEIGHT_DECAY,
    memoryBytes: 0,
    signature: '',
    classAccuracies: [],
  };
}

function buildStatusFromState(state: TrainedMlpState): DeepModelStatus {
  const parameterCount =
    state.w1.length + state.b1.length + state.w2.length + state.b2.length;
  const memoryBytes = parameterCount * 4;
  return {
    trained: true,
    classCount: state.classes.length,
    sampleCount: state.sampleCount,
    augmentedSampleCount: state.augmentedSampleCount,
    trainAccuracy: state.trainAccuracy,
    finalLoss: state.finalLoss,
    lastTrainedAt: state.trainedAt,
    trainingMs: state.trainingMs,
    inputDim: INPUT_DIM,
    hiddenDim: HIDDEN_DIM,
    parameterCount,
    epochs: state.epochs,
    baseLr: DEFAULT_BASE_LR,
    weightDecay: DEFAULT_WEIGHT_DECAY,
    memoryBytes,
    signature: state.signature,
    classAccuracies: state.classAccuracies,
  };
}

export function ensureDeepModelTrained(
  prototypes: DeepModelPrototypeInput[],
  modelSignature: string
): DeepModelStatus {
  if (cachedState && cachedState.signature === modelSignature) {
    return buildStatusFromState(cachedState);
  }

  if (prototypes.length === 0) {
    cachedState = null;
    return emptyDeepStatus();
  }

  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const classSet = new Set<string>();
  for (const p of prototypes) {
    if (p.char && p.char !== '-' && p.char !== "'") classSet.add(p.char);
  }
  const classes = Array.from(classSet).sort();
  if (classes.length < 2) {
    cachedState = null;
    return emptyDeepStatus(classes.length, prototypes.length);
  }

  const classToIdx = new Map<string, number>();
  classes.forEach((c, i) => classToIdx.set(c, i));
  const numClasses = classes.length;

  // Build base training set + subtle spatial augmentation
  const trainX: Float32Array[] = [];
  const trainY: number[] = [];
  const trainW: number[] = [];
  const baseCount = prototypes.length;

  // Cap augmentation so training stays super fast even with large user datasets
  const augmentShifts: Array<[number, number]> =
    baseCount <= 180
      ? [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]
      : baseCount <= 400
      ? [
          [1, 0],
          [-1, 0],
        ]
      : [];

  for (const p of prototypes) {
    const label = classToIdx.get(p.char);
    if (label === undefined) continue;
    const x = buildFeatureVector(
      p.aspectVec,
      p.hogVec,
      p.aspectRatio,
      p.holes,
      p.hasAscender,
      p.hasDescender
    );
    const weight = Math.min(2.2, Math.max(0.8, 0.85 + Math.log1p(p.weight ?? 1) * 0.45));
    trainX.push(x);
    trainY.push(label);
    trainW.push(weight);

    for (const [dx, dy] of augmentShifts) {
      trainX.push(shiftGrid10(x, dx, dy));
      trainY.push(label);
      trainW.push(weight * 0.45);
    }
  }

  const N = trainX.length;
  const rng = mulberry32(20261222 ^ numClasses ^ N);

  // He / Xavier initialization
  const w1 = new Float32Array(HIDDEN_DIM * INPUT_DIM);
  const b1 = new Float32Array(HIDDEN_DIM);
  const w2 = new Float32Array(numClasses * HIDDEN_DIM);
  const b2 = new Float32Array(numClasses);

  const scale1 = Math.sqrt(2.0 / INPUT_DIM);
  for (let i = 0; i < w1.length; i++) w1[i] = (rng() * 2 - 1) * scale1;
  const scale2 = Math.sqrt(2.0 / HIDDEN_DIM);
  for (let i = 0; i < w2.length; i++) w2[i] = (rng() * 2 - 1) * scale2;

  const hidden = new Float32Array(HIDDEN_DIM);
  const dHidden = new Float32Array(HIDDEN_DIM);
  const logits = new Float32Array(numClasses);
  const probs = new Float32Array(numClasses);
  const dLogits = new Float32Array(numClasses);

  const indices = new Int32Array(N);
  for (let i = 0; i < N; i++) indices[i] = i;

  // Dynamic epochs bounded for snappy browser experience
  const epochs = N <= 300 ? 28 : N <= 800 ? 18 : 11;
  const baseLr = DEFAULT_BASE_LR;
  const weightDecay = DEFAULT_WEIGHT_DECAY;

  for (let ep = 0; ep < epochs; ep++) {
    const lr = baseLr * (1 - (ep / epochs) * 0.7);
    // Fisher-Yates shuffle
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }

    for (let k = 0; k < N; k++) {
      const idx = indices[k];
      const x = trainX[idx];
      const label = trainY[idx];
      const sampleW = trainW[idx];
      const stepLr = lr * sampleW;

      // Forward: hidden = ReLU(W1 x + b1)
      for (let h = 0; h < HIDDEN_DIM; h++) {
        let sum = b1[h];
        const rowOff = h * INPUT_DIM;
        for (let d = 0; d < INPUT_DIM; d++) {
          sum += w1[rowOff + d] * x[d];
        }
        hidden[h] = sum > 0 ? sum : 0;
      }

      // Forward: logits = W2 h + b2
      let maxLogit = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        let sum = b2[c];
        const rowOff = c * HIDDEN_DIM;
        for (let h = 0; h < HIDDEN_DIM; h++) {
          sum += w2[rowOff + h] * hidden[h];
        }
        logits[c] = sum;
        if (sum > maxLogit) maxLogit = sum;
      }

      // Softmax
      let expSum = 0;
      for (let c = 0; c < numClasses; c++) {
        const e = Math.exp(logits[c] - maxLogit);
        probs[c] = e;
        expSum += e;
      }
      const invSum = 1 / Math.max(1e-9, expSum);
      for (let c = 0; c < numClasses; c++) {
        probs[c] *= invSum;
        dLogits[c] = probs[c] - (c === label ? 1 : 0);
      }

      // Backprop layer 2 & accumulate dHidden
      dHidden.fill(0);
      for (let c = 0; c < numClasses; c++) {
        const dl = dLogits[c];
        const rowOff = c * HIDDEN_DIM;
        b2[c] -= stepLr * dl;
        for (let h = 0; h < HIDDEN_DIM; h++) {
          const wVal = w2[rowOff + h];
          dHidden[h] += wVal * dl;
          w2[rowOff + h] = wVal - stepLr * (dl * hidden[h] + weightDecay * wVal);
        }
      }

      // Backprop layer 1
      for (let h = 0; h < HIDDEN_DIM; h++) {
        if (hidden[h] <= 0) continue;
        const dh = dHidden[h];
        const rowOff = h * INPUT_DIM;
        b1[h] -= stepLr * dh;
        for (let d = 0; d < INPUT_DIM; d++) {
          const wVal = w1[rowOff + d];
          const xd = x[d];
          if (xd !== 0) {
            w1[rowOff + d] = wVal - stepLr * (dh * xd + weightDecay * wVal);
          } else {
            w1[rowOff + d] = wVal * (1 - stepLr * weightDecay);
          }
        }
      }
    }
  }

  // Evaluate accuracy, cross-entropy loss, and per-character stats on unaugmented original prototypes
  let correct = 0;
  let evalTotal = 0;
  let lossSum = 0;
  const classCounts = new Int32Array(numClasses);
  const classCorrect = new Int32Array(numClasses);

  for (const p of prototypes) {
    const label = classToIdx.get(p.char);
    if (label === undefined) continue;
    evalTotal++;
    classCounts[label]++;
    const x = buildFeatureVector(
      p.aspectVec,
      p.hogVec,
      p.aspectRatio,
      p.holes,
      p.hasAscender,
      p.hasDescender
    );
    for (let h = 0; h < HIDDEN_DIM; h++) {
      let sum = b1[h];
      const rowOff = h * INPUT_DIM;
      for (let d = 0; d < INPUT_DIM; d++) sum += w1[rowOff + d] * x[d];
      hidden[h] = sum > 0 ? sum : 0;
    }
    let bestC = 0;
    let bestL = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      let sum = b2[c];
      const rowOff = c * HIDDEN_DIM;
      for (let h = 0; h < HIDDEN_DIM; h++) sum += w2[rowOff + h] * hidden[h];
      logits[c] = sum;
      if (sum > bestL) {
        bestL = sum;
        bestC = c;
      }
    }
    let expSum = 0;
    for (let c = 0; c < numClasses; c++) {
      expSum += Math.exp(logits[c] - bestL);
    }
    const probTrue = Math.exp(logits[label] - bestL) / Math.max(1e-9, expSum);
    lossSum += -Math.log(Math.max(1e-7, probTrue));

    if (bestC === label) {
      correct++;
      classCorrect[label]++;
    }
  }

  const classAccuracies: DeepModelClassAccuracy[] = classes.map((ch, idx) => ({
    char: ch,
    count: classCounts[idx],
    correct: classCorrect[idx],
    accuracy: classCounts[idx] > 0 ? classCorrect[idx] / classCounts[idx] : 0,
  }));

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const trainAccuracy = evalTotal > 0 ? correct / evalTotal : 0;
  const finalLoss = evalTotal > 0 ? lossSum / evalTotal : 0;
  const trainingMs = Math.round(end - start);

  cachedState = {
    signature: modelSignature,
    classes,
    classToIdx,
    w1,
    b1,
    w2,
    b2,
    sampleCount: evalTotal,
    augmentedSampleCount: N,
    trainAccuracy,
    finalLoss,
    trainedAt: Date.now(),
    trainingMs,
    epochs,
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
  hasDescender: boolean
): Map<string, number> {
  const out = new Map<string, number>();
  const state = cachedState;
  if (!state) return out;

  const x = buildFeatureVector(aspectVec, hogVec, aspectRatio, holes, hasAscender, hasDescender);
  const { classes, w1, b1, w2, b2 } = state;
  const numClasses = classes.length;

  const hidden = new Float32Array(HIDDEN_DIM);
  for (let h = 0; h < HIDDEN_DIM; h++) {
    let sum = b1[h];
    const rowOff = h * INPUT_DIM;
    for (let d = 0; d < INPUT_DIM; d++) sum += w1[rowOff + d] * x[d];
    hidden[h] = sum > 0 ? sum : 0;
  }

  const logits = new Float32Array(numClasses);
  let maxLogit = -Infinity;
  for (let c = 0; c < numClasses; c++) {
    let sum = b2[c];
    const rowOff = c * HIDDEN_DIM;
    for (let h = 0; h < HIDDEN_DIM; h++) sum += w2[rowOff + h] * hidden[h];
    logits[c] = sum;
    if (sum > maxLogit) maxLogit = sum;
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

export function getDeepModelStatus(): DeepModelStatus {
  if (!cachedState) {
    return emptyDeepStatus();
  }
  return buildStatusFromState(cachedState);
}
