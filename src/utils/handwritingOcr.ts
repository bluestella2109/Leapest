/**
 * On-Device Tesseract.js v7 WASM OCR Bridge (zero cloud AI, zero dictionary replacement).
 *
 * Strategy:
 *   1. Lazy singleton worker initialized on first recognition call only.
 *   2. Runs full-line OCR on the slant-corrected, high-contrast binary render.
 *   3. When full-line confidence is low (< 62) or glyph count deviates sharply from
 *      the stroke-geometry segmentation count, falls back to per-character SINGLE_CHAR OCR
 *      on each segmented character crop (preserving i/j dots and t/f crossbars).
 *   4. Applies only the tiny bounded English bigram transition tie-breaker (±0.045 max)
 *      — never replaces written characters with dictionary words.
 */
import { createWorker, PSM, type Worker } from 'tesseract.js';
import { HandwritingStroke, RulingRowGeometry } from './handwritingStorage';
import {
  SegmentationResult,
  SegmentedCharBox,
  renderStrokesForOcr,
  segmentHandwriting,
} from './handwritingSegmentation';
import { scoreEnglishCharTransition } from './handwritingBigram';

export type OcrWorkerStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface OnDeviceOcrResult {
  text: string;
  confidence: number; // 0..100
  usedCharFallback: boolean;
  segmentation: SegmentationResult;
  durationMs: number;
}

type StatusListener = (status: OcrWorkerStatus, progress: number) => void;

let workerPromise: Promise<Worker> | null = null;
let workerStatus: OcrWorkerStatus = 'idle';
let workerProgress = 0;
const listeners = new Set<StatusListener>();

function emitStatus(status: OcrWorkerStatus, progress: number) {
  workerStatus = status;
  workerProgress = progress;
  for (const fn of listeners) fn(status, progress);
}

export function subscribeOcrStatus(listener: StatusListener): () => void {
  listeners.add(listener);
  listener(workerStatus, workerProgress);
  return () => {
    listeners.delete(listener);
  };
}

export function getOcrWorkerStatus(): { status: OcrWorkerStatus; progress: number } {
  return { status: workerStatus, progress: workerProgress };
}

async function getOrCreateWorker(): Promise<Worker> {
  if (workerPromise) return workerPromise;

  emitStatus('loading', 0.05);
  workerPromise = (async () => {
    try {
      const worker = await createWorker('eng', 1, {
        logger: msg => {
          if (msg.status === 'loading tesseract core' || msg.status === 'initializing tesseract') {
            emitStatus('loading', Math.max(0.1, (msg.progress || 0) * 0.45));
          } else if (msg.status === 'loading language traineddata') {
            emitStatus('loading', 0.45 + (msg.progress || 0) * 0.45);
          } else if (msg.status === 'initializing api') {
            emitStatus('loading', 0.92);
          }
        },
      });
      await worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'- ",
        preserve_interword_spaces: '1',
      });
      emitStatus('ready', 1);
      return worker;
    } catch (err) {
      workerPromise = null;
      emitStatus('error', 0);
      throw err;
    }
  })();

  return workerPromise;
}

let preloadScheduled = false;

/**
 * Schedules a non-blocking background warm-up of the on-device Tesseract.js WASM worker
 * when entering handwriting-enabled screens, so the first OCR check feels instant.
 */
export function preloadHandwritingOcrWorker(): void {
  if (typeof window === 'undefined' || workerPromise || workerStatus === 'ready' || preloadScheduled) {
    return;
  }
  preloadScheduled = true;
  const run = () => {
    void getOrCreateWorker().catch(() => {
      // Allow manual retry later if preload fails (e.g. temporary offline)
      preloadScheduled = false;
    });
  };
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(run, { timeout: 1500 });
  } else {
    window.setTimeout(run, 650);
  }
}

function cleanOcrText(raw: string, allowPunctuation: boolean): string {
  const cleaned = raw
    .replace(/\r?\n/g, ' ')
    .replace(allowPunctuation ? /[^A-Za-z\s'-]/g : /[^A-Za-z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

/**
 * Minor bigram-assisted disambiguation between two close single-char readings (zero dictionary).
 */
function pickBestCharCandidate(
  prevPrev: string | null,
  prev: string | null,
  candidates: Array<{ text: string; conf: number }>,
  isWordStart: boolean
): string {
  if (candidates.length === 0) return '';
  if (candidates.length === 1) return candidates[0].text;

  let best = candidates[0].text;
  let bestScore = -Infinity;
  for (const cand of candidates) {
    const ch = cand.text[0];
    if (!ch) continue;
    const base = cand.conf / 100;
    const tie = scoreEnglishCharTransition(prevPrev, prev, ch, isWordStart);
    const total = base + tie;
    if (total > bestScore) {
      bestScore = total;
      best = ch;
    }
  }
  return best;
}

async function recognizeSingleCharCrop(
  worker: Worker,
  box: SegmentedCharBox,
  prevPrev: string | null,
  prev: string | null,
  isWordStart: boolean,
  allowPunctuation: boolean
): Promise<{ ch: string; conf: number }> {
  const dataUrl = renderStrokesForOcr(box.deskewedStrokes, box.deskewedBounds, 96, 20);
  if (!dataUrl) return { ch: '', conf: 0 };

  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_CHAR,
    tessedit_char_whitelist: allowPunctuation
      ? "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'-"
      : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  });

  const { data } = await worker.recognize(dataUrl);
  const raw = cleanOcrText(data.text || '', allowPunctuation);
  const topCh = raw.charAt(0);
  const conf = Number.isFinite(data.confidence) ? data.confidence : 0;

  if (!topCh) return { ch: '', conf: 0 };

  // Narrow-stroke + dot heuristic only breaks near-tie between i/l/I
  const candidates: Array<{ text: string; conf: number }> = [{ text: topCh, conf }];
  if (box.hasDot && (topCh === 'l' || topCh === 'I' || topCh === 't' || topCh === 'f')) {
    candidates.push({ text: 'i', conf: conf + 6 });
  } else if (!box.hasDot && !box.hasCrossbar && box.regime === 'narrow' && topCh === 'i') {
    candidates.push({ text: 'l', conf: conf + 2 });
  }

  const chosen = pickBestCharCandidate(prevPrev, prev, candidates, isWordStart);
  return { ch: chosen, conf };
}

/**
 * Main entry point: runs segmentation v3 followed by on-device Tesseract.js WASM OCR.
 */
export async function recognizeHandwritingOnDevice(
  strokes: HandwritingStroke[],
  rows: RulingRowGeometry[],
  options: { allowPunctuation?: boolean } = {}
): Promise<OnDeviceOcrResult> {
  const startedAt = performance.now();
  const allowPunctuation = options.allowPunctuation ?? true;
  const segmentation = segmentHandwriting(strokes, rows);

  if (!segmentation.hasStrokes) {
    return {
      text: '',
      confidence: 0,
      usedCharFallback: false,
      segmentation,
      durationMs: Math.round(performance.now() - startedAt),
    };
  }

  const worker = await getOrCreateWorker();
  const lineTexts: string[] = [];
  let confSum = 0;
  let confCount = 0;
  let usedCharFallback = false;

  for (const rowSeg of segmentation.rows) {
    if (rowSeg.chars.length === 0) continue;

    // 1. Full-line OCR on slant-corrected, high-contrast line image
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      tessedit_char_whitelist: allowPunctuation
        ? "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'- "
        : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ',
    });

    const lineUrl = renderStrokesForOcr(
      rowSeg.deskewedAllStrokes,
      rowSeg.lineDeskewedBounds,
      120,
      26
    );

    let fullText = '';
    let fullConf = 0;
    if (lineUrl) {
      const { data } = await worker.recognize(lineUrl);
      fullText = cleanOcrText(data.text || '', allowPunctuation);
      fullConf = Number.isFinite(data.confidence) ? data.confidence : 0;
    }

    const fullCompactLen = fullText.replace(/\s+/g, '').length;
    const segLen = rowSeg.chars.length;
    const shouldFallback =
      !fullText ||
      fullConf < 60 ||
      (segLen >= 2 && Math.abs(fullCompactLen - segLen) >= Math.max(2, Math.ceil(segLen * 0.45)));

    if (!shouldFallback) {
      lineTexts.push(fullText);
      confSum += fullConf;
      confCount++;
      continue;
    }

    // 2. Hybrid fallback: per-character OCR using our aspect-ratio + intersection segmented boxes
    usedCharFallback = true;
    let built = '';
    let rowCharConf = 0;
    let rowCharCount = 0;

    for (let i = 0; i < rowSeg.chars.length; i++) {
      const box = rowSeg.chars[i];
      if (i > 0) {
        const prevBox = rowSeg.chars[i - 1];
        const gap = box.deskewedBounds.minX - prevBox.deskewedBounds.maxX;
        if (gap > Math.max(18, rowSeg.refCharWidth * 0.92)) {
          built += ' ';
        }
      }
      const isWordStart = built.length === 0 || built.endsWith(' ');
      const prev = isWordStart ? null : built[built.length - 1] ?? null;
      const prevPrev =
        isWordStart || built.length < 2 || built[built.length - 2] === ' '
          ? null
          : built[built.length - 2] ?? null;

      const res = await recognizeSingleCharCrop(
        worker,
        box,
        prevPrev,
        prev,
        isWordStart,
        allowPunctuation
      );
      if (res.ch) {
        built += res.ch;
        rowCharConf += res.conf;
        rowCharCount++;
      }
    }

    const charText = built.trim();
    const avgCharConf = rowCharCount > 0 ? rowCharConf / rowCharCount : 0;

    if (charText && (!fullText || avgCharConf >= fullConf - 6)) {
      lineTexts.push(charText);
      confSum += avgCharConf;
      confCount++;
    } else if (fullText) {
      lineTexts.push(fullText);
      confSum += fullConf;
      confCount++;
    }
  }

  return {
    text: lineTexts.join(' ').replace(/\s+/g, ' ').trim(),
    confidence: confCount > 0 ? Math.round(confSum / confCount) : 0,
    usedCharFallback,
    segmentation,
    durationMs: Math.round(performance.now() - startedAt),
  };
}

/**
 * Compares recognized text with expected target word/phrase (case-insensitive normalization
 * with gentle exact-case distinction). Zero dictionary replacement.
 */
export function evaluateRecognizedText(recognizedText: string, expectedWord: string): {
  isExact: boolean;
  isClose: boolean;
  normalizedActual: string;
  normalizedExpected: string;
} {
  const norm = (s: string) =>
    s
      .replace(/[～〜~]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const a = norm(recognizedText);
  const e = norm(expectedWord);
  if (!a || !e) {
    return { isExact: false, isClose: false, normalizedActual: a, normalizedExpected: e };
  }
  if (a === e) {
    return { isExact: true, isClose: false, normalizedActual: a, normalizedExpected: e };
  }

  // Strip spaces/hyphens only for forgiving closeness check (still strict on actual letters)
  const ac = a.replace(/[\s'-]/g, '');
  const ec = e.replace(/[\s'-]/g, '');
  return {
    isExact: ac === ec && ec.length >= 2,
    isClose: false,
    normalizedActual: a,
    normalizedExpected: e,
  };
}
