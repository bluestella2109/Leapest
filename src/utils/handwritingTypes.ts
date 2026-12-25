import type { HandwritingStroke } from './handwritingStorage';

export type HwModelTier = 'base' | 'small';
export type HwActiveEngine = 'trocr-base' | 'trocr-small' | 'tesseract';
export type HwEngineStatus =
  | 'idle'
  | 'downloading'
  | 'initializing'
  | 'ready'
  | 'fallback'
  | 'error';

export type HwInferencePhase =
  | 'idle'
  | 'preprocessing'
  | 'recognizing'
  | 'rescoring'
  | 'done'
  | 'error';

export type HwQuizVerdict = 'exact' | 'case_diff' | 'close' | 'mismatch';

export interface HwModelMeta {
  tier: HwModelTier;
  modelId: string;
  label: string;
  shortLabel: string;
  approxMb: number;
  desc: string;
}

export const HW_MODEL_META: Record<HwModelTier, HwModelMeta> = {
  base: {
    tier: 'base',
    modelId: 'Xenova/trocr-base-handwritten',
    label: 'TrOCR Base（高精度）',
    shortLabel: '高精度 Base',
    approxMb: 324,
    desc: 'くっついた文字や複数語に強い標準モデル',
  },
  small: {
    tier: 'small',
    modelId: 'Xenova/trocr-small-handwritten',
    label: 'TrOCR Small（軽量）',
    shortLabel: '軽量 Small',
    approxMb: 65,
    desc: '初回読込が速くメモリ消費も抑えたモデル',
  },
};

export interface HwEnginePrefs {
  tier: HwModelTier;
  allowTesseractFallback: boolean;
  /** Remembered flag that this tier has finished downloading on this device */
  cachedTiers: Partial<Record<HwModelTier, boolean>>;
}

const HW_PREFS_KEY = 'leapest_hw_engine_prefs_v1';

export const DEFAULT_HW_ENGINE_PREFS: HwEnginePrefs = {
  tier: 'base',
  allowTesseractFallback: true,
  cachedTiers: {},
};

export function loadHwEnginePrefs(): HwEnginePrefs {
  try {
    const raw = localStorage.getItem(HW_PREFS_KEY);
    if (!raw) return DEFAULT_HW_ENGINE_PREFS;
    const parsed = JSON.parse(raw) as Partial<HwEnginePrefs>;
    return {
      tier: parsed.tier === 'small' ? 'small' : 'base',
      allowTesseractFallback:
        typeof parsed.allowTesseractFallback === 'boolean'
          ? parsed.allowTesseractFallback
          : true,
      cachedTiers:
        parsed.cachedTiers && typeof parsed.cachedTiers === 'object'
          ? {
              base: Boolean(parsed.cachedTiers.base),
              small: Boolean(parsed.cachedTiers.small),
            }
          : {},
    };
  } catch {
    return DEFAULT_HW_ENGINE_PREFS;
  }
}

export function saveHwEnginePrefs(prefs: HwEnginePrefs): void {
  try {
    localStorage.setItem(HW_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export interface HwCandidate {
  text: string;
  score: number;
  source: 'vocab' | 'raw' | 'tesseract';
}

export interface HwLineResult {
  rowIndex: number;
  rawText: string;
  correctedText: string;
  confidence: number;
  engine: HwActiveEngine;
  candidates: HwCandidate[];
}

export interface HwRecognitionResult {
  /** Final vocabulary-rescored and geometry-corrected text */
  text: string;
  /** Raw literal text produced by the OCR engine before vocabulary snapping */
  rawText: string;
  /** 0..1 overall confidence */
  confidence: number;
  /** Which engine produced the primary reading */
  engine: HwActiveEngine;
  /** True if vocabulary rescoring altered the raw OCR reading */
  wasSnapped: boolean;
  /** Per-row results (for multi-line idioms/sentences) */
  lines: HwLineResult[];
  /** Top unique alternative readings (up to 3) */
  candidates: HwCandidate[];
  /** Deterministic hash of the input strokes */
  strokeHash: string;
  /** Total elapsed time in ms */
  elapsedMs: number;
  /** True if served from memory cache */
  fromCache?: boolean;
}

export interface HwEngineState {
  status: HwEngineStatus;
  tier: HwModelTier;
  device: 'webgpu' | 'wasm' | null;
  progress: number; // 0..100
  loadedBytes: number;
  totalBytes: number;
  phaseLabel: string;
  errorMessage: string | null;
  cachedTiers: Partial<Record<HwModelTier, boolean>>;
}

export function engineDisplayLabel(engine: HwActiveEngine): string {
  switch (engine) {
    case 'trocr-base':
      return 'TrOCR Base';
    case 'trocr-small':
      return 'TrOCR Small';
    case 'tesseract':
      return 'Tesseract WASM';
  }
}

/** Fast deterministic FNV-1a hash of strokes + row layout for memoized caching */
export function computeStrokesHash(
  strokes: HandwritingStroke[],
  rowCount: number,
  rowHeight: number
): string {
  let h = 2166136261 >>> 0;
  const mix = (n: number) => {
    h ^= n & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (n >>> 8) & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  };
  mix(strokes.length);
  mix(rowCount);
  mix(Math.round(rowHeight));
  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    if (s.tool === 'marker') continue;
    mix(s.points.length);
    const step = Math.max(1, Math.floor(s.points.length / 8));
    for (let j = 0; j < s.points.length; j += step) {
      const pt = s.points[j];
      mix(Math.round(pt.x * 2));
      mix(Math.round(pt.y * 2));
    }
    const last = s.points[s.points.length - 1];
    if (last) {
      mix(Math.round(last.x * 2));
      mix(Math.round(last.y * 2));
    }
  }
  return h.toString(36);
}
