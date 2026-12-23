/**
 * Built-in browser-side Neural OCR Engine powered by Tesseract.js (LSTM, WebAssembly).
 *
 * - Runs completely client-side (zero external API cost after initial model download/cache).
 * - Lazy-loads and caches a single reusable worker across recognitions.
 * - Explicitly disables ALL Tesseract dictionaries (system/freq/bigram/punc/number DAWG)
 *   so it transcribes literally what was written without dictionary autocorrection.
 */
import type { Worker } from 'tesseract.js';
import { HandwritingStroke } from './handwritingStorage';
import { RulingRowGeometry } from './handwritingRecognizer';

export interface BuiltInOcrWord {
  text: string;
  confidence: number;
}

export interface BuiltInOcrResult {
  text: string;
  confidence: number; // 0..1
  words: BuiltInOcrWord[];
  durationMs: number;
  engine: 'tesseract';
  psmUsed: 'single_char' | 'single_line' | 'single_block';
}

export interface BuiltInOcrOptions {
  mode?: 'single_char' | 'text';
  rows?: RulingRowGeometry[];
  allowPunctuation?: boolean;
  onProgress?: (label: string, progress: number) => void;
}

let cachedWorkerPromise: Promise<Worker> | null = null;
let workerReady = false;
let currentLogger: ((label: string, progress: number) => void) | null = null;

function mapStatusToJa(status: string): string {
  switch (status) {
    case 'loading tesseract core':
      return 'OCRエンジン読込中...';
    case 'initializing tesseract':
      return 'OCR初期化中...';
    case 'loading language traineddata':
      return '英語モデル読込中...';
    case 'initializing api':
      return 'OCR起動中...';
    case 'recognizing text':
      return '文字を認識中...';
    default:
      return 'OCR処理中...';
  }
}

async function getOrCreateWorker(): Promise<Worker> {
  if (cachedWorkerPromise) return cachedWorkerPromise;

  cachedWorkerPromise = (async () => {
    const Tesseract = await import('tesseract.js');
    const worker = await Tesseract.createWorker(
      'eng',
      Tesseract.OEM.LSTM_ONLY,
      {
        logger: m => {
          if (currentLogger && typeof m?.progress === 'number') {
            currentLogger(mapStatusToJa(String(m.status || '')), Math.round(m.progress * 100));
          }
        },
      },
      {
        // Strictly disable all dictionaries so OCR transcribes literally (no word replacement)
        load_system_dawg: '0',
        load_freq_dawg: '0',
        load_unambig_dawg: '0',
        load_punc_dawg: '0',
        load_number_dawg: '0',
        load_bigram_dawg: '0',
      }
    );
    workerReady = true;
    return worker;
  })().catch(err => {
    cachedWorkerPromise = null;
    workerReady = false;
    throw err;
  });

  return cachedWorkerPromise;
}

export function isBuiltInOcrReady(): boolean {
  return workerReady;
}

/**
 * Renders pure black ink strokes onto a crisp padded white canvas specifically tuned
 * for Tesseract LSTM (thick uniform stroke contrast, zero ruling lines, high resolution).
 */
function renderStrokesForTesseract(
  strokes: HandwritingStroke[],
  rows?: RulingRowGeometry[]
): { canvas: HTMLCanvasElement; rowCountUsed: number } | null {
  if (typeof document === 'undefined') return null;
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of inkStrokes) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;

  const touchedRows =
    rows && rows.length > 0
      ? rows.filter(r => r.bottom >= minY - 10 && r.top <= maxY + 10)
      : [];
  const rowCountUsed = Math.max(1, touchedRows.length);

  const rawW = Math.max(24, maxX - minX);
  const rawH = Math.max(24, maxY - minY);
  // Generous white border helps Tesseract LSTM segment outer characters cleanly
  const padX = Math.max(44, Math.round(rawW * 0.16));
  const padY = Math.max(36, Math.round(rawH * 0.2));

  // Scale strokes so x-height sits comfortably around 50-90px (optimal for LSTM)
  const targetMinH = 150;
  const maxSide = 960;
  const naturalScale = Math.max(2.0, targetMinH / Math.max(48, rawH));
  const scale = Math.min(naturalScale, maxSide / Math.max(rawW + padX * 2, rawH + padY * 2));

  const canvasW = Math.max(160, Math.round((rawW + padX * 2) * scale));
  const canvasH = Math.max(140, Math.round((rawH + padY * 2) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';

  for (const s of inkStrokes) {
    // Slightly thicken thin pen strokes so LSTM recognizes loops/dots crisply
    const lw = Math.max(4.5, Math.min(18, (s.width || 3.0) * scale * 1.35));
    if (s.points.length === 1) {
      const p = s.points[0];
      ctx.beginPath();
      ctx.arc((p.x - minX + padX) * scale, (p.y - minY + padY) * scale, lw * 0.58, 0, Math.PI * 2);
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
      ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
    }
    const last = s.points[s.points.length - 1];
    ctx.lineTo((last.x - minX + padX) * scale, (last.y - minY + padY) * scale);
    ctx.stroke();
  }

  return { canvas, rowCountUsed };
}

/**
 * Runs the built-in client-side Tesseract.js neural OCR engine on raw handwriting strokes.
 */
export async function recognizeWithBuiltInOcr(
  strokes: HandwritingStroke[],
  options: BuiltInOcrOptions = {}
): Promise<BuiltInOcrResult> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rendered = renderStrokesForTesseract(strokes, options.rows);
  if (!rendered) {
    throw new Error('手書きストロークが見つかりません');
  }

  const allowPunctuation = options.allowPunctuation ?? false;
  const psmKey: 'single_char' | 'single_line' | 'single_block' =
    options.mode === 'single_char'
      ? 'single_char'
      : rendered.rowCountUsed >= 2
      ? 'single_block'
      : 'single_line';

  currentLogger = options.onProgress || null;
  try {
    const worker = await getOrCreateWorker();
    const Tesseract = await import('tesseract.js');
    const psm =
      psmKey === 'single_char'
        ? Tesseract.PSM.SINGLE_CHAR
        : psmKey === 'single_block'
        ? Tesseract.PSM.SINGLE_BLOCK
        : Tesseract.PSM.SINGLE_LINE;

    const whitelist = allowPunctuation
      ? "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'-. "
      : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ';

    await worker.setParameters({
      tessedit_pageseg_mode: psm,
      tessedit_char_whitelist: whitelist,
      preserve_interword_spaces: options.mode === 'single_char' ? '0' : '1',
      user_defined_dpi: '300',
    });

    const result = await worker.recognize(rendered.canvas, undefined, {
      text: true,
      blocks: true,
    });

    const sanitize = (s: string) => {
      const cleaned = allowPunctuation
        ? s.replace(/[^A-Za-z'\-. ]+/g, ' ')
        : s.replace(/[^A-Za-z ]+/g, ' ');
      return cleaned.replace(/\s+/g, ' ').trim();
    };

    const rawText = sanitize(String(result?.data?.text || ''));
    const rawConf = Number(result?.data?.confidence);
    const confidence = Number.isFinite(rawConf)
      ? Math.max(0, Math.min(1, rawConf / 100))
      : 0;

    const words: BuiltInOcrWord[] = [];
    const blocks = result?.data?.blocks || [];
    for (const block of blocks) {
      for (const para of block.paragraphs || []) {
        for (const line of para.lines || []) {
          for (const w of line.words || []) {
            const wt = sanitize(String(w.text || ''));
            if (wt) {
              words.push({
                text: wt,
                confidence: Math.max(0, Math.min(1, (Number(w.confidence) || 0) / 100)),
              });
            }
          }
        }
      }
    }

    const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      text: rawText,
      confidence,
      words,
      durationMs: Math.round(ended - started),
      engine: 'tesseract',
      psmUsed: psmKey,
    };
  } finally {
    currentLogger = null;
  }
}
