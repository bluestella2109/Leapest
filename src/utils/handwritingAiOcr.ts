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
}

export interface HybridRecognitionVerdict {
  finalText: string;
  finalConfidence: number;
  agreement: 'full' | 'partial' | 'ai_preferred' | 'custom_preferred' | 'custom_only';
  strokeText: string;
  deepText: string;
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

export async function recognizeWithAiOcr(
  strokes: HandwritingStroke[],
  options: {
    mode: 'single_char' | 'text';
    rows?: RulingRowGeometry[];
    allowPunctuation?: boolean;
    signal?: AbortSignal;
  }
): Promise<AiOcrResult> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const base64 = renderStrokesToCleanPngBase64(strokes, options.rows);
  if (!base64) {
    throw new Error('手書きストロークが見つかりません');
  }

  const allowPunctuation = options.allowPunctuation ?? true;
  const rulingHint =
    options.rows && options.rows.length > 0
      ? options.mode === 'single_char'
        ? describeFourLinePlacementForOcr(strokes, options.rows)
        : describeWholeShapeForOcr(strokes, options.rows)
      : undefined;

  const res = await fetch('/api/ocr-handwriting', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: base64,
      mimeType: 'image/png',
      mode: options.mode,
      allowPunctuation,
      rulingHint,
    }),
    signal: options.signal,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `AI-OCR判定に失敗しました (HTTP ${res.status})`);
  }

  const sanitizeWordMode = (s: string) =>
    allowPunctuation ? s.trim() : s.replace(/['’\-`.,!?]/g, '').trim();

  const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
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
    durationMs: Math.round(ended - started),
  };
}

/**
 * Combines ① Custom stroke/shape model + ②a Deep Learning MLP + ②b Gemini AI-OCR
 * into a single transparent final verdict.
 */
export function buildHybridVerdict(
  local: HandwritingRecognitionResult | null,
  aiOcr: AiOcrResult | null
): HybridRecognitionVerdict {
  const strokeText = local?.engineSummary?.strokeText || local?.text || '';
  const deepText = local?.engineSummary?.deepText || '';
  const localText = local?.text || '';
  const localConf =
    local && local.chars.length > 0
      ? local.chars.reduce((acc, c) => acc + c.confidence, 0) / local.chars.length
      : 0;

  if (!aiOcr || !aiOcr.text) {
    return {
      finalText: localText,
      finalConfidence: localConf,
      agreement: 'custom_only',
      strokeText,
      deepText,
      aiOcrText: null,
      aiOcrConfidence: null,
    };
  }

  const normLocal = localText.replace(/\s+/g, '').toLowerCase();
  const normAi = aiOcr.text.replace(/\s+/g, '').toLowerCase();

  if (localText && localText.trim() === aiOcr.text.trim()) {
    return {
      finalText: localText.trim(),
      finalConfidence: Math.min(0.99, Math.max(localConf, aiOcr.confidence) * 0.72 + 0.28),
      agreement: 'full',
      strokeText,
      deepText,
      aiOcrText: aiOcr.text,
      aiOcrConfidence: aiOcr.confidence,
    };
  }

  if (normLocal && normLocal === normAi) {
    // Case-only difference: trust custom ruling zone when strong, else AI-OCR
    const useAi = aiOcr.confidence >= localConf + 0.08;
    return {
      finalText: useAi ? aiOcr.text.trim() : localText.trim(),
      finalConfidence: Math.min(0.95, (localConf + aiOcr.confidence) / 2 + 0.08),
      agreement: 'partial',
      strokeText,
      deepText,
      aiOcrText: aiOcr.text,
      aiOcrConfidence: aiOcr.confidence,
    };
  }

  // Disagreement: weigh AI-OCR + Deep Learning + custom stroke confidence transparently
  const aiWeighted = aiOcr.confidence * 1.12;
  const customWeighted = localConf * 0.96;
  if (localText && customWeighted > aiWeighted && localConf >= 0.78) {
    return {
      finalText: localText.trim(),
      finalConfidence: Math.min(0.92, localConf * 0.85),
      agreement: 'custom_preferred',
      strokeText,
      deepText,
      aiOcrText: aiOcr.text,
      aiOcrConfidence: aiOcr.confidence,
    };
  }

  return {
    finalText: aiOcr.text.trim(),
    finalConfidence: Math.min(0.96, Math.max(0.55, aiOcr.confidence)),
    agreement: 'ai_preferred',
    strokeText,
    deepText,
    aiOcrText: aiOcr.text,
    aiOcrConfidence: aiOcr.confidence,
  };
}
