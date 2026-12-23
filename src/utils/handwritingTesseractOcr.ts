/**
 * Built-in browser-side Neural OCR Engine powered by Tesseract.js (LSTM, WebAssembly).
 *
 * Upgraded Multi-Pass Ensemble Edition:
 *   - Supports `quality: 'best'` (high-accuracy tessdata_best LSTM model cached persistently
 *     in browser IndexedDB) with automatic safe fallback to standard `fast` model.
 *   - Deskews & slant-straightens handwriting strokes before rendering.
 *   - Runs Multi-Pass Test-Time Augmentation (standard / thickened / thinned / padded)
 *     and merges results via confidence-weighted voting.
 *   - Extracts per-character bounding boxes & confidences and runs targeted
 *     `PSM.SINGLE_CHAR` re-OCR on uncertain/low-confidence character slots.
 *   - Dictionary-assisted decoding is ON by default (`useDictionary: true`, enabling
 *     all 6 Tesseract DAWG dictionaries) and can be toggled OFF for raw literal mode.
 */
import type { Worker } from 'tesseract.js';
import { HandwritingStroke } from './handwritingStorage';
import { RulingRowGeometry } from './handwritingRecognizer';
import { applyDeskewToStrokes, estimateRowDeskew } from './handwritingPreprocess';

export interface BuiltInOcrWord {
  text: string;
  confidence: number;
}

export interface BuiltInOcrPassResult {
  view: 'standard' | 'thick' | 'thin' | 'padded';
  text: string;
  confidence: number;
}

export interface BuiltInOcrSymbol {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

export interface BuiltInOcrResult {
  text: string;
  confidence: number; // 0..1
  words: BuiltInOcrWord[];
  durationMs: number;
  engine: 'tesseract';
  psmUsed: 'single_char' | 'single_line' | 'single_block';
  qualityUsed?: 'best' | 'fast';
  useDictionaryUsed?: boolean;
  usedFallbackModel?: boolean;
  passes?: BuiltInOcrPassResult[];
  symbols?: BuiltInOcrSymbol[];
  recheckedCharCount?: number;
  recheckedChars?: Array<{ localChar?: string; ocrChar: string; confidence: number }>;
}

export interface BuiltInOcrOptions {
  mode?: 'single_char' | 'text';
  rows?: RulingRowGeometry[];
  allowPunctuation?: boolean;
  /** Default 'best' (higher-accuracy eng_best LSTM cached in IndexedDB). */
  quality?: 'best' | 'fast';
  /** Default true: enables Tesseract English DAWG dictionaries for accurate spelling. */
  useDictionary?: boolean;
  /** Default true: runs 3 rendered thickness/padding views and votes. */
  multiPass?: boolean;
  /** Optional local character boxes to run targeted SINGLE_CHAR re-OCR on disagreements. */
  uncertainBoxes?: Array<{ minX: number; minY: number; maxX: number; maxY: number; localChar?: string }>;
  onProgress?: (label: string, progress: number) => void;
}

const BEST_LANG_PATH = 'https://tessdata.projectnaptha.com/4.0.0_best';

const workerCache: Record<string, Promise<Worker> | null> = {};
const workerReadyMap: Record<string, boolean> = {};
let currentLogger: ((label: string, progress: number) => void) | null = null;

function workerKey(quality: 'best' | 'fast', useDictionary: boolean): string {
  return `${quality}_${useDictionary ? 'dict' : 'raw'}`;
}

function mapStatusToJa(status: string, quality: 'best' | 'fast'): string {
  const tag = quality === 'best' ? '高精度' : '標準';
  switch (status) {
    case 'loading tesseract core':
      return `${tag}OCRコア読込中...`;
    case 'initializing tesseract':
      return `${tag}OCR初期化中...`;
    case 'loading language traineddata':
      return quality === 'best' ? '高精度英語モデル取得中...' : '英語モデル読込中...';
    case 'initializing api':
      return `${tag}OCR起動中...`;
    case 'recognizing text':
      return '文字を認識中...';
    default:
      return 'OCR処理中...';
  }
}

async function createWorkerForQuality(
  quality: 'best' | 'fast',
  useDictionary: boolean
): Promise<Worker> {
  const Tesseract = await import('tesseract.js');
  const opts: Record<string, unknown> = {
    cacheMethod: 'write',
    logger: (m: { status?: string; progress?: number }) => {
      if (currentLogger && typeof m?.progress === 'number') {
        currentLogger(mapStatusToJa(String(m.status || ''), quality), Math.round(m.progress * 100));
      }
    },
  };
  if (quality === 'best') {
    opts.langPath = BEST_LANG_PATH;
  }
  const dawgFlag = useDictionary ? '1' : '0';

  return Tesseract.createWorker(
    'eng',
    Tesseract.OEM.LSTM_ONLY,
    opts,
    {
      load_system_dawg: dawgFlag,
      load_freq_dawg: dawgFlag,
      load_unambig_dawg: dawgFlag,
      load_punc_dawg: dawgFlag,
      load_number_dawg: dawgFlag,
      load_bigram_dawg: dawgFlag,
    }
  );
}

async function getOrCreateWorker(
  requested: 'best' | 'fast',
  useDictionary: boolean
): Promise<{ worker: Worker; qualityUsed: 'best' | 'fast'; usedFallbackModel: boolean }> {
  const key = workerKey(requested, useDictionary);
  if (workerCache[key]) {
    try {
      const worker = await workerCache[key]!;
      return { worker, qualityUsed: requested, usedFallbackModel: false };
    } catch {
      workerCache[key] = null;
      workerReadyMap[key] = false;
    }
  }

  if (requested === 'best') {
    try {
      workerCache[key] = createWorkerForQuality('best', useDictionary);
      const worker = await workerCache[key]!;
      workerReadyMap[key] = true;
      return { worker, qualityUsed: 'best', usedFallbackModel: false };
    } catch {
      workerCache[key] = null;
      workerReadyMap[key] = false;
      const fb = await getOrCreateWorker('fast', useDictionary);
      return { worker: fb.worker, qualityUsed: 'fast', usedFallbackModel: true };
    }
  }

  workerCache[key] = createWorkerForQuality('fast', useDictionary).catch(err => {
    workerCache[key] = null;
    workerReadyMap[key] = false;
    throw err;
  });
  const worker = await workerCache[key]!;
  workerReadyMap[key] = true;
  return { worker, qualityUsed: 'fast', usedFallbackModel: false };
}

export function isBuiltInOcrReady(quality?: 'best' | 'fast', useDictionary = true): boolean {
  if (quality) return Boolean(workerReadyMap[workerKey(quality, useDictionary)]);
  return Object.values(workerReadyMap).some(Boolean);
}

type RenderVariant = 'standard' | 'thick' | 'thin' | 'padded';

function renderStrokesForVariant(
  strokes: HandwritingStroke[],
  variant: RenderVariant,
  rows?: RulingRowGeometry[],
  clipBox?: { minX: number; minY: number; maxX: number; maxY: number }
): { canvas: HTMLCanvasElement; rowCountUsed: number } | null {
  if (typeof document === 'undefined') return null;
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0) return null;

  let minX = clipBox ? clipBox.minX : Infinity;
  let minY = clipBox ? clipBox.minY : Infinity;
  let maxX = clipBox ? clipBox.maxX : -Infinity;
  let maxY = clipBox ? clipBox.maxY : -Infinity;
  if (!clipBox) {
    for (const s of inkStrokes) {
      for (const p of s.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;

  const touchedRows =
    rows && rows.length > 0 && !clipBox
      ? rows.filter(r => r.bottom >= minY - 10 && r.top <= maxY + 10)
      : [];
  const rowCountUsed = Math.max(1, touchedRows.length);

  const rawW = Math.max(18, maxX - minX);
  const rawH = Math.max(18, maxY - minY);
  const padMultX = variant === 'padded' ? 0.3 : 0.18;
  const padMultY = variant === 'padded' ? 0.34 : 0.22;
  const padX = Math.max(clipBox ? 28 : 48, Math.round(rawW * padMultX));
  const padY = Math.max(clipBox ? 28 : 40, Math.round(rawH * padMultY));

  const targetMinH = clipBox ? 160 : variant === 'padded' ? 190 : 165;
  const maxSide = clipBox ? 320 : 1024;
  const naturalScale = Math.max(2.1, targetMinH / Math.max(40, rawH));
  const scale = Math.min(naturalScale, maxSide / Math.max(rawW + padX * 2, rawH + padY * 2));

  const canvasW = Math.max(140, Math.round((rawW + padX * 2) * scale));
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

  const thickFactor =
    variant === 'thick' ? 1.65 : variant === 'thin' ? 0.92 : variant === 'padded' ? 1.25 : 1.3;
  const minLw = variant === 'thin' ? 3.0 : variant === 'thick' ? 6.0 : 4.2;

  for (const s of inkStrokes) {
    // When clipping to a single uncertain character bbox, skip completely outside strokes
    if (clipBox) {
      let sMinX = Infinity;
      let sMaxX = -Infinity;
      let sMinY = Infinity;
      let sMaxY = -Infinity;
      for (const p of s.points) {
        if (p.x < sMinX) sMinX = p.x;
        if (p.x > sMaxX) sMaxX = p.x;
        if (p.y < sMinY) sMinY = p.y;
        if (p.y > sMaxY) sMaxY = p.y;
      }
      const overlap =
        sMaxX >= clipBox.minX - 4 &&
        sMinX <= clipBox.maxX + 4 &&
        sMaxY >= clipBox.minY - 4 &&
        sMinY <= clipBox.maxY + 4;
      if (!overlap) continue;
    }

    const lw = Math.max(minLw, Math.min(20, (s.width || 3.0) * scale * thickFactor));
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

function deskewStrokesIfPossible(
  strokes: HandwritingStroke[],
  rows?: RulingRowGeometry[]
): HandwritingStroke[] {
  if (!rows || rows.length === 0) return strokes;
  const ink = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (ink.length < 3) return strokes;
  try {
    // Only apply automatic row deskew for single-row writing so multi-row alignment stays crisp
    let minY = Infinity;
    let maxY = -Infinity;
    for (const s of ink) {
      for (const p of s.points) {
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
    }
    const touched = rows.filter(r => r.bottom >= minY - 8 && r.top <= maxY + 8);
    if (touched.length !== 1) return strokes;
    const est = estimateRowDeskew(ink, touched[0]);
    return est.applied ? applyDeskewToStrokes(strokes, est) : strokes;
  } catch {
    return strokes;
  }
}

/**
 * Picks the winning text across multi-pass TTA views via weighted majority vote.
 */
function voteAcrossPasses(passes: BuiltInOcrPassResult[]): {
  text: string;
  confidence: number;
  winningIdx: number;
} {
  if (passes.length === 0) return { text: '', confidence: 0, winningIdx: 0 };
  if (passes.length === 1) return { text: passes[0].text, confidence: passes[0].confidence, winningIdx: 0 };

  const scores = new Map<string, { weight: number; bestIdx: number; bestConf: number; count: number }>();
  for (let i = 0; i < passes.length; i++) {
    const p = passes[i];
    if (!p.text) continue;
    const key = p.text;
    const w = (p.view === 'standard' ? 1.15 : p.view === 'thin' ? 1.05 : 1.0) * (0.35 + p.confidence * 0.65);
    const cur = scores.get(key);
    if (!cur) {
      scores.set(key, { weight: w, bestIdx: i, bestConf: p.confidence, count: 1 });
    } else {
      cur.weight += w;
      cur.count += 1;
      if (p.confidence > cur.bestConf) {
        cur.bestConf = p.confidence;
        cur.bestIdx = i;
      }
    }
  }

  let winnerText = passes[0].text;
  let bestWeight = -1;
  let bestIdx = 0;
  let bestConf = passes[0].confidence;
  let bestCount = 1;
  for (const [text, info] of scores.entries()) {
    if (info.weight > bestWeight) {
      bestWeight = info.weight;
      winnerText = text;
      bestIdx = info.bestIdx;
      bestConf = info.bestConf;
      bestCount = info.count;
    }
  }
  const agreementBonus = bestCount >= 2 ? 0.04 * (bestCount - 1) : 0;
  return {
    text: winnerText,
    confidence: Math.max(0, Math.min(0.99, bestConf + agreementBonus)),
    winningIdx: bestIdx,
  };
}

/**
 * Runs the upgraded built-in client-side Tesseract.js neural OCR engine on raw strokes.
 */
export async function recognizeWithBuiltInOcr(
  strokes: HandwritingStroke[],
  options: BuiltInOcrOptions = {}
): Promise<BuiltInOcrResult> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const workingStrokes = deskewStrokesIfPossible(strokes, options.rows);

  const allowPunctuation = options.allowPunctuation ?? false;
  const requestedQuality = options.quality ?? 'best';
  const useDictionary = options.useDictionary ?? true;
  const multiPass = options.multiPass ?? true;
  const variants: RenderVariant[] =
    options.mode === 'single_char'
      ? multiPass
        ? ['standard', 'thin']
        : ['standard']
      : multiPass
      ? ['standard', 'thick', 'thin']
      : ['standard'];

  const sanitize = (s: string) => {
    const cleaned = allowPunctuation
      ? s.replace(/[^A-Za-z'\-. ]+/g, ' ')
      : s.replace(/[^A-Za-z ]+/g, ' ');
    return cleaned.replace(/\s+/g, ' ').trim();
  };

  currentLogger = options.onProgress || null;
  try {
    const { worker, qualityUsed, usedFallbackModel } = await getOrCreateWorker(
      requestedQuality,
      useDictionary
    );
    const Tesseract = await import('tesseract.js');
    const whitelist = allowPunctuation
      ? "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'-. "
      : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ';

    const passResults: BuiltInOcrPassResult[] = [];
    const passWords: BuiltInOcrWord[][] = [];
    const passSymbols: BuiltInOcrSymbol[][] = [];
    let psmKey: 'single_char' | 'single_line' | 'single_block' = 'single_line';

    for (let vi = 0; vi < variants.length; vi++) {
      const variant = variants[vi];
      const rendered = renderStrokesForVariant(workingStrokes, variant, options.rows);
      if (!rendered) {
        if (vi === 0) throw new Error('手書きストロークが見つかりません');
        continue;
      }

      if (vi === 0) {
        psmKey =
          options.mode === 'single_char'
            ? 'single_char'
            : rendered.rowCountUsed >= 2
            ? 'single_block'
            : 'single_line';
        const psm =
          psmKey === 'single_char'
            ? Tesseract.PSM.SINGLE_CHAR
            : psmKey === 'single_block'
            ? Tesseract.PSM.SINGLE_BLOCK
            : Tesseract.PSM.SINGLE_LINE;
        await worker.setParameters({
          tessedit_pageseg_mode: psm,
          tessedit_char_whitelist: whitelist,
          preserve_interword_spaces: options.mode === 'single_char' ? '0' : '1',
          user_defined_dpi: '300',
        });
      }

      if (options.onProgress) {
        const label =
          variant === 'standard' ? '標準' : variant === 'thick' ? '太線' : variant === 'thin' ? '細線' : '余白';
        options.onProgress(`多重OCR照合中（${label}）`, Math.round(((vi + 0.5) / variants.length) * 100));
      }

      const result = await worker.recognize(rendered.canvas, undefined, {
        text: true,
        blocks: true,
      });

      const rawText = sanitize(String(result?.data?.text || ''));
      const rawConf = Number(result?.data?.confidence);
      const confidence = Number.isFinite(rawConf) ? Math.max(0, Math.min(1, rawConf / 100)) : 0;
      passResults.push({ view: variant, text: rawText, confidence });

      const words: BuiltInOcrWord[] = [];
      const symbols: BuiltInOcrSymbol[] = [];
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
              for (const sym of w.symbols || []) {
                const st = sanitize(String(sym.text || ''));
                if (st && sym.bbox) {
                  symbols.push({
                    text: st,
                    confidence: Math.max(0, Math.min(1, (Number(sym.confidence) || 0) / 100)),
                    bbox: sym.bbox,
                  });
                }
              }
            }
          }
        }
      }
      passWords.push(words);
      passSymbols.push(symbols);
    }

    // If all 3 views disagree or top confidence is weak, run a 4th padded normalized view
    let voted = voteAcrossPasses(passResults);
    if (multiPass && options.mode !== 'single_char' && voted.confidence < 0.72) {
      const padded = renderStrokesForVariant(workingStrokes, 'padded', options.rows);
      if (padded) {
        if (options.onProgress) options.onProgress('追加精査ビュー解析中', 90);
        const res4 = await worker.recognize(padded.canvas, undefined, { text: true, blocks: true });
        const t4 = sanitize(String(res4?.data?.text || ''));
        const c4 = Number.isFinite(Number(res4?.data?.confidence))
          ? Math.max(0, Math.min(1, Number(res4.data.confidence) / 100))
          : 0;
        passResults.push({ view: 'padded', text: t4, confidence: c4 });
        passWords.push(t4 ? [{ text: t4, confidence: c4 }] : []);
        passSymbols.push([]);
        voted = voteAcrossPasses(passResults);
      }
    }

    // Optional targeted SINGLE_CHAR re-OCR for uncertain bounding boxes
    let recheckedCharCount = 0;
    const recheckedChars: Array<{ localChar?: string; ocrChar: string; confidence: number }> = [];
    if (
      options.uncertainBoxes &&
      options.uncertainBoxes.length > 0 &&
      options.mode !== 'single_char'
    ) {
      await worker.setParameters({
        tessedit_pageseg_mode: Tesseract.PSM.SINGLE_CHAR,
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
        preserve_interword_spaces: '0',
      });
      const limitBoxes = options.uncertainBoxes.slice(0, 3);
      for (const box of limitBoxes) {
        const crop = renderStrokesForVariant(strokes, 'standard', undefined, box);
        if (!crop) continue;
        recheckedCharCount++;
        const singleRes = await worker.recognize(crop.canvas, undefined, { text: true });
        const ocrCh = sanitize(String(singleRes?.data?.text || '')).replace(/\s+/g, '').slice(0, 1);
        const ocrConf = Number.isFinite(Number(singleRes?.data?.confidence))
          ? Math.max(0, Math.min(1, Number(singleRes.data.confidence) / 100))
          : 0;
        if (ocrCh) {
          recheckedChars.push({ localChar: box.localChar, ocrChar: ocrCh, confidence: ocrConf });
        }
      }
    }

    const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      text: voted.text,
      confidence: voted.confidence,
      words: passWords[voted.winningIdx] || [],
      durationMs: Math.round(ended - started),
      engine: 'tesseract',
      psmUsed: psmKey,
      qualityUsed,
      useDictionaryUsed: useDictionary,
      usedFallbackModel,
      passes: passResults,
      symbols: passSymbols[voted.winningIdx] || [],
      recheckedCharCount,
      recheckedChars: recheckedChars.length > 0 ? recheckedChars : undefined,
    };
  } finally {
    currentLogger = null;
  }
}

