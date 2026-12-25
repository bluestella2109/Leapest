import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import {
  PenTool as PenIcon,
  Pencil,
  Feather,
  Highlighter,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Eye,
  EyeOff,
  AlignCenterHorizontal,
  Plus,
  Minus,
  Hand,
  Sparkles,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  RefreshCw,
  Brain,
  GraduationCap,
} from 'lucide-react';
import {
  PenTool,
  PenSettings,
  PalmRejectionMode,
  PEN_COLORS,
  PEN_TOOL_META,
  RULING_HEIGHT_PX,
  RulingSpacing,
  HandwritingStroke,
  HandwritingPoint,
  RulingRowGeometry,
  buildRulingRows,
  resolveStrokeColor,
} from '../utils/handwritingStorage';
import {
  HandwritingRecognitionResult,
  HandwritingRecognitionStatus,
  RECOGNIZE_DEBOUNCE_MS,
  RECOGNITION_STATUS_LABEL,
  getRecognitionStrokes,
  preprocessHandwritingToJpeg,
  requestHandwritingRecognition,
  getCachedHandwritingRecognition,
  prewarmHandwritingEndpoint,
  isAbortLikeError,
} from '../utils/handwritingRecognition';
import {
  getTrainingCounts,
  getTrainingVersion,
  saveTrainingSampleFromStrokes,
  selectRelevantTrainingContext,
  subscribeHandwritingTraining,
} from '../utils/handwritingTraining';

/**
 * Shared module-level stylus detection timestamp so palm rejection works instantly
 * across ALL notebook rows and quiz pads the moment Apple Pencil is used once!
 */
let globalLastPenEventAt = 0;
let globalStylusSeen = false;

/** Deterministic pseudo-random helper so pencil texture never flickers on redraw */
function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: HandwritingStroke,
  isDark: boolean,
  scale: number
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  const color = resolveStrokeColor(stroke.colorId, isDark);
  const baseWidth = Math.max(1, stroke.width * scale);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const sx = (x: number) => x * scale;
  const sy = (y: number) => y * scale;

  if (stroke.tool === 'marker') {
    ctx.strokeStyle = color;
    ctx.globalAlpha = isDark ? 0.34 : 0.36;
    ctx.lineWidth = Math.max(8, baseWidth);
    ctx.beginPath();
    ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
    if (pts.length === 1) {
      ctx.lineTo(sx(pts[0].x) + 0.1, sy(pts[0].y));
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (sx(pts[i].x) + sx(pts[i + 1].x)) / 2;
        const my = (sy(pts[i].y) + sy(pts[i + 1].y)) / 2;
        ctx.quadraticCurveTo(sx(pts[i].x), sy(pts[i].y), mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(sx(last.x), sy(last.y));
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (stroke.tool === 'ballpoint') {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.96;
    ctx.lineWidth = baseWidth;
    ctx.beginPath();
    ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
    if (pts.length === 1) {
      ctx.fillStyle = color;
      ctx.arc(sx(pts[0].x), sy(pts[0].y), baseWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (sx(pts[i].x) + sx(pts[i + 1].x)) / 2;
        const my = (sy(pts[i].y) + sy(pts[i + 1].y)) / 2;
        ctx.quadraticCurveTo(sx(pts[i].x), sy(pts[i].y), mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(sx(last.x), sy(last.y));
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (stroke.tool === 'pencil') {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;

    if (pts.length === 1) {
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(sx(pts[0].x), sy(pts[0].y), baseWidth * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.globalAlpha = isDark ? 0.42 : 0.32;
    ctx.lineWidth = baseWidth * 1.18;
    ctx.beginPath();
    ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(sx(pts[i].x), sy(pts[i].y));
    }
    ctx.stroke();

    ctx.globalAlpha = isDark ? 0.72 : 0.62;
    let seedBase = 0;
    for (let i = 0; i < stroke.id.length; i++) seedBase += stroke.id.charCodeAt(i);
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const pressure = p1.p !== undefined && p1.p > 0 ? p1.p : 0.5;
      const w = Math.max(0.8, baseWidth * (0.65 + pressure * 0.55));
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(sx(p0.x), sy(p0.y));
      ctx.lineTo(sx(p1.x), sy(p1.y));
      ctx.stroke();

      const dist = Math.hypot(sx(p1.x) - sx(p0.x), sy(p1.y) - sy(p0.y));
      if (dist > 1.5) {
        const specks = Math.min(4, Math.ceil(dist / 5));
        for (let s = 0; s < specks; s++) {
          const r1 = hash01(seedBase + i * 17 + s * 7.3);
          const r2 = hash01(seedBase + i * 29 + s * 13.1);
          const r3 = hash01(seedBase + i * 41 + s * 3.7);
          const gx = sx(p0.x) + (sx(p1.x) - sx(p0.x)) * r1 + (r2 - 0.5) * w * 1.1;
          const gy = sy(p0.y) + (sy(p1.y) - sy(p0.y)) * r1 + (r3 - 0.5) * w * 1.1;
          ctx.globalAlpha = 0.25 + r2 * 0.35;
          ctx.fillRect(gx, gy, Math.max(0.9, w * 0.28), Math.max(0.9, w * 0.28));
        }
        ctx.globalAlpha = isDark ? 0.72 : 0.62;
      }
    }
    ctx.restore();
    return;
  }

  // Fountain pen: variable width by pressure and velocity (identical after reload because relative t & p are preserved!)
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.94;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(sx(pts[0].x), sy(pts[0].y), baseWidth * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  let prevWidth = baseWidth * 0.75;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const dist = Math.hypot(sx(p1.x) - sx(p0.x), sy(p1.y) - sy(p0.y));
    const dt = p0.t !== undefined && p1.t !== undefined ? Math.max(4, p1.t - p0.t) : 16;
    const speed = dist / dt;

    const hasRealPressure = p1.p !== undefined && p1.p > 0.01 && Math.abs(p1.p - 0.5) > 0.03;
    const targetWidth = hasRealPressure
      ? baseWidth * (0.42 + (p1.p ?? 0.5) * 1.15)
      : baseWidth * Math.max(0.45, Math.min(1.28, 1.22 - speed * 0.42));

    const w = prevWidth * 0.55 + targetWidth * 0.45;
    prevWidth = w;

    const dy = Math.abs(sy(p1.y) - sy(p0.y));
    const dx = Math.abs(sx(p1.x) - sx(p0.x));
    const nibFactor = 0.84 + (dy / (dx + dy + 0.01)) * 0.34;

    ctx.lineWidth = Math.max(1, w * nibFactor);
    ctx.beginPath();
    ctx.moveTo(sx(p0.x), sy(p0.y));
    ctx.lineTo(sx(p1.x), sy(p1.y));
    ctx.stroke();
  }
  ctx.restore();
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function strokeHitByEraser(
  stroke: HandwritingStroke,
  x: number,
  y: number,
  radius: number
): boolean {
  const hitRadius = radius + Math.max(2, stroke.width * 0.45);
  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    return Math.hypot(x - pts[0].x, y - pts[0].y) <= hitRadius;
  }
  for (let i = 1; i < pts.length; i++) {
    const d = pointToSegmentDistance(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    if (d <= hitRadius) return true;
  }
  return false;
}

function drawFourLineRuling(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rows: RulingRowGeometry[],
  isDark: boolean,
  options: {
    ghostText?: string;
    showCharGuides?: boolean;
  }
): void {
  ctx.fillStyle = isDark ? '#191327' : '#FFFDF8';
  ctx.fillRect(0, 0, width, height);

  const marginX = 16;
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(251, 113, 133, 0.14)' : 'rgba(225, 29, 72, 0.13)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(marginX, 0);
  ctx.lineTo(marginX, height);
  ctx.stroke();
  ctx.restore();

  for (const row of rows) {
    const xStart = 0;
    const xEnd = width;

    ctx.fillStyle = isDark ? 'rgba(139, 92, 246, 0.055)' : 'rgba(99, 102, 241, 0.042)';
    ctx.fillRect(xStart, row.mid, width, row.base - row.mid);

    if (options.showCharGuides) {
      const step = Math.max(28, (row.base - row.mid) * 1.45);
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(196, 181, 253, 0.12)' : 'rgba(79, 70, 229, 0.11)';
      ctx.setLineDash([2, 4]);
      ctx.lineWidth = 1;
      for (let gx = marginX + step; gx < width - 10; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, row.top);
        ctx.lineTo(gx, row.bottom);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(147, 197, 253, 0.34)' : 'rgba(59, 130, 246, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(xStart, row.top);
    ctx.lineTo(xEnd, row.top);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(196, 181, 253, 0.32)' : 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(xStart, row.mid);
    ctx.lineTo(xEnd, row.mid);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(251, 113, 133, 0.72)' : 'rgba(225, 29, 72, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xStart, row.base);
    ctx.lineTo(xEnd, row.base);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(147, 197, 253, 0.3)' : 'rgba(59, 130, 246, 0.38)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(xStart, row.bottom);
    ctx.lineTo(xEnd, row.bottom);
    ctx.stroke();
    ctx.restore();
  }

  if (options.ghostText && rows[0]) {
    const firstRow = rows[0];
    const xHeight = firstRow.base - firstRow.mid;
    const baseFontSize = Math.round(xHeight / 0.51);
    const maxTextWidth = Math.max(80, width - 56);

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = isDark ? 'rgba(226, 214, 255, 0.16)' : 'rgba(51, 65, 85, 0.14)';

    if (rows.length <= 1) {
      let effectiveSize = baseFontSize;
      ctx.font = `400 ${effectiveSize}px "Helvetica Neue", Arial, sans-serif`;
      const measured = ctx.measureText(options.ghostText).width;
      if (measured > maxTextWidth) {
        effectiveSize = Math.max(18, Math.floor((effectiveSize * maxTextWidth) / measured));
        ctx.font = `400 ${effectiveSize}px "Helvetica Neue", Arial, sans-serif`;
      }
      ctx.fillText(options.ghostText, 28, firstRow.base);
    } else {
      // Try base font size first; if text still exceeds rows, shrink slightly so everything fits cleanly
      let effectiveSize = baseFontSize;
      let lines: string[] = [];
      for (let attempt = 0; attempt < 6; attempt++) {
        ctx.font = `400 ${effectiveSize}px "Helvetica Neue", Arial, sans-serif`;
        const words = options.ghostText.split(/\s+/).filter(Boolean);
        if (words.length <= 1) {
          lines = [options.ghostText];
          if (ctx.measureText(options.ghostText).width <= maxTextWidth || effectiveSize <= 18) break;
          effectiveSize = Math.max(18, Math.floor(effectiveSize * 0.85));
          continue;
        }
        lines = [];
        let current = '';
        for (const w of words) {
          const candidate = current ? `${current} ${w}` : w;
          if (!current || ctx.measureText(candidate).width <= maxTextWidth) {
            current = candidate;
          } else {
            lines.push(current);
            current = w;
          }
        }
        if (current) lines.push(current);
        if (lines.length <= rows.length || effectiveSize <= 20) break;
        effectiveSize = Math.max(20, Math.floor(effectiveSize * 0.86));
      }

      const drawCount = Math.min(lines.length, rows.length);
      for (let i = 0; i < drawCount; i++) {
        const lineText =
          i === drawCount - 1 && lines.length > rows.length
            ? `${lines[i]} ${lines.slice(drawCount).join(' ')}`
            : lines[i];
        ctx.fillText(lineText, 28, rows[i].base, maxTextWidth);
      }
    }
    ctx.restore();
  }
}

export interface PenToolbarProps {
  settings: PenSettings;
  onChange: (next: PenSettings) => void;
  isDark: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onClear?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  hasContent?: boolean;
  showSpacingControl?: boolean;
  showGhostToggle?: boolean;
  showCharGuideToggle?: boolean;
  compact?: boolean;
  onOpenLearningMode?: () => void;
}

const TOOL_ORDER: PenTool[] = ['ballpoint', 'pencil', 'fountain', 'marker', 'eraser'];

function getToolIcon(tool: PenTool) {
  switch (tool) {
    case 'ballpoint':
      return PenIcon;
    case 'pencil':
      return Pencil;
    case 'fountain':
      return Feather;
    case 'marker':
      return Highlighter;
    case 'eraser':
      return Eraser;
  }
}

const PALM_MODE_CYCLE: PalmRejectionMode[] = ['auto', 'pen_only', 'all'];
const PALM_MODE_LABEL: Record<PalmRejectionMode, string> = {
  auto: '誤反応防止:自動',
  pen_only: 'Apple Pencil専用',
  all: '指でも書ける',
};

export const HandwritingPenToolbar: React.FC<PenToolbarProps> = ({
  settings,
  onChange,
  isDark,
  onUndo,
  onRedo,
  onClear,
  canUndo = false,
  canRedo = false,
  hasContent = false,
  showSpacingControl = false,
  showGhostToggle = true,
  showCharGuideToggle = true,
  compact = false,
  onOpenLearningMode,
}) => {
  const toolMeta = PEN_TOOL_META[settings.tool];
  const [trainingTotal, setTrainingTotal] = useState<number>(() => getTrainingCounts().total);

  useEffect(() => {
    setTrainingTotal(getTrainingCounts().total);
    return subscribeHandwritingTraining(() => {
      setTrainingTotal(getTrainingCounts().total);
    });
  }, []);

  const handleSelectTool = (tool: PenTool) => {
    const meta = PEN_TOOL_META[tool];
    onChange({
      ...settings,
      tool,
      width: meta.defaultWidth,
      colorId: tool === 'marker' && settings.colorId === 'black' ? 'gold' : settings.colorId,
    });
  };

  const handleCyclePalmMode = () => {
    const idx = PALM_MODE_CYCLE.indexOf(settings.palmRejection);
    const next = PALM_MODE_CYCLE[(idx + 1) % PALM_MODE_CYCLE.length];
    onChange({ ...settings, palmRejection: next });
  };

  const isPenLocked =
    settings.palmRejection === 'pen_only' ||
    (settings.palmRejection === 'auto' && (settings.stylusDetected || globalStylusSeen));

  return (
    <div
      className={`rounded-2xl border border-[#C9A45C]/45 dark:border-purple-800/60 bg-white/95 dark:bg-[#1C142D]/95 ${
        compact ? 'p-2 gap-2' : 'p-2.5 sm:p-3 gap-2.5'
      } flex flex-col shadow-xs`}
    >
      {/* Row 1: Pen tools + Undo/Redo/Clear */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="ペン種類">
          {TOOL_ORDER.map(tool => {
            const Icon = getToolIcon(tool);
            const active = settings.tool === tool;
            const meta = PEN_TOOL_META[tool];
            return (
              <button
                key={tool}
                type="button"
                onClick={() => handleSelectTool(tool)}
                title={meta.desc}
                aria-pressed={active}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap min-h-[34px] ${
                  active
                    ? tool === 'eraser'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-purple-600 text-white shadow-xs'
                    : 'bg-purple-50/80 dark:bg-[#261B3F] text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-[#312352]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {(onUndo || onRedo || onClear) && (
          <div className="flex items-center gap-1">
            {onUndo && (
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="1画戻す"
                aria-label="1画戻す"
                className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/70 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44] disabled:opacity-35 transition cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            )}
            {onRedo && (
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                title="やり直す"
                aria-label="やり直す"
                className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/70 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44] disabled:opacity-35 transition cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            )}
            {onClear && (
              <button
                type="button"
                onClick={onClear}
                disabled={!hasContent}
                title="全消去"
                aria-label="全消去"
                className="px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-35 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>消去</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Row 2: Color swatches + Width slider + Palm rejection & Guide toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1.5 border-t border-purple-100 dark:border-purple-900/50">
        {/* Colors */}
        <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="インクの色">
          <span className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/75 mr-0.5">
            色
          </span>
          {PEN_COLORS.map(c => {
            const active = settings.colorId === c.id;
            const displayHex = isDark ? c.darkHex : c.lightHex;
            return (
              <button
                key={c.id}
                type="button"
                disabled={settings.tool === 'eraser'}
                onClick={() => onChange({ ...settings, colorId: c.id })}
                title={c.label}
                aria-label={`${c.label}インク`}
                aria-pressed={active}
                className={`w-6 h-6 rounded-full border-2 transition cursor-pointer disabled:opacity-35 flex items-center justify-center ${
                  active
                    ? 'border-purple-600 dark:border-[#E4C988] scale-110 ring-2 ring-purple-400/35'
                    : 'border-white dark:border-[#2C2047] shadow-xs hover:scale-105'
                }`}
                style={{ backgroundColor: displayHex }}
              />
            );
          })}
        </div>

        {/* Width control */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/75 whitespace-nowrap">
            太さ
          </span>
          <input
            type="range"
            min={toolMeta.widthMin}
            max={toolMeta.widthMax}
            step={0.5}
            value={Math.max(toolMeta.widthMin, Math.min(toolMeta.widthMax, settings.width))}
            onChange={e => onChange({ ...settings, width: Number(e.target.value) })}
            aria-label="ペンの太さ"
            className="w-20 sm:w-24 accent-purple-600 cursor-pointer"
          />
          <span
            className="rounded-full shrink-0 border border-black/10 dark:border-white/20"
            style={{
              width: Math.max(6, Math.min(20, settings.width * 1.3)),
              height: Math.max(6, Math.min(20, settings.width * 1.3)),
              backgroundColor:
                settings.tool === 'eraser'
                  ? isDark
                    ? '#475569'
                    : '#CBD5E1'
                  : resolveStrokeColor(settings.colorId, isDark),
              opacity: settings.tool === 'marker' ? 0.45 : settings.tool === 'pencil' ? 0.72 : 1,
            }}
          />
        </div>

        {/* Palm rejection, Guides & Spacing */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleCyclePalmMode}
            title="タップで切替: 誤反応防止(自動) → Apple Pencil専用 → 指でも書ける"
            className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition cursor-pointer whitespace-nowrap ${
              isPenLocked
                ? 'bg-emerald-50 dark:bg-emerald-950/45 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                : settings.palmRejection === 'all'
                ? 'border-purple-200/80 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300'
                : 'bg-purple-50 dark:bg-purple-900/35 border-purple-300 dark:border-purple-700 text-purple-800 dark:text-purple-200'
            }`}
          >
            <Hand className="w-3 h-3 shrink-0" />
            <span>
              {settings.palmRejection === 'auto' && isPenLocked
                ? 'ペン専用(小指ガード中)'
                : PALM_MODE_LABEL[settings.palmRejection]}
            </span>
          </button>

          {showGhostToggle && (
            <button
              type="button"
              onClick={() => onChange({ ...settings, showGhostGuide: !settings.showGhostGuide })}
              aria-pressed={settings.showGhostGuide}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition cursor-pointer ${
                settings.showGhostGuide
                  ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-800 dark:text-purple-200'
                  : 'border-purple-200/80 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300 hover:border-purple-400'
              }`}
              title="うすいお手本文字を4本線上に重ねて表示"
            >
              {settings.showGhostGuide ? (
                <Eye className="w-3 h-3" />
              ) : (
                <EyeOff className="w-3 h-3" />
              )}
              <span>お手本</span>
            </button>
          )}

          {showCharGuideToggle && (
            <button
              type="button"
              onClick={() => onChange({ ...settings, showCharGuides: !settings.showCharGuides })}
              aria-pressed={settings.showCharGuides}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition cursor-pointer ${
                settings.showCharGuides
                  ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-800 dark:text-purple-200'
                  : 'border-purple-200/80 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300 hover:border-purple-400'
              }`}
              title="文字幅のうすい縦ガイド線を表示"
            >
              <AlignCenterHorizontal className="w-3 h-3" />
              <span>文字枠</span>
            </button>
          )}

          {showSpacingControl && (
            <div className="flex items-center rounded-lg border border-purple-200/80 dark:border-purple-800/60 overflow-hidden">
              {(['compact', 'normal', 'large'] as RulingSpacing[]).map(sp => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onChange({ ...settings, rulingSpacing: sp })}
                  className={`px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                    settings.rulingSpacing === sp
                      ? 'bg-purple-600 text-white'
                      : 'text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-[#2A1E44]'
                  }`}
                >
                  {sp === 'compact' ? '小' : sp === 'normal' ? '中' : '大'}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => onChange({ ...settings, autoRecognize: !settings.autoRecognize })}
            aria-pressed={settings.autoRecognize}
            title="書き終わり0.2秒後に自動で文字認識"
            className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition cursor-pointer whitespace-nowrap ${
              settings.autoRecognize
                ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-800 dark:text-purple-200'
                : 'border-purple-200/80 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300 hover:border-purple-400'
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>自動認識</span>
          </button>

          {onOpenLearningMode && (
            <button
              type="button"
              onClick={onOpenLearningMode}
              title="書いた文字を覚えさせて認識精度をアップ"
              className="px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap"
            >
              <Brain className="w-3 h-3 shrink-0" />
              <span>学習モード</span>
              {trainingTotal > 0 && (
                <span className="px-1 rounded-full bg-emerald-600 text-white text-[9px] font-mono leading-4 min-w-[14px] text-center">
                  {trainingTotal}
                </span>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export interface HandwritingPadProps {
  strokes: HandwritingStroke[];
  onStrokesChange: (next: HandwritingStroke[]) => void;
  penSettings: PenSettings;
  onPenSettingsChange?: (next: PenSettings) => void;
  isDark: boolean;
  rowCount?: number;
  allowResizeRows?: boolean;
  onRowCountChange?: (next: number) => void;
  ghostText?: string;
  forceHideGhost?: boolean;
  showToolbar?: boolean;
  compactToolbar?: boolean;
  showSpacingControl?: boolean;
  showGhostToggle?: boolean;
  disabled?: boolean;
  /** Immutable row height (px) recorded when saved strokes were originally written */
  sourceRowHeight?: number;
  /** Legacy fallback if an older saved entry didn't store rowHeight */
  sourceCanvasHeight?: number;
  sourceRowCount?: number;
  /** Called only when drawing creates/modifies strokes so parent saves exact coordinate metadata */
  onCommitMetadata?: (meta: { width: number; height: number; rowHeight: number }) => void;
  placeholder?: string;
  className?: string;
  /** Enable automatic 200ms debounced handwriting recognition (defaults to true) */
  enableRecognition?: boolean;
  /** Compact recognition bar layout for list rows */
  compactRecognition?: boolean;
  /** Called whenever a fresh recognition result arrives or clears */
  onRecognitionResult?: (result: HandwritingRecognitionResult | null) => void;
  /** Called when the user taps one of the alternative candidate chips */
  onSelectCandidate?: (candidate: string) => void;
  /** Optional known label used only to pre-fill the manual "教える" correction box (never sent to OCR!) */
  suggestedLabel?: string;
  /** Optional external callback to open the Handwriting Learning Mode modal */
  onOpenLearningMode?: () => void;
  /** Fixed black ballpoint quest mode: removes all pen/color/guide/auto controls and keeps only undo/redo/clear */
  quizFixedMode?: boolean;
  /** Called whenever recognition status transitions */
  onRecognitionStatusChange?: (status: HandwritingRecognitionStatus) => void;
}

export const HandwritingPad: React.FC<HandwritingPadProps> = ({
  strokes,
  onStrokesChange,
  penSettings,
  onPenSettingsChange,
  isDark,
  rowCount = 1,
  allowResizeRows = false,
  onRowCountChange,
  ghostText,
  forceHideGhost = false,
  showToolbar = false,
  compactToolbar = false,
  showSpacingControl = false,
  showGhostToggle = true,
  disabled = false,
  sourceRowHeight,
  sourceCanvasHeight,
  sourceRowCount,
  onCommitMetadata,
  placeholder,
  className = '',
  enableRecognition = true,
  compactRecognition = false,
  onRecognitionResult,
  onSelectCandidate,
  suggestedLabel,
  onOpenLearningMode,
  quizFixedMode = false,
  onRecognitionStatusChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [containerWidth, setContainerWidth] = useState<number>(520);
  const [redoStack, setRedoStack] = useState<HandwritingStroke[][]>([]);
  const [undoStack, setUndoStack] = useState<HandwritingStroke[][]>([]);

  const [recognitionStatus, setRecognitionStatus] = useState<HandwritingRecognitionStatus>('idle');
  const [recognitionResult, setRecognitionResult] = useState<HandwritingRecognitionResult | null>(null);
  const [recognitionError, setRecognitionError] = useState<string | null>(null);
  const [copiedWord, setCopiedWord] = useState<string | null>(null);
  const [waitingCycleKey, setWaitingCycleKey] = useState<number>(0);
  const [teachOpen, setTeachOpen] = useState<boolean>(false);
  const [teachInput, setTeachInput] = useState<string>('');
  const [teachSavedLabel, setTeachSavedLabel] = useState<string | null>(null);
  const teachSavedTimerRef = useRef<number | null>(null);

  const debounceTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRequestIdRef = useRef<number>(0);
  const copyFeedbackTimerRef = useRef<number | null>(null);
  const onRecognitionResultRef = useRef(onRecognitionResult);
  onRecognitionResultRef.current = onRecognitionResult;
  const onRecognitionStatusChangeRef = useRef(onRecognitionStatusChange);
  onRecognitionStatusChangeRef.current = onRecognitionStatusChange;

  useEffect(() => {
    onRecognitionStatusChangeRef.current?.(recognitionStatus);
  }, [recognitionStatus]);

  const activeStrokeRef = useRef<HandwritingStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string | null>(null);
  const lastTouchStrokeRef = useRef<{ id: string; at: number; prevStrokes: HandwritingStroke[] } | null>(null);
  const erasedDuringDragRef = useRef<boolean>(false);
  const strokeStartSnapshotRef = useRef<HandwritingStroke[] | null>(null);

  const strokesRef = useRef<HandwritingStroke[]>(strokes);
  strokesRef.current = strokes;

  const cancelPendingRecognition = useCallback((resetToIdle = false) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    recognitionRequestIdRef.current += 1;
    if (resetToIdle) {
      setRecognitionStatus('idle');
    }
  }, []);

  const runRecognitionNow = useCallback(
    async (targetStrokes: HandwritingStroke[]) => {
      if (!enableRecognition) return;
      cancelPendingRecognition(false);

      const drawable = getRecognitionStrokes(targetStrokes);
      if (drawable.length === 0) {
        setRecognitionStatus('idle');
        setRecognitionResult(null);
        setRecognitionError(null);
        onRecognitionResultRef.current?.(null);
        return;
      }

      // Instant 0ms cache hit for repeated / undo-redo identical strokes (versioned by training data!)
      const trainingCtx = selectRelevantTrainingContext(targetStrokes);
      const trainingVersion = trainingCtx?.version ?? getTrainingVersion();
      const cached = getCachedHandwritingRecognition(targetStrokes, trainingVersion);
      if (cached) {
        setRecognitionResult(cached);
        setRecognitionError(null);
        setRecognitionStatus('done');
        onRecognitionResultRef.current?.(cached);
        return;
      }

      const preprocessed = preprocessHandwritingToJpeg(targetStrokes);
      if (!preprocessed) {
        setRecognitionStatus('idle');
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqId = ++recognitionRequestIdRef.current;

      setRecognitionStatus('recognizing');
      setRecognitionError(null);

      try {
        const result = await requestHandwritingRecognition(
          preprocessed,
          controller.signal,
          trainingCtx
        );
        if (reqId !== recognitionRequestIdRef.current) return;
        abortControllerRef.current = null;
        setRecognitionResult(result);
        setRecognitionStatus('done');
        onRecognitionResultRef.current?.(result);
      } catch (err: unknown) {
        if (reqId !== recognitionRequestIdRef.current) return;
        abortControllerRef.current = null;
        if (isAbortLikeError(err, controller.signal)) return;
        const msg = err instanceof Error ? err.message : '文字認識に失敗しました。';
        setRecognitionError(msg);
        setRecognitionStatus('error');
      }
    },
    [enableRecognition, cancelPendingRecognition]
  );

  const scheduleRecognition = useCallback(
    (targetStrokes: HandwritingStroke[]) => {
      if (!enableRecognition || !penSettings.autoRecognize) return;
      cancelPendingRecognition(false);

      const drawable = getRecognitionStrokes(targetStrokes);
      if (drawable.length === 0) {
        setRecognitionStatus('idle');
        setRecognitionResult(null);
        setRecognitionError(null);
        onRecognitionResultRef.current?.(null);
        return;
      }

      setRecognitionError(null);
      if (RECOGNIZE_DEBOUNCE_MS <= 0) {
        void runRecognitionNow(targetStrokes);
        return;
      }
      setWaitingCycleKey(k => k + 1);
      setRecognitionStatus('waiting');
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void runRecognitionNow(targetStrokes);
      }, RECOGNIZE_DEBOUNCE_MS);
    },
    [enableRecognition, penSettings.autoRecognize, cancelPendingRecognition, runRecognitionNow]
  );

  const handleOpenTeach = useCallback(() => {
    setTeachInput(suggestedLabel?.trim() || recognitionResult?.recognizedWord || '');
    setTeachOpen(true);
  }, [suggestedLabel, recognitionResult]);

  const handleSaveInlineTeach = useCallback(() => {
    const label = teachInput.trim();
    if (!label || strokesRef.current.length === 0) return;
    const saved = saveTrainingSampleFromStrokes(
      label,
      strokesRef.current,
      recognitionResult?.recognizedWord
    );
    if (!saved) return;
    const updatedRes: HandwritingRecognitionResult = {
      recognizedWord: label,
      confidence: 1,
      candidates: recognitionResult
        ? [
            recognitionResult.recognizedWord,
            ...recognitionResult.candidates,
          ]
            .filter(w => w && w.toLowerCase() !== label.toLowerCase())
            .slice(0, 3)
        : [],
    };
    setRecognitionResult(updatedRes);
    setRecognitionStatus('done');
    onRecognitionResultRef.current?.(updatedRes);
    setTeachOpen(false);
    setTeachSavedLabel(label);
    if (teachSavedTimerRef.current !== null) {
      window.clearTimeout(teachSavedTimerRef.current);
    }
    teachSavedTimerRef.current = window.setTimeout(() => {
      setTeachSavedLabel(null);
    }, 2000);
  }, [teachInput, recognitionResult]);

  const handleCopyText = useCallback(async (word: string) => {
    const text = word.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } catch {}
      document.body.removeChild(textarea);
    }
    setCopiedWord(text);
    if (copyFeedbackTimerRef.current !== null) {
      window.clearTimeout(copyFeedbackTimerRef.current);
    }
    copyFeedbackTimerRef.current = window.setTimeout(() => {
      setCopiedWord(null);
    }, 1500);
  }, []);

  // Warm up recognition endpoint once on mount & cancel timers/requests on unmount
  useEffect(() => {
    if (enableRecognition) {
      prewarmHandwritingEndpoint();
    }
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (copyFeedbackTimerRef.current !== null) {
        window.clearTimeout(copyFeedbackTimerRef.current);
      }
      if (teachSavedTimerRef.current !== null) {
        window.clearTimeout(teachSavedTimerRef.current);
      }
    };
  }, [enableRecognition]);

  // Reset recognition cleanly whenever strokes become empty (e.g., parent clears/resets)
  useEffect(() => {
    if (strokes.length === 0 && (recognitionResult || recognitionError || recognitionStatus !== 'idle')) {
      cancelPendingRecognition(true);
      setRecognitionResult(null);
      setRecognitionError(null);
      onRecognitionResultRef.current?.(null);
    }
  }, [strokes.length, recognitionResult, recognitionError, recognitionStatus, cancelPendingRecognition]);

  const currentRowHeight = RULING_HEIGHT_PX[penSettings.rulingSpacing];
  const logicalHeight = Math.max(currentRowHeight, rowCount * currentRowHeight + 8);
  const rows = useMemo(() => buildRulingRows(rowCount, currentRowHeight, 4), [rowCount, currentRowHeight]);

  /**
   * Distortion-free UNIFORM scale factor anchored to the 4-line row height!
   * Even if window width changes, iPad rotates, or user switches list/focus mode,
   * letters keep their EXACT original proportions, slant, curves, and stroke thickness.
   */
  const referenceRowHeight = useMemo(() => {
    if (sourceRowHeight && sourceRowHeight > 16) return sourceRowHeight;
    if (sourceCanvasHeight && sourceCanvasHeight > 16 && sourceRowCount && sourceRowCount > 0) {
      return Math.max(30, (sourceCanvasHeight - 8) / sourceRowCount);
    }
    return currentRowHeight;
  }, [sourceRowHeight, sourceCanvasHeight, sourceRowCount, currentRowHeight]);

  const uniformScale = strokes.length > 0 ? currentRowHeight / Math.max(1, referenceRowHeight) : 1;

  // Observe container width for sharp DPI canvas without stretching strokes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const nextW = Math.max(180, Math.floor(el.getBoundingClientRect().width));
      setContainerWidth(nextW);
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Draw 4-line English ruling background layer
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.floor(containerWidth * dpr);
    canvas.height = Math.floor(logicalHeight * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFourLineRuling(ctx, containerWidth, logicalHeight, rows, isDark, {
      ghostText:
        !forceHideGhost && penSettings.showGhostGuide && ghostText ? ghostText : undefined,
      showCharGuides: penSettings.showCharGuides,
    });
  }, [
    containerWidth,
    logicalHeight,
    rows,
    isDark,
    ghostText,
    forceHideGhost,
    penSettings.showGhostGuide,
    penSettings.showCharGuides,
  ]);

  const redrawInkLayer = useCallback(
    (list: HandwritingStroke[], active: HandwritingStroke | null) => {
      const canvas = inkCanvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const targetW = Math.floor(containerWidth * dpr);
      const targetH = Math.floor(logicalHeight * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, containerWidth, logicalHeight);

      for (const s of list) {
        if (s.tool === 'marker') renderStroke(ctx, s, isDark, uniformScale);
      }
      if (active && active.tool === 'marker') {
        renderStroke(ctx, active, isDark, uniformScale);
      }

      for (const s of list) {
        if (s.tool !== 'marker') renderStroke(ctx, s, isDark, uniformScale);
      }
      if (active && active.tool !== 'marker') {
        renderStroke(ctx, active, isDark, uniformScale);
      }
    },
    [containerWidth, logicalHeight, uniformScale, isDark]
  );

  useEffect(() => {
    redrawInkLayer(strokes, activeStrokeRef.current);
  }, [strokes, redrawInkLayer]);

  /**
   * Smart Apple Pencil / Palm Rejection filter.
   * Rejects pinky/palm resting contacts reliably on iPad Safari and stylus tablets.
   */
  const shouldRejectTouch = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>): boolean => {
      if (e.pointerType !== 'touch') return false;

      // Always reject touch in pen_only mode
      if (penSettings.palmRejection === 'pen_only') return true;

      // In 'auto' mode, once a stylus is detected (this session OR remembered), lock out touch completely
      if (penSettings.palmRejection === 'auto') {
        if (penSettings.stylusDetected || globalStylusSeen) return true;
        // Brief safety window after any recent pen event
        if (Date.now() - globalLastPenEventAt < 900) return true;
      }

      // Even before first pen event (or in 'all' mode), reject broad palm/pinky-side contact patches!
      const contactW = (e as unknown as PointerEvent).width || 0;
      const contactH = (e as unknown as PointerEvent).height || 0;
      if (contactW > 30 || contactH > 30) return true;

      return false;
    },
    [penSettings.palmRejection, penSettings.stylusDetected]
  );

  const registerPenActivity = useCallback(() => {
    const now = Date.now();
    globalLastPenEventAt = now;
    if (!globalStylusSeen) {
      globalStylusSeen = true;
    }
    if (!penSettings.stylusDetected && onPenSettingsChange) {
      onPenSettingsChange({ ...penSettings, stylusDetected: true });
    }
  }, [penSettings, onPenSettingsChange]);

  const toStrokePoint = (e: React.PointerEvent<HTMLCanvasElement>): HandwritingPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const inv = 1 / Math.max(0.05, uniformScale);
    return {
      x: (e.clientX - rect.left) * inv,
      y: (e.clientY - rect.top) * inv,
      p: e.pointerType === 'pen' ? e.pressure : 0.5,
      t: Date.now(),
    };
  };

  const commitStrokes = useCallback(
    (nextStrokes: HandwritingStroke[]) => {
      onStrokesChange(nextStrokes);
      onCommitMetadata?.({
        width: containerWidth,
        height: logicalHeight,
        rowHeight: strokesRef.current.length === 0 ? currentRowHeight : referenceRowHeight,
      });
    },
    [onStrokesChange, onCommitMetadata, containerWidth, logicalHeight, currentRowHeight, referenceRowHeight]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // 1. Apple Pencil landed! Cancel ANY accidental pinky/palm touch stroke immediately.
    if (e.pointerType === 'pen') {
      registerPenActivity();

      // If a stray pinky touch stroke is currently in progress, throw it away!
      if (activePointerTypeRef.current === 'touch' && activeStrokeRef.current) {
        activeStrokeRef.current = null;
        activePointerIdRef.current = null;
        activePointerTypeRef.current = null;
        redrawInkLayer(strokesRef.current, null);
      }

      // If a stray pinky touch stroke finished moments ago (< 700ms before pen landed), roll it back!
      const recentTouch = lastTouchStrokeRef.current;
      if (recentTouch && Date.now() - recentTouch.at < 700) {
        const cleaned = strokesRef.current.filter(s => s.id !== recentTouch.id);
        if (cleaned.length !== strokesRef.current.length) {
          commitStrokes(cleaned);
          redrawInkLayer(cleaned, null);
        }
        lastTouchStrokeRef.current = null;
      }
    } else if (shouldRejectTouch(e)) {
      return;
    }

    // 2. Ignore secondary simultaneous pointers (palm resting while writing)
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
      return;
    }

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    activePointerIdRef.current = e.pointerId;
    activePointerTypeRef.current = e.pointerType;

    // Immediately abort any waiting timer or in-flight recognition request on new stroke start
    if (enableRecognition) {
      cancelPendingRecognition(true);
      setRecognitionError(null);
    }

    const pt = toStrokePoint(e);

    if (penSettings.tool === 'eraser') {
      strokeStartSnapshotRef.current = strokesRef.current;
      erasedDuringDragRef.current = false;
      const radius = Math.max(10, penSettings.width * 0.75);
      const remaining = strokesRef.current.filter(s => !strokeHitByEraser(s, pt.x, pt.y, radius));
      if (remaining.length !== strokesRef.current.length) {
        erasedDuringDragRef.current = true;
        commitStrokes(remaining);
        redrawInkLayer(remaining, null);
      }
      return;
    }

    const newStroke: HandwritingStroke = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      tool: penSettings.tool,
      colorId: penSettings.colorId,
      width: penSettings.width / Math.max(0.05, uniformScale),
      points: [pt],
    };
    activeStrokeRef.current = newStroke;
    redrawInkLayer(strokesRef.current, newStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || activePointerIdRef.current !== e.pointerId) return;
    if (e.pointerType === 'pen') {
      globalLastPenEventAt = Date.now();
    } else if (e.pointerType === 'touch' && shouldRejectTouch(e)) {
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      activePointerTypeRef.current = null;
      redrawInkLayer(strokesRef.current, null);
      return;
    }
    e.preventDefault();

    const pt = toStrokePoint(e);

    if (penSettings.tool === 'eraser') {
      const radius = Math.max(10, penSettings.width * 0.75);
      const remaining = strokesRef.current.filter(s => !strokeHitByEraser(s, pt.x, pt.y, radius));
      if (remaining.length !== strokesRef.current.length) {
        erasedDuringDragRef.current = true;
        commitStrokes(remaining);
        redrawInkLayer(remaining, null);
      }
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;

    const native = e.nativeEvent as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] };
    if (typeof native.getCoalescedEvents === 'function') {
      const rect = e.currentTarget.getBoundingClientRect();
      const inv = 1 / Math.max(0.05, uniformScale);
      const coalesced = native.getCoalescedEvents();
      if (coalesced.length > 0) {
        for (const ce of coalesced) {
          active.points.push({
            x: (ce.clientX - rect.left) * inv,
            y: (ce.clientY - rect.top) * inv,
            p: ce.pointerType === 'pen' ? ce.pressure : 0.5,
            t: Date.now(),
          });
        }
      } else {
        active.points.push(pt);
      }
    } else {
      active.points.push(pt);
    }

    redrawInkLayer(strokesRef.current, active);
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'pen') {
      globalLastPenEventAt = Date.now();
    }
    if (activePointerIdRef.current !== e.pointerId) return;
    const endedType = activePointerTypeRef.current;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    if (penSettings.tool === 'eraser') {
      if (erasedDuringDragRef.current && strokeStartSnapshotRef.current) {
        setUndoStack(prev => [...prev.slice(-29), strokeStartSnapshotRef.current!]);
        setRedoStack([]);
        scheduleRecognition(strokesRef.current);
      }
      erasedDuringDragRef.current = false;
      strokeStartSnapshotRef.current = null;
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;

    const prevStrokes = strokesRef.current;
    const nextStrokes = [...prevStrokes, active];

    if (endedType === 'touch') {
      lastTouchStrokeRef.current = { id: active.id, at: Date.now(), prevStrokes };
    } else {
      lastTouchStrokeRef.current = null;
    }

    setUndoStack(prev => [...prev.slice(-29), prevStrokes]);
    setRedoStack([]);
    commitStrokes(nextStrokes);
    redrawInkLayer(nextStrokes, null);
    scheduleRecognition(nextStrokes);
  };

  const handleUndo = useCallback(() => {
    if (undoStack.length > 0) {
      const previous = undoStack[undoStack.length - 1];
      setUndoStack(prev => prev.slice(0, -1));
      setRedoStack(prev => [...prev.slice(-29), strokesRef.current]);
      commitStrokes(previous);
      scheduleRecognition(previous);
    } else if (strokesRef.current.length > 0) {
      const previous = strokesRef.current.slice(0, -1);
      setRedoStack(prev => [...prev.slice(-29), strokesRef.current]);
      commitStrokes(previous);
      scheduleRecognition(previous);
    }
  }, [undoStack, commitStrokes, scheduleRecognition]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(prev => prev.slice(0, -1));
    setUndoStack(prev => [...prev.slice(-29), strokesRef.current]);
    commitStrokes(next);
    scheduleRecognition(next);
  }, [redoStack, commitStrokes, scheduleRecognition]);

  const handleClear = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    cancelPendingRecognition(true);
    setRecognitionResult(null);
    setRecognitionError(null);
    onRecognitionResultRef.current?.(null);
    setUndoStack(prev => [...prev.slice(-29), strokesRef.current]);
    setRedoStack([]);
    onStrokesChange([]);
  }, [onStrokesChange, cancelPendingRecognition]);

  const canUndo = undoStack.length > 0 || strokes.length > 0;
  const canRedo = redoStack.length > 0;

  return (
    <div className={`space-y-2 ${className}`}>
      {quizFixedMode ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#C9A45C]/45 dark:border-purple-800/60 bg-white/90 dark:bg-[#1B142C]/90 px-3 py-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#241738] dark:text-[#F7F3FF] select-none">
            <span className="inline-block w-3 h-3 rounded-full bg-[#1F1A2E] dark:bg-[#F3EEFF] ring-1 ring-black/15 dark:ring-white/25" />
            <span>黒・ボールペン</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="1画戻す"
              aria-label="1画戻す"
              className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44] disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="やり直す"
              aria-label="やり直す"
              className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44] disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokes.length === 0}
              title="消去"
              aria-label="消去"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800/80 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-35 disabled:cursor-not-allowed text-[11px] font-bold transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>消去</span>
            </button>
          </div>
        </div>
      ) : (
        showToolbar &&
        onPenSettingsChange && (
          <HandwritingPenToolbar
            settings={penSettings}
            onChange={onPenSettingsChange}
            isDark={isDark}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onClear={handleClear}
            canUndo={canUndo}
            canRedo={canRedo}
            hasContent={strokes.length > 0}
            showSpacingControl={showSpacingControl}
            showGhostToggle={showGhostToggle}
            compact={compactToolbar}
            onOpenLearningMode={onOpenLearningMode}
          />
        )
      )}

      <div
        ref={containerRef}
        className={`relative w-full rounded-2xl overflow-hidden border-2 transition-all duration-200 shadow-inner ${
          disabled
            ? 'border-purple-200 dark:border-purple-900/50 opacity-90'
            : recognitionStatus === 'recognizing'
            ? 'border-purple-500 dark:border-purple-400 animate-hw-frame-pulse'
            : recognitionStatus === 'waiting'
            ? 'border-amber-400/90 dark:border-amber-500/80 shadow-[0_0_0_2px_rgba(251,191,36,0.2)]'
            : recognitionStatus === 'done'
            ? 'border-emerald-400/80 dark:border-emerald-500/70'
            : recognitionStatus === 'error'
            ? 'border-rose-400/85 dark:border-rose-500/75'
            : 'border-[#C9A45C]/65 dark:border-purple-700/70 focus-within:border-purple-500'
        }`}
        style={{ height: logicalHeight }}
      >
        {/* Top edge visual countdown / active scanning shimmer bar */}
        {enableRecognition && recognitionStatus === 'waiting' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-amber-200/50 dark:bg-amber-900/40 z-10 overflow-hidden">
            <div
              key={`hw-cd-${waitingCycleKey}`}
              className="h-full w-full bg-gradient-to-r from-amber-400 via-orange-400 to-purple-500 animate-hw-countdown"
            />
          </div>
        )}
        {enableRecognition && recognitionStatus === 'recognizing' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-purple-200/40 dark:bg-purple-900/40 z-10 overflow-hidden">
            <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-purple-500 dark:via-purple-300 to-transparent animate-hw-shimmer" />
          </div>
        )}

        <canvas
          ref={bgCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none select-none"
          aria-hidden="true"
        />
        <canvas
          ref={inkCanvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
          onContextMenu={e => e.preventDefault()}
          className={`absolute inset-0 w-full h-full touch-none select-none ${
            disabled
              ? 'cursor-default'
              : penSettings.tool === 'eraser'
              ? 'cursor-cell'
              : 'cursor-crosshair'
          }`}
          style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
          aria-label="英語4本線の手書き入力欄"
        />

        {strokes.length === 0 && placeholder && (
          <div className="pointer-events-none absolute inset-x-0 top-1.5 flex justify-end px-3">
            <span className="text-[10px] font-semibold text-[#8C6D32]/70 dark:text-purple-300/45 select-none">
              {placeholder}
            </span>
          </div>
        )}

        {!showToolbar && !quizFixedMode && (strokes.length > 0 || canUndo) && !disabled && (
          <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-80 hover:opacity-100 transition">
            <button
              type="button"
              onClick={handleUndo}
              title="1画戻す"
              aria-label="1画戻す"
              className="p-1.5 rounded-lg bg-white/90 dark:bg-[#1E1535]/90 border border-purple-200 dark:border-purple-700 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 shadow-xs cursor-pointer"
            >
              <Undo2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              title="この行を消去"
              aria-label="この行を消去"
              className="p-1.5 rounded-lg bg-white/90 dark:bg-[#1E1535]/90 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 hover:bg-rose-50 shadow-xs cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {(enableRecognition || (allowResizeRows && onRowCountChange)) && (
        <div
          className={`flex flex-col gap-2 ${
            enableRecognition
              ? `rounded-xl border transition-colors duration-200 ${
                  recognitionStatus === 'recognizing'
                    ? 'border-purple-300/90 dark:border-purple-600/80 bg-purple-50/75 dark:bg-[#211738]/90'
                    : recognitionStatus === 'waiting'
                    ? 'border-amber-300/80 dark:border-amber-700/70 bg-amber-50/60 dark:bg-[#251A24]/85'
                    : recognitionStatus === 'done'
                    ? 'border-emerald-300/70 dark:border-emerald-700/60 bg-white/90 dark:bg-[#191529]/90'
                    : recognitionStatus === 'error'
                    ? 'border-rose-300/80 dark:border-rose-700/70 bg-rose-50/60 dark:bg-[#261422]/85'
                    : 'border-purple-200/80 dark:border-purple-800/60 bg-white/85 dark:bg-[#1A132A]/85'
                } ${compactRecognition ? 'px-2.5 py-1.5' : 'px-3 py-2'}`
              : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {enableRecognition ? (
              <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                {/* Animated Status Badge */}
                <span
                  role="status"
                  aria-live="polite"
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[10px] font-bold whitespace-nowrap border transition-all duration-200 ${
                    recognitionStatus === 'waiting'
                      ? 'bg-amber-100/90 dark:bg-amber-950/55 border-amber-400/80 dark:border-amber-600/70 text-amber-900 dark:text-amber-200'
                      : recognitionStatus === 'recognizing'
                      ? 'bg-purple-100/95 dark:bg-purple-900/60 border-purple-400/90 dark:border-purple-500/80 text-purple-900 dark:text-purple-100 shadow-[0_0_12px_rgba(139,92,246,0.22)]'
                      : recognitionStatus === 'done'
                      ? 'bg-emerald-50 dark:bg-emerald-950/45 border-emerald-400/80 dark:border-emerald-600/70 text-emerald-800 dark:text-emerald-200 animate-hw-result-pop'
                      : recognitionStatus === 'error'
                      ? 'bg-rose-50 dark:bg-rose-950/45 border-rose-300/85 dark:border-rose-700/70 text-rose-800 dark:text-rose-200'
                      : 'bg-slate-50 dark:bg-[#23193A] border-purple-200/60 dark:border-purple-800/60 text-[#6D5B8A] dark:text-purple-300/80'
                  }`}
                >
                  {recognitionStatus === 'waiting' && (
                    <span className="relative flex w-2 h-2">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 animate-ping" />
                      <span className="relative inline-flex rounded-full w-2 h-2 bg-amber-500" />
                    </span>
                  )}
                  {recognitionStatus === 'recognizing' && (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  )}
                  {recognitionStatus === 'done' && <Check className="w-3 h-3" />}
                  {recognitionStatus === 'error' && <AlertCircle className="w-3 h-3" />}
                  {recognitionStatus === 'idle' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-300 dark:bg-purple-600" />
                  )}
                  <span>{RECOGNITION_STATUS_LABEL[recognitionStatus]}</span>
                  {recognitionStatus === 'recognizing' && (
                    <span className="inline-flex items-center gap-0.5 ml-0.5" aria-hidden="true">
                      <span className="w-1 h-1 rounded-full bg-purple-600 dark:bg-purple-300 animate-hw-wave-dot" />
                      <span
                        className="w-1 h-1 rounded-full bg-purple-600 dark:bg-purple-300 animate-hw-wave-dot"
                        style={{ animationDelay: '0.16s' }}
                      />
                      <span
                        className="w-1 h-1 rounded-full bg-purple-600 dark:bg-purple-300 animate-hw-wave-dot"
                        style={{ animationDelay: '0.32s' }}
                      />
                    </span>
                  )}
                </span>

                {/* Shimmer Skeleton while recognizing */}
                {recognitionStatus === 'recognizing' && (
                  <div className="inline-flex items-center gap-2" aria-hidden="true">
                    <div
                      className={`relative rounded-lg bg-purple-200/70 dark:bg-purple-800/60 overflow-hidden ${
                        compactRecognition ? 'h-5 w-20 sm:w-24' : 'h-8 w-28 sm:w-40'
                      }`}
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/70 dark:via-purple-300/30 to-transparent animate-hw-shimmer" />
                    </div>
                    <div className="relative h-4 w-10 rounded-md bg-purple-200/50 dark:bg-purple-800/45 overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/60 dark:via-purple-300/25 to-transparent animate-hw-shimmer" />
                    </div>
                  </div>
                )}

                {/* Recognized word + copy + visual confidence meter (prominent & large) */}
                {recognitionStatus !== 'recognizing' && recognitionResult && recognitionResult.recognizedWord && (
                  <div
                    className={`flex flex-wrap items-center gap-2.5 min-w-0 animate-hw-result-pop ${
                      compactRecognition ? '' : 'w-full order-last pt-1.5 mt-0.5 border-t border-purple-200/60 dark:border-purple-800/50'
                    }`}
                  >
                    <span
                      className={`font-mono font-black text-[#241738] dark:text-[#F7F3FF] tracking-wide leading-tight break-all ${
                        compactRecognition ? 'text-lg sm:text-xl' : 'text-3xl sm:text-4xl'
                      }`}
                    >
                      {recognitionResult.recognizedWord}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(recognitionResult.recognizedWord)}
                      title="認識単語をコピー"
                      aria-label="認識単語をコピー"
                      className={`inline-flex items-center gap-1 rounded-lg border border-purple-200 dark:border-purple-700 bg-purple-50/80 dark:bg-[#261B3F] hover:bg-purple-100 dark:hover:bg-[#322454] font-bold text-[#3D2B5A] dark:text-purple-200 transition cursor-pointer ${
                        compactRecognition ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
                      }`}
                    >
                      {copiedWord === recognitionResult.recognizedWord ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-emerald-700 dark:text-emerald-300">済</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>コピー</span>
                        </>
                      )}
                    </button>
                    <div
                      className="inline-flex items-center gap-1.5"
                      title={`信頼度 ${Math.round(recognitionResult.confidence * 100)}%`}
                    >
                      <div
                        className={`rounded-full bg-purple-100 dark:bg-purple-900/60 overflow-hidden ${
                          compactRecognition ? 'w-10 h-1.5' : 'w-16 h-2'
                        }`}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            recognitionResult.confidence >= 0.8
                              ? 'bg-emerald-500'
                              : recognitionResult.confidence >= 0.5
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.max(8, Math.round(recognitionResult.confidence * 100))}%` }}
                        />
                      </div>
                      <span
                        className={`font-bold font-mono text-[#6D5B8A] dark:text-purple-300/85 whitespace-nowrap ${
                          compactRecognition ? 'text-[10px]' : 'text-xs'
                        }`}
                      >
                        {Math.round(recognitionResult.confidence * 100)}%
                      </span>
                    </div>
                  </div>
                )}

                {/* Saved feedback toast after teaching inline */}
                {teachSavedLabel && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[10px] font-bold text-emerald-800 dark:text-emerald-200 animate-hw-result-pop">
                    <GraduationCap className="w-3 h-3" />
                    <span>「{teachSavedLabel}」を学習済</span>
                  </span>
                )}

                {/* Empty recognition message */}
                {recognitionStatus === 'done' && recognitionResult && !recognitionResult.recognizedWord && (
                  <span className={compactRecognition ? 'text-[11px] text-[#6D5B8A] dark:text-purple-300/75' : 'text-sm font-bold text-[#6D5B8A] dark:text-purple-300/80'}>
                    文字を判別できませんでした
                  </span>
                )}

                {/* Error message */}
                {recognitionStatus === 'error' && recognitionError && (
                  <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300 truncate max-w-[260px]">
                    {recognitionError}
                  </span>
                )}

                {/* Alternative candidates (max 3) */}
                {recognitionStatus !== 'recognizing' &&
                  recognitionResult &&
                  recognitionResult.candidates.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 order-last w-full">
                      <span className={`font-bold text-[#8B7AA8] dark:text-purple-300/70 ${compactRecognition ? 'text-[10px]' : 'text-xs'}`}>
                        候補:
                      </span>
                      {recognitionResult.candidates.slice(0, 3).map((cand, idx) => (
                        <button
                          key={`${cand}-${idx}`}
                          type="button"
                          onClick={() => {
                            void handleCopyText(cand);
                            const nextRes: HandwritingRecognitionResult = {
                              ...recognitionResult,
                              recognizedWord: cand,
                              candidates: [
                                recognitionResult.recognizedWord,
                                ...recognitionResult.candidates.filter((_, i) => i !== idx),
                              ]
                                .filter(Boolean)
                                .slice(0, 3),
                            };
                            setRecognitionResult(nextRes);
                            onRecognitionResultRef.current?.(nextRes);
                            onSelectCandidate?.(cand);
                          }}
                          title="クリックで選択＆コピー"
                          className={`rounded-lg border border-purple-200/80 dark:border-purple-800 bg-white dark:bg-[#221836] hover:border-purple-400 hover:bg-purple-50 dark:hover:bg-[#2E204B] font-mono font-bold text-[#3D2B5A] dark:text-purple-200 transition cursor-pointer ${
                            compactRecognition ? 'px-1.5 py-0.5 text-xs' : 'px-2.5 py-1 text-sm'
                          }`}
                        >
                          {cand}
                        </button>
                      ))}
                    </div>
                  )}

                {/* Action buttons on right: Teach / Re-recognize */}
                {strokes.length > 0 && recognitionStatus !== 'recognizing' && (
                  <div className="ml-auto flex items-center gap-1 shrink-0">
                    {!quizFixedMode && (
                      <button
                        type="button"
                        onClick={handleOpenTeach}
                        title="この筆跡の正解を覚えさせて精度向上"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50/75 dark:bg-emerald-950/35 text-[10px] font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap"
                      >
                        <GraduationCap className="w-2.5 h-2.5" />
                        <span>教える</span>
                      </button>
                    )}
                    {!disabled && (
                      <button
                        type="button"
                        onClick={() => void runRecognitionNow(strokesRef.current)}
                        title="今すぐ認識"
                        aria-label="今すぐ認識"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[10px] font-bold text-[#4B386B] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44] transition cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-2.5 h-2.5" />
                        <span>{recognitionStatus === 'error' ? '再試行' : '認識'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div />
            )}

            {allowResizeRows && onRowCountChange && (
              <div className="flex items-center justify-end gap-1.5 shrink-0 ml-auto">
                <span className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/75">
                  行数: {rowCount}
                </span>
                <button
                  type="button"
                  disabled={rowCount <= 1}
                  onClick={() => onRowCountChange(Math.max(1, rowCount - 1))}
                  className="p-1 rounded-lg border border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 disabled:opacity-35 cursor-pointer"
                  title="行を減らす"
                  aria-label="行を減らす"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={rowCount >= 12}
                  onClick={() => onRowCountChange(Math.min(12, rowCount + 1))}
                  className="p-1 rounded-lg border border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 disabled:opacity-35 cursor-pointer"
                  title="行を増やす"
                  aria-label="行を増やす"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Inline quick-teach form */}
          {teachOpen && (
            <form
              onSubmit={e => {
                e.preventDefault();
                handleSaveInlineTeach();
              }}
              className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-purple-200/60 dark:border-purple-800/50 animate-hw-result-pop"
            >
              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                正しい文字:
              </span>
              <input
                type="text"
                autoFocus
                value={teachInput}
                onChange={e => setTeachInput(e.target.value)}
                maxLength={64}
                placeholder="正解の英単語を入力"
                className="flex-1 min-w-[120px] rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#221836] px-2 py-1 text-xs font-mono font-bold text-[#241738] dark:text-[#F7F3FF] focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={!teachInput.trim()}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[10px] font-extrabold cursor-pointer whitespace-nowrap"
              >
                学習して保存
              </button>
              <button
                type="button"
                onClick={() => setTeachOpen(false)}
                className="px-2 py-1 rounded-lg border border-purple-200 dark:border-purple-700 text-[10px] font-bold text-[#5D4B7A] dark:text-purple-200 cursor-pointer"
              >
                閉じる
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
