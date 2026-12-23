import { HandwritingStroke } from './handwritingStorage';
import {
  ASCENDER_CHARS,
  CANONICAL_STROKE_MODELS,
  CompiledHandwritingModel,
  CompiledShapePrototype,
  DESCENDER_CHARS,
  HW_TRAINER_DB_NAME,
  HW_TRAINER_DB_VERSION,
  HW_TRAINER_MODEL_KEY,
  HW_TRAINER_MODEL_STORE,
  HW_TRAINER_SAMPLES_STORE,
  NARROW_CHARS,
  OrderedNormStroke,
  WIDE_CHARS,
  classifyExtractedFeatures,
  extractFeaturesFromCanvas,
  extractFeaturesFromGrayscale28,
  extractFeaturesFromStrokes,
  getCustomHandwritingModel,
  getHandwritingCnnStatus,
  setCustomHandwritingModel,
  setRawTrainingSamplesForCnnModel,
  setRawTrainingSamplesForDeepModel,
  vectorNorm,
} from './handwritingRecognizer';
import { DeepModelPrototypeInput, getDeepModelStatus } from './handwritingDeepModel';
import { getBenchmarkHistory, saveBenchmarkHistoryEntry } from './handwritingAdaptation';
import type { CnnTrainingSample } from './handwritingCnnModel';

export const ALPHABET_LOWER = 'abcdefghijklmnopqrstuvwxyz'.split('');
export const ALPHABET_UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const ALPHABET_ALL = [...ALPHABET_LOWER, ...ALPHABET_UPPER];

export type SampleSource = 'manual' | 'synthetic' | 'csv_import' | 'json_import';

export interface TrainingSample {
  id: string;
  label: string;
  source: SampleSource;
  createdAt: number;
  aspectVec: number[];
  stretchVec: number[];
  hogVec: number[];
  aspectRatio: number;
  holes: number;
  orderedStrokes?: OrderedNormStroke[];
  strokeCount?: number;
  hasUpperDot?: boolean;
  hasCrossbar?: boolean;
}

export interface TrainingProgress {
  phase: string;
  current: number;
  total: number;
  percent: number;
}

export interface LetterAccuracyStat {
  char: string;
  tested: number;
  correct: number;
  accuracy: number; // 0..1
  baselineAccuracy: number; // 0..1
}

export interface AccuracyReport {
  measuredAt: number;
  totalTested: number;
  totalCorrect: number;
  overallAccuracy: number; // 0..1
  baselineAccuracy: number; // 0..1
  usedRealSamples: number;
  usedValidationSamples: number;
  byChar: Record<string, LetterAccuracyStat>;
  weakChars: string[];
  topConfusions: Array<{ expected: string; predicted: string; count: number }>;
  deepValAccuracy: number;
  deepValLoss: number;
  deepValSampleCount: number;
  pairSpecialistCount: number;
  caseOnlyErrorRate?: number;
  cnnValAccuracy?: number;
  cnnDynamicSpecialists?: number;
  previousOverallAccuracy?: number;
}

export interface TrainerDatasetSummary {
  totalSamples: number;
  manualSamples: number;
  syntheticSamples: number;
  importedSamples: number;
  countsByChar: Record<string, number>;
  modelEnabled: boolean;
  prototypeCount: number;
  strokeExemplarCount: number;
  lastTrainedAt: number;
}

export interface ExportedTrainerBundle {
  format: 'leapest-handwriting-dataset-v1';
  exportedAt: number;
  samples: TrainingSample[];
  model: CompiledHandwritingModel | null;
}

const MAX_PROTOTYPES_PER_CHAR = 10;
const MAX_STROKE_EXEMPLARS_PER_CHAR = 6;
const MAX_STORED_SAMPLES_PER_SOURCE_CHAR = 260;

export const BUNDLED_HANDWRITING_DATASET_URL = '';
const BUNDLED_SEED_STATUS_KEY = 'leapest_hw_bundled_seed_v1';

function setBundledSeedStatus(status: 'seeded' | 'cleared'): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BUNDLED_SEED_STATUS_KEY, status);
    }
  } catch {
    // Ignore storage errors
  }
}

export function isBundledSeedCleared(): boolean {
  try {
    return (
      typeof localStorage !== 'undefined' &&
      localStorage.getItem(BUNDLED_SEED_STATUS_KEY) === 'cleared'
    );
  } catch {
    return false;
  }
}

function roundVec(vec: ArrayLike<number>, digits = 3): number[] {
  const factor = Math.pow(10, digits);
  const out = new Array<number>(vec.length);
  for (let i = 0; i < vec.length; i++) {
    out[i] = Math.round(vec[i] * factor) / factor;
  }
  return out;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function yieldToUI(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

function openTrainerDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('このブラウザはIndexedDBに対応していません'));
      return;
    }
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
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDBを開けませんでした'));
  });
}

export async function loadAllTrainingSamples(): Promise<TrainingSample[]> {
  const db = await openTrainerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HW_TRAINER_SAMPLES_STORE, 'readonly');
    const store = tx.objectStore(HW_TRAINER_SAMPLES_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      db.close();
      resolve((req.result as TrainingSample[]) || []);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('学習データの読み込みに失敗しました'));
    };
  });
}

export async function saveTrainingSamplesBatch(samples: TrainingSample[]): Promise<void> {
  if (samples.length === 0) return;
  const db = await openTrainerDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(HW_TRAINER_SAMPLES_STORE, 'readwrite');
    const store = tx.objectStore(HW_TRAINER_SAMPLES_STORE);
    for (const s of samples) {
      store.put(s);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('学習データの保存に失敗しました'));
    };
  });
}

export async function deleteTrainingSample(id: string): Promise<void> {
  const db = await openTrainerDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(HW_TRAINER_SAMPLES_STORE, 'readwrite');
    tx.objectStore(HW_TRAINER_SAMPLES_STORE).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('サンプルの削除に失敗しました'));
    };
  });
}

export async function deleteTrainingSamplesBatch(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openTrainerDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(HW_TRAINER_SAMPLES_STORE, 'readwrite');
    const store = tx.objectStore(HW_TRAINER_SAMPLES_STORE);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('サンプルの一括削除に失敗しました'));
    };
  });
}

export async function purgeSyntheticSamples(): Promise<{ deletedCount: number; deletedIds: string[] }> {
  const all = await loadAllTrainingSamples();
  const syntheticIds = all.filter(s => s.source === 'synthetic').map(s => s.id);
  if (syntheticIds.length === 0) {
    return { deletedCount: 0, deletedIds: [] };
  }
  await deleteTrainingSamplesBatch(syntheticIds);
  return { deletedCount: syntheticIds.length, deletedIds: syntheticIds };
}

export async function loadCompiledModel(): Promise<CompiledHandwritingModel | null> {
  const db = await openTrainerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HW_TRAINER_MODEL_STORE, 'readonly');
    const req = tx.objectStore(HW_TRAINER_MODEL_STORE).get(HW_TRAINER_MODEL_KEY);
    req.onsuccess = () => {
      db.close();
      const model = (req.result as CompiledHandwritingModel | undefined) ?? null;
      if (model) setCustomHandwritingModel(model);
      resolve(model);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('モデルの読み込みに失敗しました'));
    };
  });
}

export async function saveCompiledModel(model: CompiledHandwritingModel | null): Promise<void> {
  const db = await openTrainerDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(HW_TRAINER_MODEL_STORE, 'readwrite');
    const store = tx.objectStore(HW_TRAINER_MODEL_STORE);
    if (model) store.put(model, HW_TRAINER_MODEL_KEY);
    else store.delete(HW_TRAINER_MODEL_KEY);
    tx.oncomplete = () => {
      db.close();
      setCustomHandwritingModel(model);
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('モデルの保存に失敗しました'));
    };
  });
}

export async function clearAllTrainingData(): Promise<void> {
  const db = await openTrainerDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([HW_TRAINER_SAMPLES_STORE, HW_TRAINER_MODEL_STORE], 'readwrite');
    tx.objectStore(HW_TRAINER_SAMPLES_STORE).clear();
    tx.objectStore(HW_TRAINER_MODEL_STORE).clear();
    tx.oncomplete = () => {
      db.close();
      setCustomHandwritingModel(null);
      setBundledSeedStatus('cleared');
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('初期化に失敗しました'));
    };
  });
}

export async function toggleCustomModelEnabled(enabled: boolean): Promise<CompiledHandwritingModel | null> {
  const current = getCustomHandwritingModel() ?? (await loadCompiledModel());
  if (!current) return null;
  const updated: CompiledHandwritingModel = { ...current, enabled };
  await saveCompiledModel(updated);
  return updated;
}

export function summarizeTrainerData(
  samples: TrainingSample[],
  model: CompiledHandwritingModel | null
): TrainerDatasetSummary {
  let manualSamples = 0;
  let syntheticSamples = 0;
  let importedSamples = 0;
  const countsByChar: Record<string, number> = {};

  for (const s of samples) {
    countsByChar[s.label] = (countsByChar[s.label] || 0) + 1;
    if (s.source === 'manual') manualSamples++;
    else if (s.source === 'synthetic') syntheticSamples++;
    else importedSamples++;
  }

  let prototypeCount = 0;
  let strokeExemplarCount = 0;
  if (model) {
    for (const arr of Object.values(model.prototypesByChar || {})) prototypeCount += arr.length;
    for (const arr of Object.values(model.strokeModelsByChar || {})) strokeExemplarCount += arr.length;
  }

  return {
    totalSamples: samples.length,
    manualSamples,
    syntheticSamples,
    importedSamples,
    countsByChar,
    modelEnabled: Boolean(model?.enabled),
    prototypeCount,
    strokeExemplarCount,
    lastTrainedAt: model?.lastTrainedAt ?? 0,
  };
}

/** Cosine similarity on plain numeric vectors (used during k-centers clustering) */
function vecCosSim(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 1e-8 ? dot / denom : 0;
}

function sampleCombinedSim(a: TrainingSample, b: TrainingSample): number {
  const sAspect = vecCosSim(a.aspectVec, b.aspectVec);
  const sHog = vecCosSim(a.hogVec, b.hogVec);
  const sStretch = vecCosSim(a.stretchVec, b.stretchVec);
  return sAspect * 0.42 + sHog * 0.36 + sStretch * 0.22;
}

function averageVectors(vectors: number[][]): number[] {
  if (vectors.length === 0) return [];
  const len = vectors[0].length;
  const out = new Array<number>(len).fill(0);
  for (const v of vectors) {
    for (let i = 0; i < len; i++) out[i] += v[i];
  }
  const inv = 1 / vectors.length;
  for (let i = 0; i < len; i++) out[i] = Math.round(out[i] * inv * 1000) / 1000;
  return out;
}

/**
 * Greedy farthest-point / k-centers clustering to compress hundreds/thousands of samples
 * per letter into up to MAX_PROTOTYPES_PER_CHAR crisp, diverse prototypes.
 * Real manual samples are prioritized as seeds so personal handwriting quirks are preserved!
 */
function clusterPrototypesForChar(char: string, samples: TrainingSample[]): CompiledShapePrototype[] {
  if (samples.length === 0) return [];

  // Prioritize manual samples first, then imported real samples, then synthetic
  const ordered = [...samples].sort((a, b) => {
    const rank = (s: SampleSource) => (s === 'manual' ? 0 : s === 'csv_import' || s === 'json_import' ? 1 : 2);
    return rank(a.source) - rank(b.source);
  });

  // Cap per-char clustering pool for instant browser responsiveness while remaining representative
  const pool = ordered.length > 420 ? ordered.slice(0, 420) : ordered;
  const k = Math.min(MAX_PROTOTYPES_PER_CHAR, pool.length);

  // Pick initial centroid: manual sample if available, else sample closest to mean
  const centers: TrainingSample[] = [pool[0]];
  while (centers.length < k) {
    let bestIdx = -1;
    let lowestMaxSim = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[i];
      if (centers.includes(candidate)) continue;
      let maxSim = -1;
      for (const c of centers) {
        const sim = sampleCombinedSim(candidate, c);
        if (sim > maxSim) maxSim = sim;
      }
      // Small preference for keeping distinct manual styles
      const effSim = candidate.source === 'manual' ? maxSim - 0.06 : maxSim;
      if (effSim < lowestMaxSim) {
        lowestMaxSim = effSim;
        bestIdx = i;
      }
    }
    if (bestIdx < 0 || lowestMaxSim > 0.965) break;
    centers.push(pool[bestIdx]);
  }

  // One k-means assignment + centroid refinement pass
  const buckets: TrainingSample[][] = centers.map(() => []);
  for (const s of pool) {
    let bestC = 0;
    let bestSim = -1;
    for (let c = 0; c < centers.length; c++) {
      const sim = sampleCombinedSim(s, centers[c]);
      if (sim > bestSim) {
        bestSim = sim;
        bestC = c;
      }
    }
    buckets[bestC].push(s);
  }

  const hasAscender = ASCENDER_CHARS.has(char);
  const hasDescender = DESCENDER_CHARS.has(char);
  const isLower = char >= 'a' && char <= 'z';

  const protos: CompiledShapePrototype[] = [];
  for (const bucket of buckets) {
    if (bucket.length === 0) continue;
    const manualCount = bucket.filter(b => b.source === 'manual').length;
    const avgAspectRatio =
      bucket.reduce((acc, b) => acc + b.aspectRatio, 0) / bucket.length;
    const avgHoles = Math.round(bucket.reduce((acc, b) => acc + b.holes, 0) / bucket.length);
    const weight = Math.min(1.6, 0.7 + (manualCount > 0 ? 0.55 : 0) + Math.min(0.35, bucket.length / 40));

    protos.push({
      aspectVec: averageVectors(bucket.map(b => b.aspectVec)),
      stretchVec: averageVectors(bucket.map(b => b.stretchVec)),
      hogVec: averageVectors(bucket.map(b => b.hogVec)),
      aspectRatio: Math.round(avgAspectRatio * 1000) / 1000,
      holes: avgHoles,
      hasAscender,
      hasDescender,
      isLower,
      weight: Math.round(weight * 100) / 100,
    });
  }
  return protos;
}

function selectStrokeExemplars(samples: TrainingSample[]): OrderedNormStroke[][] {
  const withStrokes = samples.filter(s => s.orderedStrokes && s.orderedStrokes.length > 0);
  if (withStrokes.length === 0) return [];

  // Prioritize newest manual samples and keep diverse stroke counts
  const sorted = [...withStrokes].sort((a, b) => b.createdAt - a.createdAt);
  const selected: OrderedNormStroke[][] = [];
  const seenSignatures = new Set<string>();

  for (const s of sorted) {
    if (selected.length >= MAX_STROKE_EXEMPLARS_PER_CHAR) break;
    const strokes = s.orderedStrokes!;
    const sigKey = strokes
      .map(st => {
        const p0 = st.pts[0] || [0, 0];
        const pN = st.pts[st.pts.length - 1] || [0, 0];
        return `${st.isDot ? 'D' : 'S'}:${Math.round(p0[0] * 4)}${Math.round(p0[1] * 4)}-${Math.round(pN[0] * 4)}${Math.round(pN[1] * 4)}`;
      })
      .join('|');
    if (seenSignatures.has(sigKey) && selected.length >= 2) continue;
    seenSignatures.add(sigKey);
    selected.push(strokes);
  }
  return selected;
}

/**
 * Compiles all stored training samples in IndexedDB into a compact, fast multi-prototype model
 * and hot-reloads it immediately into the zero-AI recognizer.
 */
export async function compileAndActivateModel(
  providedSamples?: TrainingSample[],
  onProgress?: (p: TrainingProgress) => void,
  enableAfter = true
): Promise<CompiledHandwritingModel> {
  const rawSamples = providedSamples ?? (await loadAllTrainingSamples());
  // Strictly compile ONLY user-created / imported real data (exclude synthetic font samples)
  const samples = rawSamples.filter(s => s.source !== 'synthetic');
  const byChar = new Map<string, TrainingSample[]>();

  for (const s of samples) {
    if (!s.label || s.label.length !== 1) continue;
    const arr = byChar.get(s.label);
    if (arr) arr.push(s);
    else byChar.set(s.label, [s]);
  }

  const chars = Array.from(byChar.keys()).sort();
  const prototypesByChar: Record<string, CompiledShapePrototype[]> = {};
  const strokeModelsByChar: Record<string, OrderedNormStroke[][]> = {};
  const strokeCountStatsByChar: Record<string, Record<number, number>> = {};
  const sampleCountsByChar: Record<string, number> = {};

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const list = byChar.get(ch)!;
    sampleCountsByChar[ch] = list.length;
    prototypesByChar[ch] = clusterPrototypesForChar(ch, list);

    const exemplars = selectStrokeExemplars(list);
    if (exemplars.length > 0) strokeModelsByChar[ch] = exemplars;

    // Collect stroke count histogram ONLY from samples that actually have strokes (manual/json)
    const strokeStats: Record<number, number> = {};
    for (const s of list) {
      if (s.orderedStrokes && s.orderedStrokes.length > 0) {
        const cnt = s.orderedStrokes.length;
        strokeStats[cnt] = (strokeStats[cnt] || 0) + 1;
      }
    }
    if (Object.keys(strokeStats).length > 0) {
      strokeCountStatsByChar[ch] = strokeStats;
    }

    onProgress?.({
      phase: `プロトタイプ統合中 (${ch})`,
      current: i + 1,
      total: Math.max(1, chars.length),
      percent: Math.round(((i + 1) / Math.max(1, chars.length)) * 100),
    });

    if (i % 4 === 0) await yieldToUI();
  }

  const model: CompiledHandwritingModel = {
    version: 1,
    enabled: enableAfter,
    lastTrainedAt: Date.now(),
    totalSamplesTrained: samples.length,
    sampleCountsByChar,
    prototypesByChar,
    strokeModelsByChar,
    strokeCountStatsByChar,
  };

  syncDeepModelWithRawSamples(samples);
  await saveCompiledModel(model);
  return model;
}

/**
 * Feeds raw user/imported samples directly into Engine ②a (deep MLP + pair specialists)
 * so it trains on true sample variance rather than only k-centers prototypes.
 */
export function syncDeepModelWithRawSamples(samples: TrainingSample[]): number {
  const realSamples = samples.filter(
    s => s.source !== 'synthetic' && s.label && s.label.length === 1 && s.aspectVec.length > 0
  );
  const inputs: DeepModelPrototypeInput[] = realSamples.map(s => ({
    id: s.id,
    char: s.label,
    aspectVec: Float32Array.from(s.aspectVec),
    hogVec: Float32Array.from(s.hogVec),
    aspectRatio: s.aspectRatio,
    holes: s.holes,
    hasAscender: ASCENDER_CHARS.has(s.label),
    hasDescender: DESCENDER_CHARS.has(s.label),
    hasUpperDot: Boolean(s.hasUpperDot),
    hasCrossbar: Boolean(s.hasCrossbar),
    weight: s.source === 'manual' ? 1.25 : 1.0,
  }));
  setRawTrainingSamplesForDeepModel(inputs);

  // Also train Engine ②b (4-channel 28x28 2D-CNN with temporal stroke-order heatmap)
  const cnnSamples: CnnTrainingSample[] = realSamples
    .filter(s => s.orderedStrokes && s.orderedStrokes.length > 0)
    .map(s => ({
      id: s.id,
      char: s.label,
      strokes: s.orderedStrokes!.map((os, idx) => ({
        id: `${s.id}_s${idx}`,
        tool: 'ballpoint' as const,
        colorId: 'black',
        width: 3,
        points: os.pts.map(([x, y], pi) => ({
          x: x * 100,
          y: y * 100,
          t: idx * 200 + pi * 12,
        })),
      })),
      aspectRatio: s.aspectRatio,
      holes: s.holes,
      hasAscender: ASCENDER_CHARS.has(s.label),
      hasDescender: DESCENDER_CHARS.has(s.label),
      hasUpperDot: Boolean(s.hasUpperDot),
      hasCrossbar: Boolean(s.hasCrossbar),
      weight: s.source === 'manual' ? 1.35 : 1.0,
    }));
  if (cnnSamples.length >= 4) {
    setRawTrainingSamplesForCnnModel(cnnSamples);
  }
  return inputs.length;
}

/**
 * Adds a real manual 4-line drawing sample for a target letter, preserving exact
 * chronological stroke order, stroke direction, and stroke count.
 */
export async function addManualHandwritingSample(
  label: string,
  strokes: HandwritingStroke[]
): Promise<TrainingSample | null> {
  const feats = extractFeaturesFromStrokes(strokes);
  if (!feats) return null;

  const sample: TrainingSample = {
    id: makeId(`m_${label}`),
    label,
    source: 'manual',
    createdAt: Date.now(),
    aspectVec: roundVec(feats.aspectVec),
    stretchVec: roundVec(feats.stretchVec),
    hogVec: roundVec(feats.hogVec),
    aspectRatio: Math.round(feats.aspectRatio * 1000) / 1000,
    holes: feats.holes,
    orderedStrokes: feats.orderedStrokes,
    strokeCount: feats.strokeCount,
    hasUpperDot: feats.hasUpperDot,
    hasCrossbar: feats.hasCrossbar,
  };

  await saveTrainingSamplesBatch([sample]);
  return sample;
}

/** Deterministic PRNG for reproducible synthetic datasets & benchmarks */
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

const SYNTHETIC_FONTS = [
  { family: '"Helvetica Neue", Arial, sans-serif', weight: '400' },
  { family: 'Arial, Helvetica, sans-serif', weight: '500' },
  { family: 'Verdana, Geneva, sans-serif', weight: '400' },
  { family: 'Georgia, serif', weight: '400' },
  { family: '"Trebuchet MS", sans-serif', weight: '400' },
  { family: '"Courier New", monospace', weight: '500' },
];

function drawSyntheticChar(
  ctx: CanvasRenderingContext2D,
  size: number,
  ch: string,
  rng: () => number,
  options: { useAllograph: boolean; maxSlant: number; maxJitter: number }
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const shear = (rng() * 2 - 1) * options.maxSlant;
  const scaleX = 0.86 + rng() * 0.28;
  const scaleY = 0.88 + rng() * 0.24;
  const rot = (rng() * 2 - 1) * 0.14;
  const dx = (rng() * 2 - 1) * 3.5;
  const dy = (rng() * 2 - 1) * 3.5;

  ctx.translate(size / 2 + dx, size / 2 + dy);
  ctx.rotate(rot);
  ctx.transform(scaleX, 0, shear, scaleY, 0, 0);

  const allographs = CANONICAL_STROKE_MODELS[ch];
  if (options.useAllograph && allographs && allographs.length > 0) {
    const strokes = allographs[Math.floor(rng() * allographs.length)];
    const isTall = ASCENDER_CHARS.has(ch) || DESCENDER_CHARS.has(ch);
    const boxW = WIDE_CHARS.has(ch) ? 62 : NARROW_CHARS.has(ch) ? 30 : 48;
    const boxH = isTall ? 68 : 48;
    const lineW = 3.2 + rng() * 4.4;

    ctx.strokeStyle = '#000';
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const poly of strokes) {
      if (poly.length === 0) continue;
      ctx.beginPath();
      const j0x = (rng() * 2 - 1) * options.maxJitter;
      const j0y = (rng() * 2 - 1) * options.maxJitter;
      ctx.moveTo((poly[0][0] - 0.5) * boxW + j0x, (poly[0][1] - 0.5) * boxH + j0y);
      for (let i = 1; i < poly.length; i++) {
        const jx = (rng() * 2 - 1) * options.maxJitter;
        const jy = (rng() * 2 - 1) * options.maxJitter;
        ctx.lineTo((poly[i][0] - 0.5) * boxW + jx, (poly[i][1] - 0.5) * boxH + jy);
      }
      ctx.stroke();
    }
  } else {
    const fontMeta = SYNTHETIC_FONTS[Math.floor(rng() * SYNTHETIC_FONTS.length)];
    const px = 48 + Math.round(rng() * 14);
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${fontMeta.weight} ${px}px ${fontMeta.family}`;
    ctx.fillText(ch, 0, 0);
  }

  ctx.restore();
}

/**
 * Generates large volumes of diverse alphabet handwriting samples (fonts, slants, weights,
 * hand-drawn jitter, and allographs) in non-blocking batches, stores them in IndexedDB,
 * and compiles the active multi-prototype model immediately.
 */
export async function runSyntheticBulkTraining(
  variantsPerChar: number,
  onProgress?: (p: TrainingProgress) => void
): Promise<{ generatedCount: number; model: CompiledHandwritingModel }> {
  const canvas = document.createElement('canvas');
  const SIZE = 96;
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvasが初期化できませんでした');

  const rng = mulberry32(20261221 + variantsPerChar * 31);
  const totalTarget = ALPHABET_ALL.length * variantsPerChar;
  const newSamples: TrainingSample[] = [];
  let done = 0;

  // Replace previous synthetic samples only if keeping bounded storage clean
  const existing = await loadAllTrainingSamples();
  const keptNonSynthetic = existing.filter(s => s.source !== 'synthetic');

  for (const ch of ALPHABET_ALL) {
    const hasAllograph = Boolean(CANONICAL_STROKE_MODELS[ch]?.length);
    for (let v = 0; v < variantsPerChar; v++) {
      const useAllograph = hasAllograph && v % 3 !== 0; // ~67% handwritten strokes, ~33% multi-font
      drawSyntheticChar(ctx, SIZE, ch, rng, {
        useAllograph,
        maxSlant: 0.3, // approx -17 deg to +17 deg
        maxJitter: 2.8,
      });

      const feats = extractFeaturesFromCanvas(ctx, SIZE, SIZE);
      if (feats) {
        newSamples.push({
          id: makeId(`syn_${ch}`),
          label: ch,
          source: 'synthetic',
          createdAt: Date.now(),
          aspectVec: roundVec(feats.aspectVec),
          stretchVec: roundVec(feats.stretchVec),
          hogVec: roundVec(feats.hogVec),
          aspectRatio: Math.round(feats.aspectRatio * 1000) / 1000,
          holes: feats.holes,
        });
      }
      done++;
    }

    onProgress?.({
      phase: `大量データ生成中 (${ch})`,
      current: done,
      total: totalTarget,
      percent: Math.round((done / totalTarget) * 70),
    });
    await yieldToUI();
  }

  // Clear old synthetic entries and write fresh set cleanly (keeps manual & imported intact!)
  const db = await openTrainerDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(HW_TRAINER_SAMPLES_STORE, 'readwrite');
    const store = tx.objectStore(HW_TRAINER_SAMPLES_STORE);
    store.clear();
    for (const s of keptNonSynthetic) store.put(s);
    for (const s of newSamples) store.put(s);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('合成データの保存に失敗しました'));
    };
  });

  const combined = [...keptNonSynthetic, ...newSamples];
  const model = await compileAndActivateModel(
    combined,
    p => {
      onProgress?.({
        phase: p.phase,
        current: p.current,
        total: p.total,
        percent: 70 + Math.round(p.percent * 0.3),
      });
    },
    true
  );

  setBundledSeedStatus('seeded');
  return { generatedCount: newSamples.length, model };
}

let activeBundledSeedPromise: Promise<{
  seeded: boolean;
  sampleCount: number;
  model: CompiledHandwritingModel | null;
}> | null = null;

function sanitizeBundledSamples(rawSamples: unknown[]): TrainingSample[] {
  const out: TrainingSample[] = [];
  for (const item of rawSamples) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<TrainingSample>;
    if (
      typeof s.label !== 'string' ||
      s.label.length !== 1 ||
      !Array.isArray(s.aspectVec) ||
      !Array.isArray(s.stretchVec) ||
      !Array.isArray(s.hogVec)
    ) {
      continue;
    }
    const source: SampleSource =
      s.source === 'manual' ||
      s.source === 'synthetic' ||
      s.source === 'csv_import' ||
      s.source === 'json_import'
        ? s.source
        : 'json_import';

    out.push({
      id: typeof s.id === 'string' && s.id.length > 0 ? s.id : makeId(`imp_${s.label}`),
      label: s.label,
      source,
      createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
      aspectVec: s.aspectVec,
      stretchVec: s.stretchVec,
      hogVec: s.hogVec,
      aspectRatio: typeof s.aspectRatio === 'number' ? s.aspectRatio : 1,
      holes: typeof s.holes === 'number' ? s.holes : 0,
      orderedStrokes: Array.isArray(s.orderedStrokes) ? s.orderedStrokes : undefined,
      strokeCount: typeof s.strokeCount === 'number' ? s.strokeCount : undefined,
      hasUpperDot: typeof s.hasUpperDot === 'boolean' ? s.hasUpperDot : undefined,
      hasCrossbar: typeof s.hasCrossbar === 'boolean' ? s.hasCrossbar : undefined,
    });
  }
  return out;
}

/**
 * Bundled dataset seeding has been removed by design so recognition runs strictly
 * on user-created handwriting data only.
 */
export async function seedBundledDatasetIfNeeded(_options?: {
  force?: boolean;
  recompile?: boolean;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<{
  seeded: boolean;
  sampleCount: number;
  model: CompiledHandwritingModel | null;
}> {
  return {
    seeded: false,
    sampleCount: 0,
    model: await loadCompiledModel(),
  };
}

/**
 * Imports either:
 * 1) Leapest JSON dataset/backup bundle
 * 2) Kaggle A-Z Handwritten CSV (label 0-25 + 784 pixels)
 * 3) EMNIST-Letters CSV (label 1-26 + 784 pixels, optional transpose)
 */
export async function importDatasetFile(
  file: File,
  options: { transposeEmnist?: boolean; maxRows?: number; caseMode?: 'upper' | 'lower' },
  onProgress?: (p: TrainingProgress) => void
): Promise<{ importedCount: number; format: 'json' | 'csv'; model: CompiledHandwritingModel }> {
  const text = await file.text();
  const isJson = file.name.toLowerCase().endsWith('.json') || text.trimStart().startsWith('{');

  if (isJson) {
    const parsed = JSON.parse(text) as Partial<ExportedTrainerBundle>;
    const rawSamples = Array.isArray(parsed.samples) ? parsed.samples : [];
    const valid: TrainingSample[] = rawSamples
      .filter(s => s && typeof s.label === 'string' && s.label.length === 1 && Array.isArray(s.aspectVec))
      .map(s => ({
        id: s.id || makeId(`imp_${s.label}`),
        label: s.label,
        source: s.source === 'manual' ? 'manual' : 'json_import',
        createdAt: s.createdAt || Date.now(),
        aspectVec: s.aspectVec,
        stretchVec: s.stretchVec,
        hogVec: s.hogVec,
        aspectRatio: typeof s.aspectRatio === 'number' ? s.aspectRatio : 1,
        holes: typeof s.holes === 'number' ? s.holes : 0,
        orderedStrokes: s.orderedStrokes,
        strokeCount: s.strokeCount,
        hasUpperDot: s.hasUpperDot,
        hasCrossbar: s.hasCrossbar,
      }));

    if (valid.length === 0) {
      throw new Error('有効な手書き学習データが見つかりませんでした');
    }

    onProgress?.({ phase: 'JSONデータを保存中...', current: valid.length, total: valid.length, percent: 50 });
    await saveTrainingSamplesBatch(valid);
    const all = await loadAllTrainingSamples();
    const model = await compileAndActivateModel(
      all,
      p => onProgress?.({ ...p, percent: 50 + Math.round(p.percent * 0.5) }),
      true
    );
    setBundledSeedStatus('seeded');
    return { importedCount: valid.length, format: 'json', model };
  }

  // CSV path (Kaggle A-Z Handwritten / EMNIST-Letters)
  const lines = text.split(/\r?\n/);
  const maxRows = options.maxRows ?? 5200;
  const transpose = Boolean(options.transposeEmnist);
  const caseMode = options.caseMode ?? 'upper';

  // Auto-detect label base: scan first 50 data lines for 0 or 26
  let hasZero = false;
  let has26 = false;
  let scanned = 0;
  for (const line of lines) {
    if (!line || scanned >= 60) continue;
    const comma = line.indexOf(',');
    if (comma <= 0) continue;
    const lbl = Number(line.slice(0, comma));
    if (!Number.isInteger(lbl)) continue;
    if (lbl === 0) hasZero = true;
    if (lbl === 26) has26 = true;
    scanned++;
  }
  const oneBased = has26 || (!hasZero && transpose);

  const imported: TrainingSample[] = [];
  const countsPerChar = new Map<string, number>();
  const pixels = new Uint8Array(784);
  const totalLines = Math.min(lines.length, maxRows * 2);

  for (let li = 0; li < lines.length && imported.length < maxRows; li++) {
    const raw = lines[li];
    if (!raw) continue;
    const parts = raw.split(',');
    if (parts.length < 785) continue;

    const rawLabel = Number(parts[0]);
    if (!Number.isInteger(rawLabel)) continue;
    const charIdx = oneBased ? rawLabel - 1 : rawLabel;
    if (charIdx < 0 || charIdx > 25) continue;

    const ch = caseMode === 'lower' ? ALPHABET_LOWER[charIdx] : ALPHABET_UPPER[charIdx];
    const existingCount = countsPerChar.get(ch) || 0;
    if (existingCount >= MAX_STORED_SAMPLES_PER_SOURCE_CHAR) continue;

    for (let p = 0; p < 784; p++) {
      pixels[p] = Math.max(0, Math.min(255, Number(parts[p + 1]) || 0));
    }

    const feats = extractFeaturesFromGrayscale28(pixels, transpose);
    if (!feats) continue;

    countsPerChar.set(ch, existingCount + 1);
    imported.push({
      id: makeId(`csv_${ch}`),
      label: ch,
      source: 'csv_import',
      createdAt: Date.now(),
      aspectVec: roundVec(feats.aspectVec),
      stretchVec: roundVec(feats.stretchVec),
      hogVec: roundVec(feats.hogVec),
      aspectRatio: Math.round(feats.aspectRatio * 1000) / 1000,
      holes: feats.holes,
    });

    if (imported.length % 120 === 0) {
      onProgress?.({
        phase: `CSV読み込み中 (${imported.length}件)`,
        current: imported.length,
        total: maxRows,
        percent: Math.min(68, Math.round((li / Math.max(1, totalLines)) * 68)),
      });
      await yieldToUI();
    }
  }

  if (imported.length === 0) {
    throw new Error('28×28ピクセル形式（label,p0..p783）のCSV行が見つかりませんでした');
  }

  await saveTrainingSamplesBatch(imported);
  const all = await loadAllTrainingSamples();
  const model = await compileAndActivateModel(
    all,
    p => onProgress?.({ ...p, percent: 68 + Math.round(p.percent * 0.32) }),
    true
  );

  setBundledSeedStatus('seeded');
  return { importedCount: imported.length, format: 'csv', model };
}

export async function exportTrainingDataJson(): Promise<void> {
  const [samples, model] = await Promise.all([loadAllTrainingSamples(), loadCompiledModel()]);
  const bundle: ExportedTrainerBundle = {
    format: 'leapest-handwriting-dataset-v1',
    exportedAt: Date.now(),
    samples,
    model,
  };
  const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const dateStr = new Date().toISOString().slice(0, 10);
  a.download = `leapest-handwriting-data-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Benchmarks recognition accuracy across all 52 letters (a-z, A-Z) comparing
 * the active custom trained model against the built-in baseline recognizer.
 * Evaluates on a fresh held-out synthetic test set (different seed from training!)
 * plus any collected real manual samples.
 */
export async function evaluateRecognizerAccuracy(
  onProgress?: (p: TrainingProgress) => void
): Promise<AccuracyReport> {
  const canvas = document.createElement('canvas');
  const SIZE = 96;
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvasが初期化できませんでした');

  // Ensure latest model is loaded
  await loadCompiledModel();
  const allSamples = await loadAllTrainingSamples();
  const manualSamples = allSamples.filter(s => s.source === 'manual');

  // Different PRNG seed from training so this measures generalization!
  const rng = mulberry32(99887766);
  const byChar: Record<string, LetterAccuracyStat> = {};
  for (const ch of ALPHABET_ALL) {
    byChar[ch] = { char: ch, tested: 0, correct: 0, accuracy: 0, baselineAccuracy: 0 };
  }

  let totalTested = 0;
  let totalCorrect = 0;
  let baselineCorrect = 0;
  let usedValidationSamples = 0;
  let usedRealSamples = 0;
  const confusionMap = new Map<string, number>();

  const recordConfusion = (expected: string, predicted?: string) => {
    if (!predicted || predicted === expected) return;
    const key = `${expected}\t${predicted}`;
    confusionMap.set(key, (confusionMap.get(key) || 0) + 1);
  };

  // 1. Evaluate on held-out noisy/slanted synthetic samples (4 per letter = 208 tests)
  const TESTS_PER_CHAR = 4;
  for (let ci = 0; ci < ALPHABET_ALL.length; ci++) {
    const ch = ALPHABET_ALL[ci];
    const hint = {
      hasAscender: ASCENDER_CHARS.has(ch),
      hasDescender: DESCENDER_CHARS.has(ch),
    };
    const stat = byChar[ch];

    for (let t = 0; t < TESTS_PER_CHAR; t++) {
      const hasAllograph = Boolean(CANONICAL_STROKE_MODELS[ch]?.length);
      drawSyntheticChar(ctx, SIZE, ch, rng, {
        useAllograph: hasAllograph && t < 3,
        maxSlant: 0.24,
        maxJitter: 2.6,
      });
      const feats = extractFeaturesFromCanvas(ctx, SIZE, SIZE);
      if (!feats) continue;

      const customTop = classifyExtractedFeatures(feats, hint, {
        shapeOnly: true,
        useCustomModel: true,
      })[0];
      const baseTop = classifyExtractedFeatures(feats, hint, {
        shapeOnly: true,
        useCustomModel: false,
      })[0];

      stat.tested++;
      totalTested++;
      usedValidationSamples++;
      if (customTop?.char === ch) {
        stat.correct++;
        totalCorrect++;
      } else {
        recordConfusion(ch, customTop?.char);
      }
      if (baseTop?.char === ch) {
        stat.baselineAccuracy++;
        baselineCorrect++;
      }
    }

    onProgress?.({
      phase: `認識率テスト中 (${ch})`,
      current: ci + 1,
      total: ALPHABET_ALL.length,
      percent: Math.round(((ci + 1) / ALPHABET_ALL.length) * 100),
    });
    if (ci % 6 === 0) await yieldToUI();
  }

  // 2. Also evaluate real manual samples holistically (shape + stroke order + direction + count!)
  for (const ms of manualSamples) {
    const stat = byChar[ms.label];
    if (!stat) continue;
    const feats = {
      aspectVec: Float32Array.from(ms.aspectVec),
      stretchVec: Float32Array.from(ms.stretchVec),
      hogVec: Float32Array.from(ms.hogVec),
      aspectRatio: ms.aspectRatio,
      holes: ms.holes,
      orderedStrokes: ms.orderedStrokes ?? [],
      strokeCount: ms.strokeCount ?? ms.orderedStrokes?.length ?? 1,
      hasUpperDot: Boolean(ms.hasUpperDot),
      hasCrossbar: Boolean(ms.hasCrossbar),
    };
    const hint = {
      hasAscender: ASCENDER_CHARS.has(ms.label),
      hasDescender: DESCENDER_CHARS.has(ms.label),
    };
    const hasStrokes = feats.orderedStrokes.length > 0;
    const customTop = classifyExtractedFeatures(feats, hint, {
      shapeOnly: !hasStrokes,
      useCustomModel: true,
    })[0];
    const baseTop = classifyExtractedFeatures(feats, hint, {
      shapeOnly: !hasStrokes,
      useCustomModel: false,
    })[0];

    stat.tested++;
    totalTested++;
    usedRealSamples++;
    if (customTop?.char === ms.label) {
      stat.correct++;
      totalCorrect++;
    } else {
      recordConfusion(ms.label, customTop?.char);
    }
    if (baseTop?.char === ms.label) {
      stat.baselineAccuracy++;
      baselineCorrect++;
    }
  }

  const weakChars: string[] = [];
  for (const ch of ALPHABET_ALL) {
    const st = byChar[ch];
    if (st.tested > 0) {
      st.baselineAccuracy = st.baselineAccuracy / st.tested;
      st.accuracy = st.correct / st.tested;
    }
    if (st.accuracy < 0.75) weakChars.push(ch);
  }

  // Sort weakest first
  weakChars.sort((a, b) => byChar[a].accuracy - byChar[b].accuracy);

  const topConfusions = Array.from(confusionMap.entries())
    .map(([key, count]) => {
      const [expected, predicted] = key.split('\t');
      return { expected, predicted, count };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const deepStatus = getDeepModelStatus();
  const cnnStatus = getHandwritingCnnStatus();
  const overallAccuracy = totalTested > 0 ? totalCorrect / totalTested : 0;

  // Compute case-only error rate from recorded confusions (e.g. c<->C, o<->O)
  let caseOnlyErrors = 0;
  for (const [key, count] of confusionMap.entries()) {
    const [exp, pred] = key.split('\t');
    if (exp && pred && exp !== pred && exp.toLowerCase() === pred.toLowerCase()) {
      caseOnlyErrors += count;
    }
  }
  const caseOnlyErrorRate = totalTested > 0 ? caseOnlyErrors / totalTested : 0;

  const prevHistory = getBenchmarkHistory();
  const previousOverallAccuracy =
    prevHistory.length > 0 ? prevHistory[prevHistory.length - 1].charAccuracy : undefined;

  saveBenchmarkHistoryEntry({
    charAccuracy: overallAccuracy,
    wordExactMatchRate: overallAccuracy,
    caseOnlyErrorRate,
    segmentationMismatchRate: 0,
    sampleCount: totalTested,
    topConfusions: topConfusions.slice(0, 10),
  });

  return {
    measuredAt: Date.now(),
    totalTested,
    totalCorrect,
    overallAccuracy,
    baselineAccuracy: totalTested > 0 ? baselineCorrect / totalTested : 0,
    usedRealSamples,
    usedValidationSamples,
    byChar,
    weakChars,
    topConfusions,
    deepValAccuracy: deepStatus.valAccuracy,
    deepValLoss: deepStatus.valLoss,
    deepValSampleCount: deepStatus.valSampleCount,
    pairSpecialistCount: deepStatus.pairSpecialistCount,
    caseOnlyErrorRate,
    cnnValAccuracy: cnnStatus.valAccuracy,
    cnnDynamicSpecialists: cnnStatus.dynamicSpecialistCount,
    previousOverallAccuracy,
  };
}

export function estimateVectorNorm(vec: number[]): number {
  return vectorNorm(Float32Array.from(vec));
}
