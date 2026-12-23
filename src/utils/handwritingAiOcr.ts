/**
 * Client-side helper for server-side Gemini Vision AI-OCR (/api/ocr-handwriting).
 * Renders raw ink strokes cleanly onto a high-contrast white background PNG (no ruling lines or ghost guides)
 * so AI-OCR reads the handwriting with maximum accuracy.
 */
import { HandwritingStroke } from './handwritingStorage';
import {
  RulingRowGeometry,
  HandwritingRecognitionResult,
  describeFourLinePlacementForOcr,
} from './handwritingRecognizer';
import { describeWholeShapeForOcr } from './handwritingWholeWord';
import type { BuiltInOcrResult } from './handwritingTesseractOcr';
import type { TrOcrResult } from './handwritingTrOcr';

export interface AiOcrCandidate {
  text: string;
  score: number;
}

export interface AiOcrResult {
  text: string;
  confidence: number;
  candidates: AiOcrCandidate[];
  notes?: string;
  durationMs: number;
  thinkingLevelUsed?: 'minimal' | 'medium';
}

export interface HybridRecognitionVerdict {
  finalText: string;
  finalConfidence: number;
  agreement: 'full' | 'partial' | 'ai_preferred' | 'custom_preferred' | 'ocr_preferred' | 'custom_only';
  strokeText: string;
  deepText: string;
  tesseractText: string | null;
  tesseractConfidence: number | null;
  trOcrText?: string | null;
  trOcrConfidence?: number | null;
  aiOcrText: string | null;
  aiOcrConfidence: number | null;
}

/**
 * Renders only the user's ink strokes onto a clean white PNG with tight padding.
 * Returns raw base64 (without `data:image/png;base64,` prefix).
 */
export function renderStrokesToCleanPngBase64(
  strokes: HandwritingStroke[],
  rows?: RulingRowGeometry[]
): string | null {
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

  // Expand vertical framing to include the full active 4-line row(s) so AI-OCR clearly sees all 4 lines!
  const touchedRows =
    rows && rows.length > 0
      ? rows.filter(r => r.bottom >= minY - 12 && r.top <= maxY + 12)
      : [];
  const frameMinY =
    touchedRows.length > 0 ? Math.min(minY, ...touchedRows.map(r => r.top)) : minY;
  const frameMaxY =
    touchedRows.length > 0 ? Math.max(maxY, ...touchedRows.map(r => r.bottom)) : maxY;

  const rawW = Math.max(24, maxX - minX);
  const rawH = Math.max(24, frameMaxY - frameMinY);
  const padX = Math.max(28, Math.round(rawW * 0.14));
  const padY = Math.max(18, Math.round(rawH * 0.12));

  // Scale so largest side is nicely readable (~640-768px) without excessive payload size
  const maxSide = 768;
  const scale = Math.min(2.2, maxSide / Math.max(rawW + padX * 2, rawH + padY * 2));
  const canvasW = Math.max(140, Math.round((rawW + padX * 2) * scale));
  const canvasH = Math.max(120, Math.round((rawH + padY * 2) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // High-contrast crisp white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Draw ALL 4 English notebook ruling lines clearly so AI-OCR sees exact letter zone & case!
  const rowsToDraw = touchedRows.length > 0 ? touchedRows : rows || [];
  if (rowsToDraw.length > 0) {
    const drawHLine = (yLogical: number, color: string, dashed: boolean, lw: number) => {
      const y = (yLogical - frameMinY + padY) * scale;
      if (y < 0 || y > canvasH) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      if (dashed) ctx.setLineDash([Math.max(4, scale * 3.2), Math.max(4, scale * 3.2)]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvasW, y);
      ctx.stroke();
      ctx.restore();
    };
    const thinLw = Math.max(1.0, scale * 0.75);
    const baseLw = Math.max(1.4, scale * 1.0);
    for (const row of rowsToDraw) {
      // 1st line: Ascender top line (subtle slate solid)
      drawHLine(row.top, 'rgba(100, 116, 139, 0.42)', false, thinLw);
      // 2nd line: x-height midline (subtle blue dashed)
      drawHLine(row.mid, 'rgba(59, 130, 246, 0.48)', true, thinLw);
      // 3rd line: Baseline (subtle rose solid)
      drawHLine(row.base, 'rgba(244, 63, 94, 0.52)', false, baseLw);
      // 4th line: Descender bottom line (subtle slate dashed)
      drawHLine(row.bottom, 'rgba(100, 116, 139, 0.36)', true, thinLw);
    }
  }

  // Draw pure crisp black ink strokes aligned to the 4-line frame
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0F172A';
  for (const s of inkStrokes) {
    const baseWidth = Math.max(3.2, (s.width || 2.8) * scale * 1.15);
    if (s.points.length === 1) {
      const p = s.points[0];
      ctx.beginPath();
      ctx.fillStyle = '#0F172A';
      ctx.arc((p.x - minX + padX) * scale, (p.y - frameMinY + padY) * scale, baseWidth * 0.65, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.lineWidth = baseWidth;
    ctx.beginPath();
    ctx.moveTo((s.points[0].x - minX + padX) * scale, (s.points[0].y - frameMinY + padY) * scale);
    for (let i = 1; i < s.points.length - 1; i++) {
      const cx = (s.points[i].x - minX + padX) * scale;
      const cy = (s.points[i].y - frameMinY + padY) * scale;
      const nx = (s.points[i + 1].x - minX + padX) * scale;
      const ny = (s.points[i + 1].y - frameMinY + padY) * scale;
      ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
    }
    const last = s.points[s.points.length - 1];
    ctx.lineTo((last.x - minX + padX) * scale, (last.y - frameMinY + padY) * scale);
    ctx.stroke();
  }

  const dataUrl = canvas.toDataURL('image/png');
  return dataUrl.replace(/^data:image\/png;base64,/, '');
}

/**
 * Renders only crisp black ink strokes onto pure white with NO ruling lines
 * so AI-OCR can inspect dots, crossbars, and closed loops without line interference.
 */
export function renderStrokesToInkOnlyPngBase64(strokes: HandwritingStroke[]): string | null {
  return renderStrokesToCleanPngBase64(strokes, []);
}

/**
 * Splits multi-row handwriting into up to 4 zoomed per-row 4-line PNG crops.
 * Returns an empty array if all strokes occupy a single row.
 */
export function renderRowCropsToPngBase64(
  strokes: HandwritingStroke[],
  rows?: RulingRowGeometry[]
): string[] {
  if (typeof document === 'undefined' || !rows || rows.length < 2) return [];
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0) return [];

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

  if (buckets.size < 2) return [];
  const sortedIndices = Array.from(buckets.keys()).sort((a, b) => a - b).slice(0, 4);
  const crops: string[] = [];
  for (const rowIdx of sortedIndices) {
    const b64 = renderStrokesToCleanPngBase64(buckets.get(rowIdx)!, [rows[rowIdx]]);
    if (b64) crops.push(b64);
  }
  return crops;
}

async function callOcrEndpoint(
  body: {
    imageBase64: string;
    inkOnlyBase64?: string | null;
    rowImagesBase64?: string[];
    mimeType: string;
    mode: 'single_char' | 'text';
    allowPunctuation: boolean;
    rulingHint?: string;
    thinkingLevel: 'minimal' | 'medium';
    useDictionary: boolean;
  },
  sanitizeWordMode: (s: string) => string,
  signal?: AbortSignal
): Promise<Omit<AiOcrResult, 'durationMs'>> {
  const res = await fetch('/api/ocr-handwriting', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: body.imageBase64,
      inkOnlyBase64: body.inkOnlyBase64 || undefined,
      rowImagesBase64: body.rowImagesBase64 && body.rowImagesBase64.length > 0 ? body.rowImagesBase64 : undefined,
      mimeType: body.mimeType,
      mode: body.mode,
      allowPunctuation: body.allowPunctuation,
      rulingHint: body.rulingHint,
      thinkingLevel: body.thinkingLevel,
      useDictionary: body.useDictionary,
    }),
    signal,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `AI-OCR判定に失敗しました (HTTP ${res.status})`);
  }

  return {
    text: sanitizeWordMode(String(payload.text ?? '')),
    confidence: Math.max(0, Math.min(1, Number(payload.confidence) || 0)),
    candidates: Array.isArray(payload.candidates)
      ? payload.candidates.map((c: { text?: string; score?: number }) => ({
          text: sanitizeWordMode(String(c?.text ?? '')),
          score: Math.max(0, Math.min(1, Number(c?.score) || 0)),
        }))
      : [],
    notes: typeof payload.notes === 'string' ? payload.notes : undefined,
    thinkingLevelUsed: payload.thinkingLevelUsed === 'medium' ? 'medium' : 'minimal',
  };
}

export async function recognizeWithAiOcr(
  strokes: HandwritingStroke[],
  options: {
    mode: 'single_char' | 'text';
    rows?: RulingRowGeometry[];
    allowPunctuation?: boolean;
    useDictionary?: boolean;
    localText?: string;
    escalateIfLowConfidence?: boolean;
    signal?: AbortSignal;
  }
): Promise<AiOcrResult> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const base64 = renderStrokesToCleanPngBase64(strokes, options.rows);
  if (!base64) {
    throw new Error('手書きストロークが見つかりません');
  }

  const inkOnlyBase64 = renderStrokesToInkOnlyPngBase64(strokes);
  const rowImagesBase64 =
    options.mode === 'text' ? renderRowCropsToPngBase64(strokes, options.rows) : [];

  const allowPunctuation = options.allowPunctuation ?? true;
  const useDictionary = options.useDictionary ?? true;
  const rulingHint =
    options.rows && options.rows.length > 0
      ? options.mode === 'single_char'
        ? describeFourLinePlacementForOcr(strokes, options.rows)
        : describeWholeShapeForOcr(strokes, options.rows)
      : undefined;

  const sanitizeWordMode = (s: string) =>
    allowPunctuation ? s.trim() : s.replace(/['’\-`.,!?]/g, '').trim();

  const fastPass = await callOcrEndpoint(
    {
      imageBase64: base64,
      inkOnlyBase64,
      rowImagesBase64,
      mimeType: 'image/png',
      mode: options.mode,
      allowPunctuation,
      rulingHint,
      thinkingLevel: 'minimal',
      useDictionary,
    },
    sanitizeWordMode,
    options.signal
  );

  let chosen = fastPass;
  const localNorm = (options.localText || '').replace(/\s+/g, '').toLowerCase();
  const fastNorm = fastPass.text.replace(/\s+/g, '').toLowerCase();
  const disagreesWithLocal = Boolean(localNorm && fastNorm && localNorm !== fastNorm);
  const shouldEscalate =
    options.escalateIfLowConfidence !== false &&
    (fastPass.confidence < 0.72 || disagreesWithLocal);

  if (shouldEscalate && !options.signal?.aborted) {
    try {
      const deepPass = await callOcrEndpoint(
        {
          imageBase64: base64,
          inkOnlyBase64,
          rowImagesBase64,
          mimeType: 'image/png',
          mode: options.mode,
          allowPunctuation,
          rulingHint,
          thinkingLevel: 'medium',
          useDictionary,
        },
        sanitizeWordMode,
        options.signal
      );
      if (deepPass.text && deepPass.confidence >= fastPass.confidence - 0.03) {
        chosen = { ...deepPass, thinkingLevelUsed: 'medium' };
      }
    } catch {
      // Fall back gracefully to fastPass if escalation fails or times out
    }
  }

  const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    ...chosen,
    durationMs: Math.round(ended - started),
  };
}

interface LocalCharSlot {
  char: string;
  confidence: number;
  isSpace: boolean;
  zone?: string;
}

/**
 * Character-level Needleman-Wunsch alignment between local recognized character slots
 * and AI-OCR text. Used to resolve single-character disagreements by calibrated confidence
 * and 4-line zone consistency without blindly discarding the entire string.
 */
function alignAndMergeChars(
  localChars: LocalCharSlot[],
  aiText: string,
  aiConfidence: number
): { mergedText: string; avgConf: number; matchedRatio: number } | null {
  const cleanAi = aiText.trim();
  const lc = localChars.filter(c => !c.isSpace);
  const ac = cleanAi.split('').filter(ch => !/\s/.test(ch));
  if (lc.length === 0 || ac.length === 0) return null;

  // Avoid aligning wildly different length strings
  if (Math.abs(lc.length - ac.length) > Math.max(2, Math.floor(Math.max(lc.length, ac.length) * 0.45))) {
    return null;
  }

  const m = lc.length;
  const n = ac.length;
  const GAP = -1.1;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  const ptr: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  // 1 = diag, 2 = up (gap in ai), 3 = left (gap in local)
  for (let i = 1; i <= m; i++) {
    dp[i][0] = i * GAP;
    ptr[i][0] = 2;
  }
  for (let j = 1; j <= n; j++) {
    dp[0][j] = j * GAP;
    ptr[0][j] = 3;
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const a = lc[i - 1].char;
      const b = ac[j - 1];
      const subScore = a === b ? 2.2 : a.toLowerCase() === b.toLowerCase() ? 1.5 : -0.6;
      const diag = dp[i - 1][j - 1] + subScore;
      const up = dp[i - 1][j] + GAP;
      const left = dp[i][j - 1] + GAP;
      if (diag >= up && diag >= left) {
        dp[i][j] = diag;
        ptr[i][j] = 1;
      } else if (up >= left) {
        dp[i][j] = up;
        ptr[i][j] = 2;
      } else {
        dp[i][j] = left;
        ptr[i][j] = 3;
      }
    }
  }

  const aligned: Array<{ l: LocalCharSlot | null; a: string | null }> = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const step = ptr[i][j];
    if (step === 1 && i > 0 && j > 0) {
      aligned.push({ l: lc[i - 1], a: ac[j - 1] });
      i--;
      j--;
    } else if (step === 2 && i > 0) {
      aligned.push({ l: lc[i - 1], a: null });
      i--;
    } else {
      aligned.push({ l: null, a: ac[j - 1] });
      j--;
    }
  }
  aligned.reverse();

  // Preserve original word spaces from AI-OCR if present, otherwise from local spacing
  const aiWords = cleanAi.split(/\s+/).filter(Boolean);
  const spaceAfterAiIdx = new Set<number>();
  if (aiWords.length > 1) {
    let cursor = 0;
    for (let w = 0; w < aiWords.length - 1; w++) {
      cursor += aiWords[w].length;
      spaceAfterAiIdx.add(cursor - 1);
    }
  }

  const out: string[] = [];
  let confSum = 0;
  let exactMatches = 0;
  let aiCursor = -1;

  for (const pair of aligned) {
    if (pair.a !== null) aiCursor++;
    if (pair.l && pair.a !== null) {
      if (pair.l.char === pair.a) {
        exactMatches++;
        out.push(pair.a);
        confSum += Math.min(0.99, Math.max(pair.l.confidence, aiConfidence) * 0.72 + 0.28);
      } else if (pair.l.char.toLowerCase() === pair.a.toLowerCase()) {
        // Case-only difference: trust measured 4-line zone if strong
        const localHasStrongZone =
          pair.l.confidence >= 0.74 &&
          (pair.l.zone === 'upper_base' ||
            pair.l.zone === 'mid_base' ||
            pair.l.zone === 'mid_desc' ||
            pair.l.zone === 'full_desc');
        const pickLocal = localHasStrongZone && pair.l.confidence >= aiConfidence - 0.04;
        out.push(pickLocal ? pair.l.char : pair.a);
        confSum += Math.min(0.95, (pair.l.confidence + aiConfidence) * 0.5 + 0.08);
      } else {
        // Single-character disagreement: compare calibrated scores
        const localScore = pair.l.confidence * 0.96;
        const aiScore = aiConfidence * 1.1;
        const pickLocal = localScore > aiScore && pair.l.confidence >= 0.8;
        out.push(pickLocal ? pair.l.char : pair.a);
        confSum += pickLocal ? pair.l.confidence * 0.88 : Math.max(0.55, aiConfidence * 0.92);
      }
    } else if (pair.a !== null) {
      // Extra char seen by AI-OCR (e.g. missed thin stroke or split)
      out.push(pair.a);
      confSum += Math.max(0.52, aiConfidence * 0.86);
    } else if (pair.l && pair.l.confidence >= 0.82) {
      // Very high-confidence local char missed by AI-OCR
      out.push(pair.l.char);
      confSum += pair.l.confidence * 0.8;
    }

    if (pair.a !== null && spaceAfterAiIdx.has(aiCursor)) {
      out.push(' ');
    }
  }

  const mergedText = out.join('').replace(/\s+/g, ' ').trim();
  const denom = Math.max(m, n);
  return {
    mergedText,
    avgConf: out.filter(c => c !== ' ').length > 0 ? confSum / out.filter(c => c !== ' ').length : aiConfidence,
    matchedRatio: denom > 0 ? exactMatches / denom : 0,
  };
}

/**
 * Combines ① Custom stroke/shape model + ②a Deep Learning MLP + ③ 4-line/evidence scan
 * + ④ Built-in Neural OCR (Tesseract.js) + ⑤ Optional Gemini AI-OCR
 * into a single transparent final verdict using character-level alignment.
 */
export function buildHybridVerdict(
  local: HandwritingRecognitionResult | null,
  aiOcr: AiOcrResult | null,
  builtInOcr?: BuiltInOcrResult | null,
  trOcr?: TrOcrResult | null
): HybridRecognitionVerdict {
  const strokeText = local?.engineSummary?.strokeText || local?.text || '';
  const deepText = local?.engineSummary?.deepText || '';
  const localText = local?.text || '';
  const tessText = builtInOcr?.text?.trim() || null;
  const tessConf = builtInOcr && builtInOcr.text?.trim() ? builtInOcr.confidence : null;
  const trText = trOcr?.text?.trim() || null;
  const trConf = trOcr && trOcr.text?.trim() ? trOcr.confidence : null;
  const localConf =
    local && local.chars.length > 0
      ? local.chars.reduce((acc, c) => acc + c.confidence, 0) / local.chars.length
      : 0;

  if (!aiOcr || !aiOcr.text) {
    // Handwriting-specialist TrOCR gets priority consideration when available (best for cursive/connected words)
    if (trText && trConf !== null) {
      const normL = localText.replace(/\s+/g, '').toLowerCase();
      const normTr = trText.replace(/\s+/g, '').toLowerCase();
      const normT = tessText ? tessText.replace(/\s+/g, '').toLowerCase() : '';
      const tessAgreesTr = Boolean(normT && normT === normTr);
      if (localText && localText.trim() === trText) {
        return {
          finalText: trText,
          finalConfidence: Math.min(0.98, Math.max(localConf, trConf) * 0.72 + 0.28 + (tessAgreesTr ? 0.02 : 0)),
          agreement: 'full',
          strokeText,
          deepText,
          tesseractText: tessText,
          tesseractConfidence: tessConf,
          trOcrText: trText,
          trOcrConfidence: trConf,
          aiOcrText: null,
          aiOcrConfidence: null,
        };
      }
      if (normL && normL === normTr) {
        return {
          finalText: trText, // Already calibrated by 4-line case specialist
          finalConfidence: Math.min(0.95, (localConf + trConf) * 0.5 + 0.1),
          agreement: 'partial',
          strokeText,
          deepText,
          tesseractText: tessText,
          tesseractConfidence: tessConf,
          trOcrText: trText,
          trOcrConfidence: trConf,
          aiOcrText: null,
          aiOcrConfidence: null,
        };
      }
      // Prefer TrOCR when local stroke confidence is modest, or when TrOCR agrees with Tesseract
      if (!localText || tessAgreesTr || trConf >= localConf + 0.06 || localConf < 0.72) {
        return {
          finalText: trText,
          finalConfidence: Math.min(0.95, trConf + (tessAgreesTr ? 0.06 : 0)),
          agreement: 'ocr_preferred',
          strokeText,
          deepText,
          tesseractText: tessText,
          tesseractConfidence: tessConf,
          trOcrText: trText,
          trOcrConfidence: trConf,
          aiOcrText: null,
          aiOcrConfidence: null,
        };
      }
      return {
        finalText: localText.trim(),
        finalConfidence: Math.min(0.93, localConf),
        agreement: 'custom_preferred',
        strokeText,
        deepText,
        tesseractText: tessText,
        tesseractConfidence: tessConf,
        trOcrText: trText,
        trOcrConfidence: trConf,
        aiOcrText: null,
        aiOcrConfidence: null,
      };
    }

    if (tessText && tessConf !== null) {
      const normL = localText.replace(/\s+/g, '').toLowerCase();
      const normT = tessText.replace(/\s+/g, '').toLowerCase();
      if (localText && localText.trim() === tessText) {
        return {
          finalText: localText.trim(),
          finalConfidence: Math.min(0.98, Math.max(localConf, tessConf) * 0.72 + 0.28),
          agreement: 'full',
          strokeText,
          deepText,
          tesseractText: tessText,
          tesseractConfidence: tessConf,
          trOcrText: trText,
          trOcrConfidence: trConf,
          aiOcrText: null,
          aiOcrConfidence: null,
        };
      }
      if (normL && normL === normT) {
        return {
          finalText: tessConf >= localConf + 0.12 ? tessText : localText.trim(),
          finalConfidence: Math.min(0.93, (localConf + tessConf) * 0.5 + 0.08),
          agreement: 'partial',
          strokeText,
          deepText,
          tesseractText: tessText,
          tesseractConfidence: tessConf,
          trOcrText: trText,
          trOcrConfidence: trConf,
          aiOcrText: null,
          aiOcrConfidence: null,
        };
      }
      // If built-in OCR is clearly stronger (e.g. untrained or low-confidence custom stroke), trust it
      if (!localText || (tessConf >= 0.72 && tessConf > localConf + 0.14)) {
        return {
          finalText: tessText,
          finalConfidence: Math.min(0.93, tessConf),
          agreement: 'ocr_preferred',
          strokeText,
          deepText,
          tesseractText: tessText,
          tesseractConfidence: tessConf,
          trOcrText: trText,
          trOcrConfidence: trConf,
          aiOcrText: null,
          aiOcrConfidence: null,
        };
      }
      // Partial character alignment between local and built-in OCR
      if (local && local.chars.length > 0) {
        const aligned = alignAndMergeChars(
          local.chars.map(c => ({
            char: c.char,
            confidence: c.confidence,
            isSpace: c.char === ' ',
            zone: c.rulingZone,
          })),
          tessText,
          tessConf
        );
        if (aligned && aligned.mergedText && aligned.matchedRatio >= 0.4) {
          return {
            finalText: aligned.mergedText,
            finalConfidence: Math.min(0.94, aligned.avgConf),
            agreement: 'partial',
            strokeText,
            deepText,
            tesseractText: tessText,
            tesseractConfidence: tessConf,
            trOcrText: trText,
            trOcrConfidence: trConf,
            aiOcrText: null,
            aiOcrConfidence: null,
          };
        }
      }
    }
    return {
      finalText: localText,
      finalConfidence: localConf,
      agreement: 'custom_only',
      strokeText,
      deepText,
      tesseractText: tessText,
      tesseractConfidence: tessConf,
      trOcrText: trText,
      trOcrConfidence: trConf,
      aiOcrText: null,
      aiOcrConfidence: null,
    };
  }

  const normLocal = localText.replace(/\s+/g, '').toLowerCase();
  const normAi = aiOcr.text.replace(/\s+/g, '').toLowerCase();
  const normTess = tessText ? tessText.replace(/\s+/g, '').toLowerCase() : '';
  const normTr = trText ? trText.replace(/\s+/g, '').toLowerCase() : '';
  const tessAgreesAi = Boolean(normTess && normTess === normAi);
  const trAgreesAi = Boolean(normTr && normTr === normAi);
  const tessAgreesLocal = Boolean(normTess && normTess === normLocal);
  const trAgreesLocal = Boolean(normTr && normTr === normLocal);

  if (localText && localText.trim() === aiOcr.text.trim()) {
    return {
      finalText: localText.trim(),
      finalConfidence: Math.min(
        0.99,
        Math.max(localConf, aiOcr.confidence) * 0.72 +
          0.28 +
          (tessAgreesAi ? 0.015 : 0) +
          (trAgreesAi ? 0.02 : 0)
      ),
      agreement: 'full',
      strokeText,
      deepText,
      tesseractText: tessText,
      tesseractConfidence: tessConf,
      trOcrText: trText,
      trOcrConfidence: trConf,
      aiOcrText: aiOcr.text,
      aiOcrConfidence: aiOcr.confidence,
    };
  }

  if (normLocal && normLocal === normAi) {
    // Case-only difference: align per char so strong 4-line zones decide case accurately
    const localSlots: LocalCharSlot[] = (local?.chars || []).map(c => ({
      char: c.char,
      confidence: c.confidence,
      isSpace: c.char === ' ',
      zone: c.rulingZone,
    }));
    const aligned = localSlots.length > 0 ? alignAndMergeChars(localSlots, aiOcr.text, aiOcr.confidence) : null;
    const useAi = aiOcr.confidence >= localConf + 0.08;
    return {
      finalText: aligned?.mergedText || (useAi ? aiOcr.text.trim() : localText.trim()),
      finalConfidence: aligned
        ? Math.min(0.95, aligned.avgConf)
        : Math.min(0.95, (localConf + aiOcr.confidence) / 2 + 0.08),
      agreement: 'partial',
      strokeText,
      deepText,
      tesseractText: tessText,
      tesseractConfidence: tessConf,
      trOcrText: trText,
      trOcrConfidence: trConf,
      aiOcrText: aiOcr.text,
      aiOcrConfidence: aiOcr.confidence,
    };
  }

  // Majority vote tie-breaker when local OCR engines agree with custom stroke
  if (
    localText &&
    (tessAgreesLocal || trAgreesLocal) &&
    ((tessConf ?? 0) >= 0.65 || (trConf ?? 0) >= 0.72) &&
    localConf >= 0.7 &&
    aiOcr.confidence < 0.88
  ) {
    return {
      finalText: localText.trim(),
      finalConfidence: Math.min(0.95, Math.max(localConf, tessConf ?? 0, trConf ?? 0) * 0.96),
      agreement: 'custom_preferred',
      strokeText,
      deepText,
      tesseractText: tessText,
      tesseractConfidence: tessConf,
      trOcrText: trText,
      trOcrConfidence: trConf,
      aiOcrText: aiOcr.text,
      aiOcrConfidence: aiOcr.confidence,
    };
  }

  // Character-level alignment when both produced reasonably close transcriptions
  if (local && local.chars.length > 0) {
    const localSlots: LocalCharSlot[] = local.chars.map(c => ({
      char: c.char,
      confidence: c.confidence,
      isSpace: c.char === ' ',
      zone: c.rulingZone,
    }));
    const aligned = alignAndMergeChars(localSlots, aiOcr.text, aiOcr.confidence);
    if (aligned && aligned.mergedText && aligned.matchedRatio >= 0.35) {
      const agreedWithAi = aligned.mergedText === aiOcr.text.trim();
      const agreedWithLocal = aligned.mergedText === localText.trim();
      return {
        finalText: aligned.mergedText,
        finalConfidence: Math.min(
          0.97,
          aligned.avgConf + ((tessAgreesAi || trAgreesAi) && agreedWithAi ? 0.025 : 0)
        ),
        agreement: agreedWithLocal ? 'custom_preferred' : agreedWithAi ? 'ai_preferred' : 'partial',
        strokeText,
        deepText,
        tesseractText: tessText,
        tesseractConfidence: tessConf,
        trOcrText: trText,
        trOcrConfidence: trConf,
        aiOcrText: aiOcr.text,
        aiOcrConfidence: aiOcr.confidence,
      };
    }
  }

  // Fallback disagreement verdict
  const aiWeighted = aiOcr.confidence * (trAgreesAi ? 1.24 : tessAgreesAi ? 1.2 : 1.12);
  const customWeighted = localConf * 0.96;
  if (localText && customWeighted > aiWeighted && localConf >= 0.78) {
    return {
      finalText: localText.trim(),
      finalConfidence: Math.min(0.92, localConf * 0.85),
      agreement: 'custom_preferred',
      strokeText,
      deepText,
      tesseractText: tessText,
      tesseractConfidence: tessConf,
      trOcrText: trText,
      trOcrConfidence: trConf,
      aiOcrText: aiOcr.text,
      aiOcrConfidence: aiOcr.confidence,
    };
  }

  return {
    finalText: aiOcr.text.trim(),
    finalConfidence: Math.min(0.97, Math.max(0.55, aiOcr.confidence + (trAgreesAi ? 0.03 : 0))),
    agreement: 'ai_preferred',
    strokeText,
    deepText,
    tesseractText: tessText,
    tesseractConfidence: tessConf,
    trOcrText: trText,
    trOcrConfidence: trConf,
    aiOcrText: aiOcr.text,
    aiOcrConfidence: aiOcr.confidence,
  };
}
