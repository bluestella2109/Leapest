/**
 * On-device Personal Adaptation, IndexedDB Cache, Dynamic Confusion Matrix,
 * Rolling Engine Weight Calibrator, and Benchmark A/B Snapshot History.
 *
 * Strictly local to the browser (IndexedDB with localStorage/memory fallback).
 * Google Sheets remains the sole remote save destination for all handwriting data.
 */
import type { HandwritingStroke } from './handwritingStorage';

export type CalibratedEngineId =
  | 'stroke'
  | 'deep'
  | 'cnn'
  | 'scan'
  | 'evidence'
  | 'tesseract'
  | 'trocr'
  | 'aiOcr';

export interface AdaptationCorrectionEntry {
  id: string;
  expectedChar: string;
  predictedChar: string;
  strokes: HandwritingStroke[];
  weight: number;
  createdAt: number;
}

export interface EngineReliabilityRecord {
  hits: number;
  total: number;
  emaAccuracy: number;
}

export type EngineReliabilityMap = Record<CalibratedEngineId, EngineReliabilityRecord>;

export interface ConfusionPairStat {
  predicted: string;
  expected: string;
  count: number;
  lastSeenAt: number;
}

export interface BenchmarkHistoryEntry {
  id: string;
  createdAt: number;
  charAccuracy: number;
  wordExactMatchRate: number;
  caseOnlyErrorRate: number;
  segmentationMismatchRate: number;
  sampleCount: number;
  topConfusions: Array<{ expected: string; predicted: string; count: number }>;
  note?: string;
}

export interface PersistedAdaptationState {
  corrections: AdaptationCorrectionEntry[];
  confusions: Record<string, ConfusionPairStat>;
  engineReliability: EngineReliabilityMap;
  benchmarkHistory: BenchmarkHistoryEntry[];
  updatedAt: number;
}

export interface CachedCnnWeightsRecord {
  signature: string;
  savedAt: number;
  payload: unknown;
}

const DB_NAME = 'leapest_handwriting_ai_cache_v1';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const KEY_ADAPTATION = 'adaptation_state_v1';
const KEY_CNN_WEIGHTS = 'cnn_weights_v1';
const LS_FALLBACK_KEY = 'leapest_hw_adaptation_fallback_v1';
const MAX_CORRECTIONS = 320;
const MAX_BENCHMARK_HISTORY = 12;

const ENGINE_IDS: CalibratedEngineId[] = [
  'stroke',
  'deep',
  'cnn',
  'scan',
  'evidence',
  'tesseract',
  'trocr',
  'aiOcr',
];

function createDefaultReliability(): EngineReliabilityMap {
  return {
    stroke: { hits: 0, total: 0, emaAccuracy: 0.72 },
    deep: { hits: 0, total: 0, emaAccuracy: 0.7 },
    cnn: { hits: 0, total: 0, emaAccuracy: 0.72 },
    scan: { hits: 0, total: 0, emaAccuracy: 0.68 },
    evidence: { hits: 0, total: 0, emaAccuracy: 0.66 },
    tesseract: { hits: 0, total: 0, emaAccuracy: 0.65 },
    trocr: { hits: 0, total: 0, emaAccuracy: 0.78 },
    aiOcr: { hits: 0, total: 0, emaAccuracy: 0.85 },
  };
}

function createEmptyState(): PersistedAdaptationState {
  return {
    corrections: [],
    confusions: {},
    engineReliability: createDefaultReliability(),
    benchmarkHistory: [],
    updatedAt: 0,
  };
}

let memState: PersistedAdaptationState = createEmptyState();
let hydratePromise: Promise<PersistedAdaptationState> | null = null;
let hydrated = false;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      const req = store.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function loadFallbackFromLocalStorage(): PersistedAdaptationState | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAdaptationState>;
    return {
      corrections: Array.isArray(parsed.corrections) ? parsed.corrections : [],
      confusions: parsed.confusions && typeof parsed.confusions === 'object' ? parsed.confusions : {},
      engineReliability: {
        ...createDefaultReliability(),
        ...(parsed.engineReliability || {}),
      },
      benchmarkHistory: Array.isArray(parsed.benchmarkHistory) ? parsed.benchmarkHistory : [],
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

function saveFallbackToLocalStorage(state: PersistedAdaptationState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    // Keep lightweight summary in localStorage in case IndexedDB is unavailable
    const light: PersistedAdaptationState = {
      ...state,
      corrections: state.corrections.slice(-40),
      benchmarkHistory: state.benchmarkHistory.slice(-MAX_BENCHMARK_HISTORY),
    };
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(light));
  } catch {
    // Quota errors ignored safely
  }
}

async function persistState(state: PersistedAdaptationState): Promise<void> {
  state.updatedAt = Date.now();
  const ok = await idbSet(KEY_ADAPTATION, state);
  if (!ok) {
    saveFallbackToLocalStorage(state);
  }
}

/**
 * Loads persisted adaptation state once into memory so recognition stays synchronous & fast.
 */
export function hydrateAdaptationState(): Promise<PersistedAdaptationState> {
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    const fromIdb = await idbGet<PersistedAdaptationState>(KEY_ADAPTATION);
    const base = fromIdb || loadFallbackFromLocalStorage() || createEmptyState();
    memState = {
      corrections: Array.isArray(base.corrections) ? base.corrections.slice(-MAX_CORRECTIONS) : [],
      confusions: base.confusions && typeof base.confusions === 'object' ? base.confusions : {},
      engineReliability: {
        ...createDefaultReliability(),
        ...(base.engineReliability || {}),
      },
      benchmarkHistory: Array.isArray(base.benchmarkHistory)
        ? base.benchmarkHistory.slice(-MAX_BENCHMARK_HISTORY)
        : [],
      updatedAt: Number(base.updatedAt) || 0,
    };
    hydrated = true;
    return memState;
  })();
  return hydratePromise;
}

export function getAdaptationStateSync(): PersistedAdaptationState {
  if (!hydrated && typeof window !== 'undefined') {
    const fb = loadFallbackFromLocalStorage();
    if (fb && memState.updatedAt === 0) {
      memState = fb;
    }
    void hydrateAdaptationState();
  }
  return memState;
}

/**
 * Records an inline character correction as a high-weight hard example (x2.5),
 * updates the personal confusion matrix, and updates rolling per-engine reliability.
 */
export function recordPersonalCorrection(params: {
  expectedChar: string;
  predictedChar: string;
  strokes: HandwritingStroke[];
  enginePredictions?: Partial<Record<CalibratedEngineId, string>>;
}): PersistedAdaptationState {
  const cleanExp = params.expectedChar.trim().slice(0, 1);
  const cleanPred = params.predictedChar.trim().slice(0, 1);
  if (!cleanExp || !/[A-Za-z]/.test(cleanExp)) return memState;

  const entry: AdaptationCorrectionEntry = {
    id: `cor_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    expectedChar: cleanExp,
    predictedChar: cleanPred || cleanExp,
    strokes: params.strokes.filter(s => s.tool !== 'marker' && s.points.length > 0),
    weight: 2.5,
    createdAt: Date.now(),
  };

  if (entry.strokes.length > 0) {
    memState.corrections = [...memState.corrections, entry].slice(-MAX_CORRECTIONS);
  }

  // Track real recurring mistakes to spawn dynamic binary specialists
  if (cleanPred && cleanPred !== cleanExp && /[A-Za-z]/.test(cleanPred)) {
    const [a, b] = cleanPred < cleanExp ? [cleanPred, cleanExp] : [cleanExp, cleanPred];
    const key = `${a}|${b}`;
    const existing = memState.confusions[key];
    memState.confusions[key] = {
      predicted: cleanPred,
      expected: cleanExp,
      count: (existing?.count || 0) + 1,
      lastSeenAt: Date.now(),
    };
  }

  // Rolling EMA reliability update per engine
  if (params.enginePredictions) {
    const alpha = 0.14;
    for (const eng of ENGINE_IDS) {
      const pred = params.enginePredictions[eng];
      if (!pred) continue;
      const hit = pred === cleanExp ? 1 : 0;
      const rec = memState.engineReliability[eng];
      rec.hits += hit;
      rec.total += 1;
      rec.emaAccuracy = rec.emaAccuracy * (1 - alpha) + hit * alpha;
    }
  }

  void persistState(memState);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('leapest-hw-adaptation-updated', {
        detail: {
          correctionCount: memState.corrections.length,
          confusionPairs: Object.keys(memState.confusions).length,
        },
      })
    );
  }
  return memState;
}

/**
 * Returns top recurring confusable pairs from real user corrections so dynamic
 * binary pair specialists automatically focus on personal error patterns.
 */
export function getTopPersonalConfusionPairs(limit = 16): Array<[string, string]> {
  const entries = Object.entries(memState.confusions)
    .sort((a, b) => b[1].count - a[1].count || b[1].lastSeenAt - a[1].lastSeenAt)
    .slice(0, limit);
  const out: Array<[string, string]> = [];
  for (const [key] of entries) {
    const parts = key.split('|');
    if (parts.length === 2 && parts[0] && parts[1] && parts[0] !== parts[1]) {
      out.push([parts[0], parts[1]]);
    }
  }
  return out;
}

/**
 * Computes clamped adaptive reliability multipliers [0.72..1.35] for local engines.
 * Returns neutral 1.0 multipliers until enough confirmed feedback exists.
 */
export function getAdaptiveEngineWeights(): {
  applied: boolean;
  totalFeedback: number;
  multipliers: Record<CalibratedEngineId, number>;
} {
  const rel = getAdaptationStateSync().engineReliability;
  let totalFeedback = 0;
  let sumEma = 0;
  let activeCount = 0;
  for (const eng of ENGINE_IDS) {
    totalFeedback += rel[eng].total;
    if (rel[eng].total >= 2) {
      sumEma += rel[eng].emaAccuracy;
      activeCount++;
    }
  }
  const neutral: Record<CalibratedEngineId, number> = {
    stroke: 1,
    deep: 1,
    cnn: 1,
    scan: 1,
    evidence: 1,
    tesseract: 1,
    trocr: 1,
    aiOcr: 1,
  };
  if (totalFeedback < 4 || activeCount < 2) {
    return { applied: false, totalFeedback, multipliers: neutral };
  }
  const meanEma = Math.max(0.25, sumEma / activeCount);
  const multipliers = { ...neutral };
  for (const eng of ENGINE_IDS) {
    const rec = rel[eng];
    if (rec.total >= 2) {
      const ratio = rec.emaAccuracy / meanEma;
      // Blend softly with 1.0 so early noise never swings weights wildly
      const confidence = Math.min(1, rec.total / 16);
      const blended = 1 + (ratio - 1) * 0.55 * confidence;
      multipliers[eng] = Math.round(Math.max(0.72, Math.min(1.35, blended)) * 100) / 100;
    }
  }
  return { applied: true, totalFeedback, multipliers };
}

export function getAdaptationSummary(): {
  correctionCount: number;
  confusionPairCount: number;
  topConfusionPairs: Array<[string, string]>;
  adaptiveWeightsApplied: boolean;
  totalFeedback: number;
} {
  const state = getAdaptationStateSync();
  const w = getAdaptiveEngineWeights();
  return {
    correctionCount: state.corrections.length,
    confusionPairCount: Object.keys(state.confusions).length,
    topConfusionPairs: getTopPersonalConfusionPairs(8),
    adaptiveWeightsApplied: w.applied,
    totalFeedback: w.totalFeedback,
  };
}

export function saveBenchmarkHistoryEntry(entry: Omit<BenchmarkHistoryEntry, 'id' | 'createdAt'>): BenchmarkHistoryEntry[] {
  const state = getAdaptationStateSync();
  const full: BenchmarkHistoryEntry = {
    ...entry,
    id: `bm_${Date.now()}`,
    createdAt: Date.now(),
  };
  state.benchmarkHistory = [...state.benchmarkHistory, full].slice(-MAX_BENCHMARK_HISTORY);
  void persistState(state);
  return state.benchmarkHistory;
}

export function getBenchmarkHistory(): BenchmarkHistoryEntry[] {
  return [...getAdaptationStateSync().benchmarkHistory];
}

export async function loadCachedCnnWeights(): Promise<CachedCnnWeightsRecord | null> {
  return idbGet<CachedCnnWeightsRecord>(KEY_CNN_WEIGHTS);
}

export async function saveCachedCnnWeights(record: CachedCnnWeightsRecord): Promise<boolean> {
  return idbSet(KEY_CNN_WEIGHTS, record);
}

export async function clearAdaptationBuffers(): Promise<void> {
  memState = createEmptyState();
  await persistState(memState);
}
