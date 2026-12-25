import { HandwritingStroke } from './handwritingStorage';

export const RECOGNIZE_DEBOUNCE_MS = 0;
export const MAX_RECOGNITION_SIDE_PX = 448;
export const COMPACT_WORD_MAX_SIDE_PX = 288;
export const RECOGNITION_JPEG_QUALITY = 0.7;

export type HandwritingRecognitionStatus =
  | 'idle'
  | 'waiting'
  | 'recognizing'
  | 'done'
  | 'error';

export const RECOGNITION_STATUS_LABEL: Record<HandwritingRecognitionStatus, string> = {
  idle: '待機中',
  waiting: '認識開始...',
  recognizing: '認識中...',
  done: '完了',
  error: 'エラー',
};

export interface HandwritingRecognitionResult {
  recognizedWord: string;
  /** Confidence score normalized to 0..1 */
  confidence: number;
  /** Up to 3 alternative candidates */
  candidates: string[];
}

export interface PreprocessedHandwritingImage {
  base64: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  signature: string;
}

// Reusable offscreen canvas to avoid repeated allocations on rapid strokes
let reusableCanvas: HTMLCanvasElement | null = null;
function getReusableCanvas(width: number, height: number): HTMLCanvasElement {
  if (!reusableCanvas) {
    reusableCanvas = document.createElement('canvas');
  }
  reusableCanvas.width = width;
  reusableCanvas.height = height;
  return reusableCanvas;
}

// Tiny in-memory LRU cache for identical stroke signatures (0ms repeat/undo-redo lookups)
const MAX_CACHE_ENTRIES = 32;
const recognitionCache = new Map<string, HandwritingRecognitionResult>();

function getCachedResult(signature: string): HandwritingRecognitionResult | null {
  const hit = recognitionCache.get(signature);
  if (!hit) return null;
  recognitionCache.delete(signature);
  recognitionCache.set(signature, hit);
  return hit;
}

function setCachedResult(signature: string, result: HandwritingRecognitionResult): void {
  if (recognitionCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = recognitionCache.keys().next().value;
    if (oldestKey !== undefined) {
      recognitionCache.delete(oldestKey);
    }
  }
  recognitionCache.set(signature, result);
}

// Warm up browser->server keep-alive socket once per session (zero Gemini API cost)
let prewarmedOnce = false;
export function prewarmHandwritingEndpoint(): void {
  if (prewarmedOnce) return;
  prewarmedOnce = true;
  fetch('/api/handwriting/health', { method: 'GET', cache: 'no-store' }).catch(() => {
    // Allow retry next mount if offline at boot
    prewarmedOnce = false;
  });
}

/** Filter out highlighter markers when non-marker strokes exist so OCR focuses on actual letters. */
export function getRecognitionStrokes(strokes: HandwritingStroke[]): HandwritingStroke[] {
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length > 0) return inkStrokes;
  return strokes.filter(s => s.points.length > 0);
}

export function buildStrokeSignature(strokes: HandwritingStroke[]): string {
  const targetStrokes = getRecognitionStrokes(strokes);
  if (targetStrokes.length === 0) return '';
  let ptsCount = 0;
  const parts: string[] = [];
  for (const s of targetStrokes) {
    ptsCount += s.points.length;
    const first = s.points[0];
    const last = s.points[s.points.length - 1];
    parts.push(
      `${s.id}:${Math.round(first.x)}_${Math.round(first.y)}-${Math.round(last.x)}_${Math.round(last.y)}`
    );
  }
  return `${targetStrokes.length}|${ptsCount}|${parts.join(',')}`;
}

export function isAbortLikeError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') {
    return true;
  }
  return false;
}

function isTransientNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === 'TypeError' ||
    msg.includes('load failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed')
  );
}

/**
 * Ultra-fast bounding-box detection & JPEG preprocessing directly from vector strokes:
 * - Skips 4-line ruling, dashed guides, ghost text, and dark-mode colors completely
 * - Detects tight bounding box in < 0.1ms (no getImageData scan)
 * - Uses 384px cap for single-line short words (and 512px for wider/taller multi-line text)
 * - Encodes crisp black-on-white JPEG (quality 0.75) on a reused offscreen canvas
 */
export function preprocessHandwritingToJpeg(
  strokes: HandwritingStroke[]
): PreprocessedHandwritingImage | null {
  const targetStrokes = getRecognitionStrokes(strokes);
  if (targetStrokes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxStrokeWidth = 2;

  for (const stroke of targetStrokes) {
    if (stroke.width > maxStrokeWidth) maxStrokeWidth = stroke.width;
    for (const pt of stroke.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  const rawW = Math.max(1, maxX - minX);
  const rawH = Math.max(1, maxY - minY);
  const pad = Math.max(12, maxStrokeWidth * 2.2, Math.min(rawW, rawH) * 0.16);

  const paddedW = rawW + pad * 2;
  const paddedH = rawH + pad * 2;

  // Use 384px for compact single-line words (~2x fewer pixels/vision tokens) and 512px for tall/long text
  const aspect = paddedW / Math.max(1, paddedH);
  const adaptiveMaxSide =
    paddedH > 150 || paddedW > 520 || aspect < 1.25
      ? MAX_RECOGNITION_SIDE_PX
      : COMPACT_WORD_MAX_SIDE_PX;

  const maxDim = Math.max(paddedW, paddedH);
  let scale = 1;
  if (maxDim > adaptiveMaxSide) {
    scale = adaptiveMaxSide / maxDim;
  } else if (maxDim < 68) {
    scale = 68 / maxDim;
  }

  const outW = Math.max(48, Math.min(MAX_RECOGNITION_SIDE_PX, Math.ceil(paddedW * scale)));
  const outH = Math.max(48, Math.min(MAX_RECOGNITION_SIDE_PX, Math.ceil(paddedH * scale)));

  const canvas = getReusableCanvas(outW, outH);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);

  const contentW = rawW * scale;
  const contentH = rawH * scale;
  const offsetX = (outW - contentW) / 2 - minX * scale;
  const offsetY = (outH - contentH) / 2 - minY * scale;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#111111';
  ctx.fillStyle = '#111111';

  for (const stroke of targetStrokes) {
    const pts = stroke.points;
    const drawW = Math.max(2.0, Math.min(9, stroke.width * scale * 1.15));
    ctx.lineWidth = drawW;

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x * scale + offsetX, pts[0].y * scale + offsetY, drawW * 0.52, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(pts[0].x * scale + offsetX, pts[0].y * scale + offsetY);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = ((pts[i].x + pts[i + 1].x) / 2) * scale + offsetX;
      const my = ((pts[i].y + pts[i + 1].y) / 2) * scale + offsetY;
      ctx.quadraticCurveTo(pts[i].x * scale + offsetX, pts[i].y * scale + offsetY, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x * scale + offsetX, last.y * scale + offsetY);
    ctx.stroke();
  }

  const dataUrl = canvas.toDataURL('image/jpeg', RECOGNITION_JPEG_QUALITY);
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  if (!base64) return null;

  return {
    base64,
    mimeType: 'image/jpeg',
    width: outW,
    height: outH,
    signature: buildStrokeSignature(targetStrokes),
  };
}

function sleepWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export interface HandwritingTrainingPayload {
  examples: Array<{
    label: string;
    imageBase64: string;
    mimeType: 'image/jpeg';
  }>;
  corrections: Array<{
    from: string;
    to: string;
  }>;
  version: string;
}

function buildVersionedCacheKey(signature: string, trainingVersion?: string): string {
  return trainingVersion ? `${trainingVersion}::${signature}` : `0::${signature}`;
}

export async function requestHandwritingRecognition(
  image: PreprocessedHandwritingImage,
  signal: AbortSignal,
  training?: HandwritingTrainingPayload | null
): Promise<HandwritingRecognitionResult> {
  const cacheKey = image.signature
    ? buildVersionedCacheKey(image.signature, training?.version)
    : '';
  if (cacheKey) {
    const cached = getCachedResult(cacheKey);
    if (cached) return cached;
  }

  const bodyObj: Record<string, unknown> = {
    imageBase64: image.base64,
    mimeType: image.mimeType,
  };
  if (training && training.examples.length > 0) {
    bodyObj.examples = training.examples;
  }
  if (training && training.corrections.length > 0) {
    bodyObj.corrections = training.corrections;
  }
  const payload = JSON.stringify(bodyObj);

  let lastErr: unknown;
  // Automatic 1x fast retry on transient Safari "Load failed" / proxy drops when not aborted
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch('/api/handwriting/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        cache: 'no-store',
        signal,
      });

      if (!response.ok) {
        let message = '文字認識に失敗しました。';
        try {
          const errData = (await response.json()) as { error?: string };
          if (typeof errData?.error === 'string' && errData.error.trim()) {
            message = errData.error.trim();
          }
        } catch {
          // ignore json parse error
        }
        throw new Error(message);
      }

      const data = (await response.json()) as Partial<HandwritingRecognitionResult>;
      const recognizedWord =
        typeof data.recognizedWord === 'string' ? data.recognizedWord.trim() : '';
      let confidence =
        typeof data.confidence === 'number' && Number.isFinite(data.confidence)
          ? data.confidence
          : 0;
      if (confidence > 1 && confidence <= 100) confidence = confidence / 100;
      confidence = Math.max(0, Math.min(1, confidence));
      const candidates = Array.isArray(data.candidates)
        ? data.candidates
            .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
            .slice(0, 3)
        : [];

      const normalized: HandwritingRecognitionResult = {
        recognizedWord,
        confidence,
        candidates,
      };
      if (cacheKey) {
        setCachedResult(cacheKey, normalized);
      }
      return normalized;
    } catch (err: unknown) {
      if (isAbortLikeError(err, signal)) {
        throw new DOMException('Aborted', 'AbortError');
      }
      lastErr = err;
      if (attempt === 0 && isTransientNetworkError(err)) {
        await sleepWithAbort(120, signal);
        continue;
      }
      break;
    }
  }

  if (isTransientNetworkError(lastErr)) {
    throw new Error('通信が一時的に切断されました。「再試行」を押してください。');
  }
  throw lastErr instanceof Error ? lastErr : new Error('文字認識に失敗しました。');
}

export function getCachedHandwritingRecognition(
  strokes: HandwritingStroke[],
  trainingVersion?: string
): HandwritingRecognitionResult | null {
  const sig = buildStrokeSignature(strokes);
  if (!sig) return null;
  return getCachedResult(buildVersionedCacheKey(sig, trainingVersion));
}

export function normalizeRecognizedText(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
    .replace(/[‐‑‒–—―−ー]/g, '-')
    .replace(/[’‘`´]/g, "'")
    .replace(/^[.,!?;:"'“”‘’()[\]{}<>~〜～・\s]+/, '')
    .replace(/[.,!?;:"'“”‘’()[\]{}<>~〜～・\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactLettersKey(text: string): string {
  return normalizeRecognizedText(text).replace(/[\s\-_'"’‘]/g, '');
}

/**
 * Compares the literally recognized handwriting text against the target word/phrase.
 * Normalizes width/case/apostrophes/dashes/edge punctuation and ignores stray OCR spaces/hyphens
 * (e.g. "a chieve" === "achieve", "well known" === "well-known"), while strictly keeping letter checks
 * so genuine misspellings (e.g. "achive" !== "achieve") are NOT falsely marked correct.
 */
export function isHandwritingAnswerMatch(recognized: string, targetRaw: string): boolean {
  const actual = normalizeRecognizedText(recognized);
  if (!actual) return false;
  const actualCompact = compactLettersKey(actual);
  if (!actualCompact) return false;

  const cleanedTarget = targetRaw
    .normalize('NFKC')
    .replace(/[～〜~]/g, ' ')
    .trim();

  const variantSet = new Set<string>();
  const addVariant = (v: string) => {
    const n = normalizeRecognizedText(v);
    if (n) variantSet.add(n);
  };

  addVariant(cleanedTarget);
  addVariant(cleanedTarget.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' '));
  if (cleanedTarget.includes('/')) {
    for (const part of cleanedTarget.split('/')) {
      addVariant(part);
      addVariant(part.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' '));
    }
  }

  for (const expected of variantSet) {
    if (actual === expected) return true;
    if (actualCompact === compactLettersKey(expected)) return true;
  }
  return false;
}
