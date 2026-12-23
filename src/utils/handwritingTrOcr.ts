/**
 * In-browser Handwriting-Specialist Transformer OCR powered by TrOCR
 * (`Xenova/trocr-small-handwritten` via `@huggingface/transformers` ONNX Runtime).
 *
 * Key design choices tailored for Leapest's 4-line English notebook:
 *   - Lazy-loaded on demand (zero impact on initial bundle size / startup time).
 *   - Cached persistently in browser Cache API / IndexedDB after first download.
 *   - Prefers WebGPU acceleration when available, with safe automatic WASM fallback.
 *   - Quantized (`q8`) weights tried first with safe fallback to `fp32`.
 *   - Renders PURE black ink on crisp white (NO 4-line ruling lines — IAM dataset
 *     has no rulings, so grid lines hurt TrOCR accuracy) and splits multi-row input
 *     into single-line crops since TrOCR is a single-line sequence model.
 *   - Post-corrects ambiguous same-shape letter case (`c/C`, `o/O`, `s/S`, `p/P`, etc.)
 *     using Leapest's real measured 4-line ruling coordinates (`normTop` / `normBot`).
 */
import type { HandwritingStroke } from './handwritingStorage';
import type { RulingRowGeometry } from './handwritingRecognizer';
import { applyDeskewToStrokes, estimateRowDeskew } from './handwritingPreprocess';
import { SAME_SHAPE_CASE_PAIRS } from './handwritingCaseSpecialist';

export const TROCR_MODEL_ID = 'Xenova/trocr-small-handwritten';

export type TrOcrDevice = 'webgpu' | 'wasm';
export type TrOcrDtype = 'q8' | 'fp32';

export interface TrOcrCaseCorrection {
  index: number;
  from: string;
  to: string;
  reason: string;
}

export interface TrOcrResult {
  text: string;
  rawText: string;
  confidence: number; // Calibrated heuristic 0..1 (TrOCR greedy decode does not return per-char probs)
  durationMs: number;
  engine: 'trocr';
  modelId: string;
  deviceUsed: TrOcrDevice;
  dtypeUsed: TrOcrDtype;
  lineCount: number;
  caseCorrections: TrOcrCaseCorrection[];
  usedFallbackDevice: boolean;
}

export interface TrOcrLocalCharHint {
  char: string;
  normTop?: number;
  normBot?: number;
  minY: number;
  maxY: number;
  confidence: number;
}

export interface TrOcrOptions {
  mode?: 'single_char' | 'text';
  rows?: RulingRowGeometry[];
  allowPunctuation?: boolean;
  preferWebGpu?: boolean;
  localChars?: TrOcrLocalCharHint[];
  onProgress?: (label: string, progress: number) => void;
}

type ImageToTextRunner = (
  input: string,
  options?: Record<string, unknown>
) => Promise<Array<{ generated_text?: string }> | { generated_text?: string }>;

interface LoadedPipelineState {
  runner: ImageToTextRunner;
  device: TrOcrDevice;
  dtype: TrOcrDtype;
  usedFallbackDevice: boolean;
}

let cachedPromise: Promise<LoadedPipelineState> | null = null;
let loadedState: LoadedPipelineState | null = null;

function hasWebGpuSupport(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator && Boolean((navigator as { gpu?: unknown }).gpu);
}

function mapProgressLabel(status?: string, file?: string): string {
  const shortFile = file ? file.split('/').pop() || '' : '';
  switch (status) {
    case 'initiate':
    case 'download':
      return shortFile.includes('encoder')
        ? 'TrOCR画像モデル読込中...'
        : shortFile.includes('decoder')
        ? 'TrOCR文章モデル読込中...'
        : 'TrOCRモデル取得中...';
    case 'progress':
      return shortFile.includes('encoder')
        ? 'TrOCR画像モデル取得中...'
        : shortFile.includes('decoder')
        ? 'TrOCR文章モデル取得中...'
        : 'TrOCRダウンロード中...';
    case 'done':
      return 'TrOCR展開中...';
    case 'ready':
      return 'TrOCR準備完了';
    default:
      return 'TrOCR初期化中...';
  }
}

async function tryCreatePipeline(
  device: TrOcrDevice,
  dtype: TrOcrDtype,
  onProgress?: (label: string, progress: number) => void
): Promise<ImageToTextRunner> {
  const transformers = await import('@huggingface/transformers');
  // Configure browser-safe caching (no local server model directory needed)
  transformers.env.allowLocalModels = false;
  transformers.env.useBrowserCache = true;

  const pipe = await transformers.pipeline('image-to-text', TROCR_MODEL_ID, {
    device,
    dtype,
    progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
      if (!onProgress) return;
      const pct =
        typeof info?.progress === 'number' && Number.isFinite(info.progress)
          ? Math.max(0, Math.min(100, Math.round(info.progress)))
          : 0;
      onProgress(mapProgressLabel(info?.status, info?.file), pct);
    },
  });

  return pipe as unknown as ImageToTextRunner;
}

async function getOrCreateTrOcrPipeline(
  preferWebGpu: boolean,
  onProgress?: (label: string, progress: number) => void
): Promise<LoadedPipelineState> {
  if (loadedState) return loadedState;
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async (): Promise<LoadedPipelineState> => {
    const canWebGpu = preferWebGpu && hasWebGpuSupport();
    const attempts: Array<{ device: TrOcrDevice; dtype: TrOcrDtype; fallback: boolean }> = canWebGpu
      ? [
          { device: 'webgpu', dtype: 'q8', fallback: false },
          { device: 'wasm', dtype: 'q8', fallback: true },
          { device: 'wasm', dtype: 'fp32', fallback: true },
        ]
      : [
          { device: 'wasm', dtype: 'q8', fallback: false },
          { device: 'wasm', dtype: 'fp32', fallback: false },
        ];

    let lastErr: unknown = null;
    for (const attempt of attempts) {
      try {
        onProgress?.(
          attempt.device === 'webgpu'
            ? 'TrOCR準備中（WebGPU）...'
            : `TrOCR準備中（WASM/${attempt.dtype.toUpperCase()}）...`,
          0
        );
        const runner = await tryCreatePipeline(attempt.device, attempt.dtype, onProgress);
        const state: LoadedPipelineState = {
          runner,
          device: attempt.device,
          dtype: attempt.dtype,
          usedFallbackDevice: attempt.fallback,
        };
        loadedState = state;
        return state;
      } catch (err) {
        lastErr = err;
      }
    }

    cachedPromise = null;
    throw lastErr instanceof Error
      ? lastErr
      : new Error('TrOCRモデルの読み込みに失敗しました');
  })();

  return cachedPromise;
}

export function isTrOcrReady(): boolean {
  return Boolean(loadedState);
}

export function getTrOcrLoadedMeta(): {
  ready: boolean;
  device: TrOcrDevice | null;
  dtype: TrOcrDtype | null;
} {
  return {
    ready: Boolean(loadedState),
    device: loadedState?.device ?? null,
    dtype: loadedState?.dtype ?? null,
  };
}

/**
 * Splits strokes into ordered single-line buckets matching active 4-line rows.
 * TrOCR expects a single line of handwritten text per image.
 */
function groupStrokesIntoLines(
  inkStrokes: HandwritingStroke[],
  rows?: RulingRowGeometry[]
): HandwritingStroke[][] {
  if (!rows || rows.length < 2) return [inkStrokes];

  const buckets = new Map<number, HandwritingStroke[]>();
  for (const s of inkStrokes) {
    let sumY = 0;
    for (const p of s.points) sumY += p.y;
    const cy = sumY / s.points.length;

    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const mid = (r.top + r.bottom) * 0.5;
      const dist = cy >= r.top && cy <= r.bottom ? 0 : Math.abs(cy - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const list = buckets.get(bestIdx);
    if (list) list.push(s);
    else buckets.set(bestIdx, [s]);
  }

  if (buckets.size === 0) return [inkStrokes];
  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
  return sortedKeys.map(k => buckets.get(k)!);
}

/**
 * Renders one line of pure black ink strokes onto crisp white background (NO ruling lines)
 * sized optimally for TrOCR's 384×384 ViT encoder patch input.
 */
function renderLineStrokesToDataUrl(
  strokes: HandwritingStroke[],
  rows?: RulingRowGeometry[]
): string | null {
  if (typeof document === 'undefined' || strokes.length === 0) return null;

  // Apply gentle deskew / slant normalization using existing preprocessing helper
  let processed = strokes;
  try {
    const deskew = estimateRowDeskew(strokes, rows?.[0]);
    if (deskew && deskew.applied) {
      processed = applyDeskewToStrokes(strokes, deskew);
    }
  } catch {
    processed = strokes;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of processed) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;

  const rawW = Math.max(16, maxX - minX);
  const rawH = Math.max(16, maxY - minY);
  const padX = Math.max(26, Math.round(rawH * 0.42));
  const padY = Math.max(22, Math.round(rawH * 0.34));

  // Scale cleanly so text height lands around ~96-140px with generous margins
  const targetH = 112;
  const maxW = 960;
  const scale = Math.min(3.2, targetH / Math.max(32, rawH), maxW / Math.max(40, rawW + padX * 2));
  const canvasW = Math.max(128, Math.round((rawW + padX * 2) * scale));
  const canvasH = Math.max(96, Math.round((rawH + padY * 2) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0B0B0F';
  ctx.fillStyle = '#0B0B0F';

  for (const s of processed) {
    const lw = Math.max(3.2, (s.width || 2.8) * scale * 1.15);
    if (s.points.length === 1) {
      const p = s.points[0];
      ctx.beginPath();
      ctx.arc((p.x - minX + padX) * scale, (p.y - minY + padY) * scale, lw * 0.62, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo((s.points[0].x - minX + padX) * scale, (s.points[0].y - minY + padY) * scale);
    for (let i = 1; i < s.points.length - 1; i++) {
      const cx = (s.points[i].x - minX + padX) * scale;
      const cy = (s.points[i].y - minY + padY) * scale;
      const nx = (s.points[i + 1].x - minX + padX) * scale;
      const ny = (s.points[i + 1].y - minY + padY) * scale;
      ctx.quadraticCurveTo(cx, cy, (cx + nx) * 0.5, (cy + ny) * 0.5);
    }
    const last = s.points[s.points.length - 1];
    ctx.lineTo((last.x - minX + padX) * scale, (last.y - minY + padY) * scale);
    ctx.stroke();
  }

  return canvas.toDataURL('image/png');
}

function cleanTrOcrText(raw: string, allowPunctuation: boolean, mode: 'single_char' | 'text'): string {
  let text = String(raw || '').replace(/\s+/g, ' ').trim();
  // TrOCR trained on IAM sentences frequently hallucinates a trailing period on isolated words
  if (!allowPunctuation) {
    text = text.replace(/['’\-`.,!?;:"()]/g, '').trim();
  } else if (text.length >= 2 && /[A-Za-z]\.$/.test(text) && !/\s/.test(text)) {
    text = text.slice(0, -1).trim();
  }
  // Remove leading/trailing stray hash/underscore artifacts occasionally produced on sparse strokes
  text = text.replace(/^[#_~]+|[#_~]+$/g, '').trim();
  if (mode === 'single_char' && text.length > 1) {
    text = text.slice(0, 1);
  }
  return text;
}

/**
 * Corrects same-shape letter case (`c/C`, `o/O`, `s/S`, `p/P`, etc.) using measured
 * 4-line placement from the local stroke scanner, since TrOCR does not see rulings.
 */
function applyFourLineCaseCorrection(
  text: string,
  localChars?: TrOcrLocalCharHint[]
): { text: string; corrections: TrOcrCaseCorrection[] } {
  if (!text || !localChars || localChars.length === 0) {
    return { text, corrections: [] };
  }
  const nonSpaceLocal = localChars.filter(c => c.char && c.char !== ' ');
  const out = text.split('');
  const nonSpaceTextIndices: number[] = [];
  for (let i = 0; i < out.length; i++) {
    if (!/\s/.test(out[i])) nonSpaceTextIndices.push(i);
  }

  // Only align 1-to-1 when counts match cleanly
  if (nonSpaceLocal.length !== nonSpaceTextIndices.length) {
    return { text, corrections: [] };
  }

  const corrections: TrOcrCaseCorrection[] = [];
  for (let k = 0; k < nonSpaceLocal.length; k++) {
    const idx = nonSpaceTextIndices[k];
    const ch = out[idx];
    if (!/[A-Za-z]/.test(ch)) continue;
    const lower = ch.toLowerCase();
    const upper = ch.toUpperCase();
    const lc = nonSpaceLocal[k];
    const normTop = lc.normTop;
    const normBot = lc.normBot;
    if (normTop === undefined || normBot === undefined) continue;
    if (!SAME_SHAPE_CASE_PAIRS.has(lower)) continue;

    // Descender lowercase (`p`, `y`) vs baseline-stopped uppercase (`P`, `Y`)
    if (lower === 'p' || lower === 'y') {
      if (normBot >= 0.88 && ch === upper) {
        out[idx] = lower;
        corrections.push({
          index: k,
          from: ch,
          to: lower,
          reason: `4本線ディセンダ(bot=${normBot.toFixed(2)})→小文字`,
        });
      } else if (normBot <= 0.8 && normTop <= 0.16 && ch === lower) {
        out[idx] = upper;
        corrections.push({
          index: k,
          from: ch,
          to: upper,
          reason: `4本線ベースライン止め(top=${normTop.toFixed(2)})→大文字`,
        });
      }
      continue;
    }

    // Same-shape cap-height vs x-height pairs (c/C, o/O, s/S, u/U, v/V, w/W, x/X, z/Z, k/K, m/M)
    if (normTop <= 0.14 && normBot >= 0.62 && normBot <= 0.86 && ch === lower) {
      out[idx] = upper;
      corrections.push({
        index: k,
        from: ch,
        to: upper,
        reason: `4本線高さ(top=${normTop.toFixed(2)})→大文字`,
      });
    } else if (normTop >= 0.27 && ch === upper && lower !== 'k') {
      out[idx] = lower;
      corrections.push({
        index: k,
        from: ch,
        to: lower,
        reason: `4本線x-height(top=${normTop.toFixed(2)})→小文字`,
      });
    }
  }

  return { text: out.join(''), corrections };
}

function estimateTrOcrConfidence(
  cleanedText: string,
  localChars?: TrOcrLocalCharHint[],
  mode: 'single_char' | 'text' = 'text'
): number {
  if (!cleanedText) return 0;
  let score = mode === 'single_char' ? 0.68 : 0.78;

  // Penalize suspicious repeated character loops (rare greedy decode artifact)
  if (/(.)\1\1\1/.test(cleanedText)) score -= 0.28;
  // Penalize mostly non-alphabetic noise
  const alphaCount = (cleanedText.match(/[A-Za-z]/g) || []).length;
  const ratio = alphaCount / Math.max(1, cleanedText.replace(/\s+/g, '').length);
  if (ratio < 0.6) score -= 0.22;

  // Compare length sanity against local segmentation count when available
  if (localChars && localChars.length > 0 && mode === 'text') {
    const localLen = localChars.filter(c => c.char !== ' ').length;
    const trLen = cleanedText.replace(/\s+/g, '').length;
    if (localLen > 0) {
      const diff = Math.abs(localLen - trLen);
      if (diff === 0) score += 0.08;
      else if (diff >= 3 && diff > Math.ceil(localLen * 0.5)) score -= 0.14;
    }
    const localJoined = localChars
      .map(c => c.char)
      .join('')
      .replace(/\s+/g, '')
      .toLowerCase();
    const trJoined = cleanedText.replace(/\s+/g, '').toLowerCase();
    if (localJoined && localJoined === trJoined) score += 0.09;
  }

  return Math.max(0.2, Math.min(0.95, Math.round(score * 100) / 100));
}

export async function recognizeWithTrOcr(
  strokes: HandwritingStroke[],
  options: TrOcrOptions = {}
): Promise<TrOcrResult> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0) {
    throw new Error('手書きストロークが見つかりません');
  }

  const mode = options.mode ?? 'text';
  const allowPunctuation = options.allowPunctuation ?? true;
  const preferWebGpu = options.preferWebGpu ?? true;

  const state = await getOrCreateTrOcrPipeline(preferWebGpu, options.onProgress);
  const lineGroups = mode === 'single_char' ? [inkStrokes] : groupStrokesIntoLines(inkStrokes, options.rows);

  const rawLines: string[] = [];
  for (let i = 0; i < lineGroups.length; i++) {
    options.onProgress?.(
      lineGroups.length > 1
        ? `TrOCRで認識中 (${i + 1}/${lineGroups.length}行)...`
        : 'TrOCRで文字を認識中...',
      Math.round((i / lineGroups.length) * 100)
    );
    const dataUrl = renderLineStrokesToDataUrl(lineGroups[i], options.rows);
    if (!dataUrl) continue;
    const output = await state.runner(dataUrl, {
      max_new_tokens: mode === 'single_char' ? 10 : 48,
    });
    const first = Array.isArray(output) ? output[0] : output;
    const lineText = cleanTrOcrText(first?.generated_text || '', allowPunctuation, mode);
    if (lineText) rawLines.push(lineText);
  }

  const rawCombined = rawLines.join(' ').trim();
  const { text: caseFixedText, corrections } = applyFourLineCaseCorrection(
    rawCombined,
    options.localChars
  );
  const confidence = estimateTrOcrConfidence(caseFixedText, options.localChars, mode);
  const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();

  options.onProgress?.('TrOCR認識完了', 100);

  return {
    text: caseFixedText,
    rawText: rawCombined,
    confidence,
    durationMs: Math.round(ended - started),
    engine: 'trocr',
    modelId: TROCR_MODEL_ID,
    deviceUsed: state.device,
    dtypeUsed: state.dtype,
    lineCount: lineGroups.length,
    caseCorrections: corrections,
    usedFallbackDevice: state.usedFallbackDevice,
  };
}
