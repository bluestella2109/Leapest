import type { GrammarSentenceItem, WordItem } from '../types';
import type { HandwritingStroke } from './handwritingStorage';
import {
  applyGeometryCaseCorrection,
  preprocessHandwritingLines,
} from './handwritingPreprocess';
import {
  computeStrokesHash,
  HwActiveEngine,
  HwCandidate,
  HwEnginePrefs,
  HwEngineState,
  HwLineResult,
  HwModelTier,
  HwRecognitionResult,
  loadHwEnginePrefs,
  saveHwEnginePrefs,
} from './handwritingTypes';
import { getOrBuildVocabIndex, rescoreLineWithVocab, sanitizeOcrText } from './handwritingVocab';

type EngineListener = (state: HwEngineState) => void;

const listeners = new Set<EngineListener>();
let enginePrefs: HwEnginePrefs = loadHwEnginePrefs();

let engineState: HwEngineState = {
  status: 'idle',
  tier: enginePrefs.tier,
  device: null,
  progress: 0,
  loadedBytes: 0,
  totalBytes: 0,
  phaseLabel: enginePrefs.cachedTiers[enginePrefs.tier] ? 'キャッシュ済' : '未取得',
  errorMessage: null,
  cachedTiers: { ...enginePrefs.cachedTiers },
};

function updateState(patch: Partial<HwEngineState>): void {
  engineState = { ...engineState, ...patch };
  for (const listener of listeners) {
    listener(engineState);
  }
}

export function getHwEngineState(): HwEngineState {
  return engineState;
}

export function subscribeHwEngineState(listener: EngineListener): () => void {
  listeners.add(listener);
  listener(engineState);
  return () => {
    listeners.delete(listener);
  };
}

let trocrWorker: Worker | null = null;
let loadedTierInWorker: HwModelTier | null = null;
let nextRequestId = 1;

interface PendingRequest {
  resolve: (texts: string[]) => void;
  reject: (err: Error) => void;
}
const pendingRequests = new Map<number, PendingRequest>();

function ensureWorker(): Worker {
  if (trocrWorker) return trocrWorker;
  const worker = new Worker(new URL('./handwritingWorker.ts', import.meta.url), {
    type: 'module',
  });
  worker.addEventListener('message', event => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'progress') {
      updateState({
        status: msg.progress >= 98 ? 'initializing' : 'downloading',
        tier: msg.tier,
        progress: msg.progress,
        loadedBytes: msg.loadedBytes,
        totalBytes: msg.totalBytes,
        phaseLabel: msg.phaseLabel,
        errorMessage: null,
      });
      return;
    }

    if (msg.type === 'ready') {
      loadedTierInWorker = msg.tier;
      enginePrefs = {
        ...enginePrefs,
        tier: msg.tier,
        cachedTiers: { ...enginePrefs.cachedTiers, [msg.tier]: true },
      };
      saveHwEnginePrefs(enginePrefs);
      updateState({
        status: 'ready',
        tier: msg.tier,
        device: msg.device,
        progress: 100,
        phaseLabel: msg.device === 'webgpu' ? '準備完了 (WebGPU)' : '準備完了 (WASM)',
        errorMessage: null,
        cachedTiers: { ...enginePrefs.cachedTiers },
      });
      return;
    }

    if (msg.type === 'recognize_result') {
      const pending = pendingRequests.get(msg.requestId);
      if (pending) {
        pendingRequests.delete(msg.requestId);
        pending.resolve(msg.texts);
      }
      return;
    }

    if (msg.type === 'error') {
      if (typeof msg.requestId === 'number') {
        const pending = pendingRequests.get(msg.requestId);
        if (pending) {
          pendingRequests.delete(msg.requestId);
          pending.reject(new Error(msg.message || 'TrOCR推論エラー'));
        }
      } else {
        loadedTierInWorker = null;
        updateState({
          status: 'error',
          errorMessage: msg.message || 'モデルの読み込みに失敗しました',
          phaseLabel: '読込エラー（Tesseractで代替中）',
        });
      }
    }
  });

  worker.addEventListener('error', err => {
    for (const [, p] of pendingRequests) {
      p.reject(new Error(err.message || 'ワーカーエラー'));
    }
    pendingRequests.clear();
    loadedTierInWorker = null;
    updateState({
      status: 'error',
      errorMessage: '推論ワーカーの起動に失敗しました',
      phaseLabel: 'Tesseractで代替中',
    });
  });

  trocrWorker = worker;
  return worker;
}

export function setHwModelTier(tier: HwModelTier): void {
  if (enginePrefs.tier === tier) return;
  enginePrefs = { ...enginePrefs, tier };
  saveHwEnginePrefs(enginePrefs);
  updateState({
    tier,
    status: loadedTierInWorker === tier ? 'ready' : 'idle',
    progress: loadedTierInWorker === tier ? 100 : 0,
    phaseLabel:
      loadedTierInWorker === tier
        ? engineState.device === 'webgpu'
          ? '準備完了 (WebGPU)'
          : '準備完了 (WASM)'
        : enginePrefs.cachedTiers[tier]
        ? 'キャッシュ済'
        : '未取得',
    errorMessage: null,
  });
}

export function startHwModelDownload(tier?: HwModelTier): void {
  const targetTier = tier ?? enginePrefs.tier;
  enginePrefs = { ...enginePrefs, tier: targetTier };
  saveHwEnginePrefs(enginePrefs);
  if (loadedTierInWorker === targetTier && engineState.status === 'ready') return;

  updateState({
    status: 'downloading',
    tier: targetTier,
    progress: 1,
    loadedBytes: 0,
    totalBytes: 0,
    phaseLabel: '接続中...',
    errorMessage: null,
  });
  const worker = ensureWorker();
  worker.postMessage({ type: 'load', tier: targetTier });
}

export function cancelHwModelDownload(): void {
  if (!trocrWorker) return;
  if (engineState.status !== 'downloading' && engineState.status !== 'initializing') return;
  for (const [, p] of pendingRequests) {
    p.reject(new Error('ダウンロードをキャンセルしました'));
  }
  pendingRequests.clear();
  trocrWorker.terminate();
  trocrWorker = null;
  loadedTierInWorker = null;
  updateState({
    status: 'idle',
    progress: 0,
    loadedBytes: 0,
    totalBytes: 0,
    phaseLabel: enginePrefs.cachedTiers[enginePrefs.tier] ? 'キャッシュ済' : '未取得',
    errorMessage: null,
  });
}

// Lazy Tesseract.js WASM worker for instant pre-download recognition & cross-checking
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let tesseractWorkerPromise: Promise<any> | null = null;

async function recognizeLinesWithTesseract(imageDataUrls: string[]): Promise<string[]> {
  if (!tesseractWorkerPromise) {
    tesseractWorkerPromise = (async () => {
      const mod = await import('tesseract.js');
      const worker = await mod.createWorker('eng');
      await worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'- ",
      });
      return worker;
    })().catch(err => {
      tesseractWorkerPromise = null;
      throw err;
    });
  }
  const worker = await tesseractWorkerPromise;
  const results: string[] = [];
  for (const url of imageDataUrls) {
    const out = await worker.recognize(url);
    results.push(sanitizeOcrText(out?.data?.text || ''));
  }
  return results;
}

function recognizeLinesWithTrocr(imageDataUrls: string[], tier: HwModelTier): Promise<string[]> {
  const worker = ensureWorker();
  const requestId = nextRequestId++;
  return new Promise<string[]>((resolve, reject) => {
    pendingRequests.set(requestId, { resolve, reject });
    worker.postMessage({ type: 'recognize', requestId, tier, imageDataUrls });
  });
}

// Memoized result cache (strokeHash + engineTier)
const resultCache = new Map<string, HwRecognitionResult>();
const MAX_CACHE_ENTRIES = 120;
let latestCallSerial = 0;

export interface RecognizeHandwritingOptions {
  strokes: HandwritingStroke[];
  rowCount: number;
  rowHeight: number;
  /** Full vocabulary pools (NEVER pass the active quiz answer!) */
  vocab: {
    words?: WordItem[];
    idioms?: WordItem[];
    syntaxItems?: WordItem[];
    grammarItems?: GrammarSentenceItem[];
  };
  onPhase?: (phase: 'preprocessing' | 'recognizing' | 'rescoring') => void;
}

export async function recognizeHandwriting(
  options: RecognizeHandwritingOptions
): Promise<HwRecognitionResult | null> {
  const mySerial = ++latestCallSerial;
  const startedAt = performance.now();
  const { strokes, rowCount, rowHeight, vocab, onPhase } = options;

  const strokeHash = computeStrokesHash(strokes, rowCount, rowHeight);
  const preferTrocr = loadedTierInWorker === enginePrefs.tier && engineState.status === 'ready';
  const activeEngineKey = preferTrocr ? `trocr-${enginePrefs.tier}` : 'tesseract';
  const cacheKey = `${strokeHash}:${activeEngineKey}`;

  const cached = resultCache.get(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true, elapsedMs: 0 };
  }

  onPhase?.('preprocessing');
  const lines = preprocessHandwritingLines(strokes, rowCount, rowHeight);
  if (lines.length === 0) {
    return {
      text: '',
      rawText: '',
      confidence: 0,
      engine: preferTrocr ? (`trocr-${enginePrefs.tier}` as HwActiveEngine) : 'tesseract',
      wasSnapped: false,
      lines: [],
      candidates: [],
      strokeHash,
      elapsedMs: Math.round(performance.now() - startedAt),
    };
  }

  const imageUrls = lines.map(l => l.imageDataUrl);
  onPhase?.('recognizing');

  let primaryTexts: string[] = [];
  let secondaryTexts: string[] = [];
  let usedEngine: HwActiveEngine = 'tesseract';

  if (preferTrocr) {
    try {
      primaryTexts = await recognizeLinesWithTrocr(imageUrls, enginePrefs.tier);
      usedEngine = enginePrefs.tier === 'base' ? 'trocr-base' : 'trocr-small';
      // Cross-check empty or suspiciously short outputs with Tesseract
      const needsCrossCheck = primaryTexts.some(t => sanitizeOcrText(t).length < 2);
      if (needsCrossCheck && enginePrefs.allowTesseractFallback) {
        try {
          secondaryTexts = await recognizeLinesWithTesseract(imageUrls);
        } catch {
          // Ignore cross-check failure
        }
      }
    } catch {
      // Fallback to Tesseract WASM cleanly if TrOCR errors out
      primaryTexts = await recognizeLinesWithTesseract(imageUrls);
      usedEngine = 'tesseract';
    }
  } else {
    primaryTexts = await recognizeLinesWithTesseract(imageUrls);
    usedEngine = 'tesseract';
  }

  // Superseded by a newer write/click
  if (mySerial !== latestCallSerial) return null;

  onPhase?.('rescoring');
  const vocabIndex = getOrBuildVocabIndex(vocab);

  const lineResults: HwLineResult[] = lines.map((line, i) => {
    const rawFromEngine = sanitizeOcrText(primaryTexts[i] || '');
    const secondary = sanitizeOcrText(secondaryTexts[i] || '');
    const caseAdjusted = applyGeometryCaseCorrection(rawFromEngine, line.geometry);
    const rescored = rescoreLineWithVocab({
      rawText: caseAdjusted || secondary,
      secondaryText: secondary && secondary !== caseAdjusted ? secondary : undefined,
      index: vocabIndex,
      geometry: line.geometry,
    });
    return {
      rowIndex: line.rowIndex,
      rawText: rawFromEngine || secondary,
      correctedText: rescored.text,
      confidence: rescored.confidence,
      engine: usedEngine,
      candidates: rescored.candidates,
    };
  });

  const combinedRaw = lineResults.map(l => l.rawText).filter(Boolean).join(' ').trim();
  const combinedCorrected = lineResults.map(l => l.correctedText).filter(Boolean).join(' ').trim();
  const avgConfidence =
    lineResults.length > 0
      ? Math.round(
          (lineResults.reduce((acc, l) => acc + l.confidence, 0) / lineResults.length) * 100
        ) / 100
      : 0;

  // Build combined alternative candidates (for single-line directly, for multi-line mix top variants)
  const combinedCandidates: HwCandidate[] = [];
  if (lineResults.length === 1) {
    combinedCandidates.push(...lineResults[0].candidates);
  } else if (lineResults.length > 1) {
    combinedCandidates.push({ text: combinedCorrected, score: avgConfidence, source: 'vocab' });
    if (combinedRaw && combinedRaw.toLowerCase() !== combinedCorrected.toLowerCase()) {
      combinedCandidates.push({ text: combinedRaw, score: Math.max(0.4, avgConfidence - 0.12), source: 'raw' });
    }
  }

  const finalResult: HwRecognitionResult = {
    text: combinedCorrected,
    rawText: combinedRaw,
    confidence: avgConfidence,
    engine: usedEngine,
    wasSnapped: combinedCorrected.toLowerCase() !== combinedRaw.toLowerCase(),
    lines: lineResults,
    candidates: combinedCandidates.slice(0, 3),
    strokeHash,
    elapsedMs: Math.round(performance.now() - startedAt),
  };

  if (resultCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = resultCache.keys().next().value;
    if (oldestKey) resultCache.delete(oldestKey);
  }
  resultCache.set(cacheKey, finalResult);

  return finalResult;
}
