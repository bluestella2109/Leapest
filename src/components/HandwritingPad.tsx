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
} from 'lucide-react';
import {
  PenTool,
  PenSettings,
  PEN_COLORS,
  PEN_TOOL_META,
  RULING_HEIGHT_PX,
  RulingSpacing,
  HandwritingStroke,
  HandwritingPoint,
  resolveStrokeColor,
} from '../utils/handwritingStorage';
import {
  buildRulingRows,
  recognizeHandwriting,
  HandwritingRecognitionResult,
  RulingRowGeometry,
} from '../utils/handwritingRecognizer';

/** Deterministic pseudo-random helper so pencil texture never flickers on redraw */
function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: HandwritingStroke,
  isDark: boolean,
  scaleX: number,
  scaleY: number
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  const color = resolveStrokeColor(stroke.colorId, isDark);
  const avgScale = (scaleX + scaleY) / 2;
  const baseWidth = Math.max(1, stroke.width * avgScale);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const sx = (x: number) => x * scaleX;
  const sy = (y: number) => y * scaleY;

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
    // Graphite core stroke + subtle deterministic grain dots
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

    // Soft under-pass
    ctx.globalAlpha = isDark ? 0.42 : 0.32;
    ctx.lineWidth = baseWidth * 1.18;
    ctx.beginPath();
    ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(sx(pts[i].x), sy(pts[i].y));
    }
    ctx.stroke();

    // Primary graphite tooth pass
    ctx.globalAlpha = isDark ? 0.72 : 0.62;
    ctx.lineWidth = baseWidth * 0.85;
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

      // Scattered micro-grain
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

  // Fountain pen: variable width by pressure and velocity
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
    const speed = dist / dt; // px/ms

    const hasRealPressure = p1.p !== undefined && p1.p > 0.01 && Math.abs(p1.p - 0.5) > 0.03;
    const targetWidth = hasRealPressure
      ? baseWidth * (0.42 + (p1.p ?? 0.5) * 1.15)
      : baseWidth * Math.max(0.45, Math.min(1.28, 1.22 - speed * 0.42));

    const w = prevWidth * 0.55 + targetWidth * 0.45;
    prevWidth = w;

    // Slight calligraphic nib angle bias (thicker on downstrokes)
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
    charGuideWidth?: number;
  }
): void {
  // Subtle paper background
  ctx.fillStyle = isDark ? '#191327' : '#FFFDF8';
  ctx.fillRect(0, 0, width, height);

  // Subtle left margin vertical accent line (like a real English notebook)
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

    // Subtle tinted x-height band for effortless eye alignment
    ctx.fillStyle = isDark ? 'rgba(139, 92, 246, 0.055)' : 'rgba(99, 102, 241, 0.042)';
    ctx.fillRect(xStart, row.mid, width, row.base - row.mid);

    // Optional faint vertical letter guide ticks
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

    // 1. Top ascender line (solid thin blue-slate)
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(147, 197, 253, 0.34)' : 'rgba(59, 130, 246, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(xStart, row.top);
    ctx.lineTo(xEnd, row.top);
    ctx.stroke();
    ctx.restore();

    // 2. Midline x-height line (dashed subtle gray-blue)
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(196, 181, 253, 0.32)' : 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(xStart, row.mid);
    ctx.lineTo(xEnd, row.mid);
    ctx.stroke();
    ctx.restore();

    // 3. Baseline (clear solid rose/red line — iconic English 4-line ruling!)
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(251, 113, 133, 0.72)' : 'rgba(225, 29, 72, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xStart, row.base);
    ctx.lineTo(xEnd, row.base);
    ctx.stroke();
    ctx.restore();

    // 4. Bottom descender line (solid thin blue-slate)
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(147, 197, 253, 0.3)' : 'rgba(59, 130, 246, 0.38)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(xStart, row.bottom);
    ctx.lineTo(xEnd, row.bottom);
    ctx.stroke();
    ctx.restore();
  }

  // Optional ghost tracing guide aligned exactly to row 0 baseline
  if (options.ghostText && rows[0]) {
    const row = rows[0];
    const xHeight = row.base - row.mid;
    const fontSize = Math.round(xHeight / 0.51);
    const maxTextWidth = Math.max(80, width - 56);

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = isDark ? 'rgba(226, 214, 255, 0.16)' : 'rgba(51, 65, 85, 0.14)';

    let effectiveSize = fontSize;
    ctx.font = `400 ${effectiveSize}px "Helvetica Neue", Arial, sans-serif`;
    const measured = ctx.measureText(options.ghostText).width;
    if (measured > maxTextWidth) {
      effectiveSize = Math.max(18, Math.floor((effectiveSize * maxTextWidth) / measured));
      ctx.font = `400 ${effectiveSize}px "Helvetica Neue", Arial, sans-serif`;
    }

    ctx.fillText(options.ghostText, 28, row.base);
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
}) => {
  const toolMeta = PEN_TOOL_META[settings.tool];

  const handleSelectTool = (tool: PenTool) => {
    const meta = PEN_TOOL_META[tool];
    onChange({
      ...settings,
      tool,
      width: meta.defaultWidth,
      colorId: tool === 'marker' && settings.colorId === 'black' ? 'gold' : settings.colorId,
    });
  };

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

      {/* Row 2: Color swatches + Width slider + Guide toggles */}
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

        {/* Guides & Spacing */}
        <div className="flex items-center gap-1.5 flex-wrap">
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
              title="文字幅のうすい縦ガイド線を表示（文字認識精度アップ）"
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
  /** Number of English 4-line rows */
  rowCount?: number;
  /** Allow user to add/remove rows right on the pad */
  allowResizeRows?: boolean;
  onRowCountChange?: (next: number) => void;
  /** Optional ghost tracing text displayed lightly along row 0 baseline */
  ghostText?: string;
  /** Override whether ghost guide renders (e.g. hide in quiz unless toggled) */
  forceHideGhost?: boolean;
  /** Show embedded pen toolbar */
  showToolbar?: boolean;
  compactToolbar?: boolean;
  showSpacingControl?: boolean;
  showGhostToggle?: boolean;
  /** Disable drawing (e.g. after quiz submission) */
  disabled?: boolean;
  /** Saved canvas reference width/height so resized views scale neatly */
  sourceCanvasWidth?: number;
  sourceCanvasHeight?: number;
  /** Called right after strokes change to report current canvas logical size */
  onCanvasSizeChange?: (width: number, height: number) => void;
  /** Instant offline recognition callback (zero AI) */
  onRecognized?: (result: HandwritingRecognitionResult) => void;
  /** Placeholder caption shown softly before first stroke */
  placeholder?: string;
  className?: string;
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
  sourceCanvasWidth,
  sourceCanvasHeight,
  onCanvasSizeChange,
  onRecognized,
  placeholder,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [containerWidth, setContainerWidth] = useState<number>(520);
  const [redoStack, setRedoStack] = useState<HandwritingStroke[][]>([]);
  const [undoStack, setUndoStack] = useState<HandwritingStroke[][]>([]);

  const activeStrokeRef = useRef<HandwritingStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const erasedDuringDragRef = useRef<boolean>(false);
  const strokeStartSnapshotRef = useRef<HandwritingStroke[] | null>(null);
  const recognitionTimerRef = useRef<number | null>(null);

  const strokesRef = useRef<HandwritingStroke[]>(strokes);
  strokesRef.current = strokes;

  const rowHeight = RULING_HEIGHT_PX[penSettings.rulingSpacing];
  const logicalHeight = Math.max(rowHeight, rowCount * rowHeight + 8);
  const rows = useMemo(() => buildRulingRows(rowCount, rowHeight, 4), [rowCount, rowHeight]);

  const effectiveWidth = sourceCanvasWidth && sourceCanvasWidth > 0 ? sourceCanvasWidth : containerWidth;
  const effectiveHeight =
    sourceCanvasHeight && sourceCanvasHeight > 0 ? sourceCanvasHeight : logicalHeight;

  // Observe container width for razor-sharp responsive DPI canvas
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

  useEffect(() => {
    onCanvasSizeChange?.(containerWidth, logicalHeight);
  }, [containerWidth, logicalHeight, onCanvasSizeChange]);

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

      const scaleX = containerWidth / Math.max(1, effectiveWidth);
      const scaleY = logicalHeight / Math.max(1, effectiveHeight);

      // Draw translucent highlighter/marker strokes underneath regular ink
      for (const s of list) {
        if (s.tool === 'marker') renderStroke(ctx, s, isDark, scaleX, scaleY);
      }
      if (active && active.tool === 'marker') {
        renderStroke(ctx, active, isDark, scaleX, scaleY);
      }

      // Draw crisp ink strokes on top
      for (const s of list) {
        if (s.tool !== 'marker') renderStroke(ctx, s, isDark, scaleX, scaleY);
      }
      if (active && active.tool !== 'marker') {
        renderStroke(ctx, active, isDark, scaleX, scaleY);
      }
    },
    [containerWidth, logicalHeight, effectiveWidth, effectiveHeight, isDark]
  );

  useEffect(() => {
    redrawInkLayer(strokes, activeStrokeRef.current);
  }, [strokes, redrawInkLayer]);

  // Run instant non-AI handwriting recognition shortly after strokes settle
  const scheduleRecognition = useCallback(
    (nextStrokes: HandwritingStroke[], delayMs = 90) => {
      if (!onRecognized) return;
      if (recognitionTimerRef.current !== null) {
        window.clearTimeout(recognitionTimerRef.current);
      }
      if (nextStrokes.length === 0) {
        onRecognized({ text: '', chars: [], durationMs: 0, hasStrokes: false });
        return;
      }
      recognitionTimerRef.current = window.setTimeout(() => {
        // Scale strokes into current display coordinate space if loaded from different size
        const scaleX = containerWidth / Math.max(1, effectiveWidth);
        const scaleY = logicalHeight / Math.max(1, effectiveHeight);
        const scaledStrokes =
          Math.abs(scaleX - 1) < 0.01 && Math.abs(scaleY - 1) < 0.01
            ? nextStrokes
            : nextStrokes.map(s => ({
                ...s,
                points: s.points.map(p => ({ ...p, x: p.x * scaleX, y: p.y * scaleY })),
              }));
        const result = recognizeHandwriting(scaledStrokes, rows);
        onRecognized(result);
      }, delayMs);
    },
    [onRecognized, containerWidth, logicalHeight, effectiveWidth, effectiveHeight, rows]
  );

  useEffect(() => {
    return () => {
      if (recognitionTimerRef.current !== null) {
        window.clearTimeout(recognitionTimerRef.current);
      }
    };
  }, []);

  const toStrokePoint = (e: React.PointerEvent<HTMLCanvasElement>): HandwritingPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = effectiveWidth / Math.max(1, rect.width);
    const scaleY = effectiveHeight / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      p: e.pointerType === 'pen' ? e.pressure : 0.5,
      t: Date.now(),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    activePointerIdRef.current = e.pointerId;

    const pt = toStrokePoint(e);

    if (penSettings.tool === 'eraser') {
      strokeStartSnapshotRef.current = strokesRef.current;
      erasedDuringDragRef.current = false;
      const radius = Math.max(10, penSettings.width * 0.75);
      const remaining = strokesRef.current.filter(s => !strokeHitByEraser(s, pt.x, pt.y, radius));
      if (remaining.length !== strokesRef.current.length) {
        erasedDuringDragRef.current = true;
        onStrokesChange(remaining);
        redrawInkLayer(remaining, null);
        scheduleRecognition(remaining, 80);
      }
      return;
    }

    const newStroke: HandwritingStroke = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      tool: penSettings.tool,
      colorId: penSettings.colorId,
      width: penSettings.width,
      points: [pt],
    };
    activeStrokeRef.current = newStroke;
    redrawInkLayer(strokesRef.current, newStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const pt = toStrokePoint(e);

    if (penSettings.tool === 'eraser') {
      const radius = Math.max(10, penSettings.width * 0.75);
      const remaining = strokesRef.current.filter(s => !strokeHitByEraser(s, pt.x, pt.y, radius));
      if (remaining.length !== strokesRef.current.length) {
        erasedDuringDragRef.current = true;
        onStrokesChange(remaining);
        redrawInkLayer(remaining, null);
        scheduleRecognition(remaining, 80);
      }
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;

    // Use coalesced events if supported (super smooth Apple Pencil / high-Hz stylus!)
    const native = e.nativeEvent as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] };
    if (typeof native.getCoalescedEvents === 'function') {
      const rect = e.currentTarget.getBoundingClientRect();
      const scaleX = effectiveWidth / Math.max(1, rect.width);
      const scaleY = effectiveHeight / Math.max(1, rect.height);
      const coalesced = native.getCoalescedEvents();
      if (coalesced.length > 0) {
        for (const ce of coalesced) {
          active.points.push({
            x: (ce.clientX - rect.left) * scaleX,
            y: (ce.clientY - rect.top) * scaleY,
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
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    if (penSettings.tool === 'eraser') {
      if (erasedDuringDragRef.current && strokeStartSnapshotRef.current) {
        setUndoStack(prev => [...prev.slice(-29), strokeStartSnapshotRef.current!]);
        setRedoStack([]);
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
    setUndoStack(prev => [...prev.slice(-29), prevStrokes]);
    setRedoStack([]);
    onStrokesChange(nextStrokes);
    redrawInkLayer(nextStrokes, null);
    scheduleRecognition(nextStrokes, 90);
  };

  const handleUndo = useCallback(() => {
    if (undoStack.length > 0) {
      const previous = undoStack[undoStack.length - 1];
      setUndoStack(prev => prev.slice(0, -1));
      setRedoStack(prev => [...prev.slice(-29), strokesRef.current]);
      onStrokesChange(previous);
      scheduleRecognition(previous, 60);
    } else if (strokesRef.current.length > 0) {
      const previous = strokesRef.current.slice(0, -1);
      setRedoStack(prev => [...prev.slice(-29), strokesRef.current]);
      onStrokesChange(previous);
      scheduleRecognition(previous, 60);
    }
  }, [undoStack, onStrokesChange, scheduleRecognition]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(prev => prev.slice(0, -1));
    setUndoStack(prev => [...prev.slice(-29), strokesRef.current]);
    onStrokesChange(next);
    scheduleRecognition(next, 60);
  }, [redoStack, onStrokesChange, scheduleRecognition]);

  const handleClear = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    setUndoStack(prev => [...prev.slice(-29), strokesRef.current]);
    setRedoStack([]);
    onStrokesChange([]);
    scheduleRecognition([], 0);
  }, [onStrokesChange, scheduleRecognition]);

  const canUndo = undoStack.length > 0 || strokes.length > 0;
  const canRedo = redoStack.length > 0;

  return (
    <div className={`space-y-2 ${className}`}>
      {showToolbar && onPenSettingsChange && (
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
        />
      )}

      <div
        ref={containerRef}
        className={`relative w-full rounded-2xl overflow-hidden border-2 transition shadow-inner ${
          disabled
            ? 'border-purple-200 dark:border-purple-900/50 opacity-90'
            : 'border-[#C9A45C]/65 dark:border-purple-700/70 focus-within:border-purple-500'
        }`}
        style={{ height: logicalHeight }}
      >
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
          className={`absolute inset-0 w-full h-full touch-none select-none ${
            disabled
              ? 'cursor-default'
              : penSettings.tool === 'eraser'
              ? 'cursor-cell'
              : 'cursor-crosshair'
          }`}
          aria-label="英語4本線の手書き入力欄"
        />

        {strokes.length === 0 && placeholder && (
          <div className="pointer-events-none absolute inset-x-0 top-1.5 flex justify-end px-3">
            <span className="text-[10px] font-semibold text-[#8C6D32]/70 dark:text-purple-300/45 select-none">
              {placeholder}
            </span>
          </div>
        )}

        {/* Quick corner controls when toolbar is hoisted (e.g. notebook list rows) */}
        {!showToolbar && (strokes.length > 0 || canUndo) && !disabled && (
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

      {allowResizeRows && onRowCountChange && (
        <div className="flex items-center justify-end gap-1.5">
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
  );
};
