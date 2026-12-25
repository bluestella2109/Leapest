import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { Undo2, Trash2, CheckCircle2, XCircle, Eraser, Maximize2, Minimize2 } from 'lucide-react';
import {
  HandwritingPoint,
  HandwritingStroke,
  PenSettings,
  RULING_RATIOS,
  RulingRowGeometry,
  resolveStrokeColor,
} from '../utils/handwritingStorage';
import { recognizeSingleCharacter } from '../utils/handwritingCharRecognizer';

export interface CharBoxLayoutSlot {
  kind: 'box' | 'space' | 'symbol';
  boxIndex?: number;
  symbol?: string;
}

/**
 * Split a cleaned English answer string into word-grouped one-character-per-box slots.
 * Spaces become slim word separators; hyphens/apostrophes become static literal symbols.
 */
export function buildCharBoxLayout(targetClean: string): {
  groups: CharBoxLayoutSlot[][];
  boxCount: number;
  targetLetters: string[];
} {
  const groups: CharBoxLayoutSlot[][] = [];
  let currentGroup: CharBoxLayoutSlot[] = [];
  const targetLetters: string[] = [];

  for (let i = 0; i < targetClean.length; i++) {
    const ch = targetClean[i];
    if (ch === ' ') {
      if (currentGroup.length > 0) {
        groups.push(currentGroup);
        currentGroup = [];
      }
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      currentGroup.push({ kind: 'box', boxIndex: targetLetters.length });
      targetLetters.push(ch);
    } else if (ch === '-' || ch === "'") {
      currentGroup.push({ kind: 'symbol', symbol: ch });
    }
  }
  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }
  return { groups, boxCount: targetLetters.length, targetLetters };
}

export function buildBoxRowGeometry(height: number): RulingRowGeometry {
  return {
    index: 0,
    top: Math.round(height * RULING_RATIOS.top),
    mid: Math.round(height * RULING_RATIOS.mid),
    base: Math.round(height * RULING_RATIOS.base),
    bottom: Math.round(height * RULING_RATIOS.bottom),
    height,
  };
}

function drawBoxRuling(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  row: RulingRowGeometry,
  isDark: boolean,
  revealChar?: string
): void {
  ctx.fillStyle = isDark ? '#191327' : '#FFFDF8';
  ctx.fillRect(0, 0, w, h);

  // x-height soft band
  ctx.fillStyle = isDark ? 'rgba(139, 92, 246, 0.08)' : 'rgba(99, 102, 241, 0.055)';
  ctx.fillRect(0, row.mid, w, row.base - row.mid);

  // Faint vertical centerline for clean single-letter alignment
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(196, 181, 253, 0.10)' : 'rgba(79, 70, 229, 0.09)';
  ctx.setLineDash([2, 3]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, row.top);
  ctx.lineTo(w * 0.5, row.bottom);
  ctx.stroke();
  ctx.restore();

  // Top line
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(147, 197, 253, 0.36)' : 'rgba(59, 130, 246, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, row.top);
  ctx.lineTo(w, row.top);
  ctx.stroke();
  ctx.restore();

  // Mid dashed line
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(196, 181, 253, 0.36)' : 'rgba(100, 116, 139, 0.45)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, row.mid);
  ctx.lineTo(w, row.mid);
  ctx.stroke();
  ctx.restore();

  // Base red/rose line
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(251, 113, 133, 0.78)' : 'rgba(225, 29, 72, 0.68)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, row.base);
  ctx.lineTo(w, row.base);
  ctx.stroke();
  ctx.restore();

  // Bottom descender line
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(147, 197, 253, 0.30)' : 'rgba(59, 130, 246, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, row.bottom);
  ctx.lineTo(w, row.bottom);
  ctx.stroke();
  ctx.restore();

  // Optional post-judgment ghost letter so user sees exact form on retry/review
  if (revealChar) {
    const xHeight = row.base - row.mid;
    const fontSize = Math.round(xHeight / 0.51);
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    ctx.font = `600 ${fontSize}px "Helvetica Neue", Arial, sans-serif`;
    ctx.fillStyle = isDark ? 'rgba(110, 231, 183, 0.24)' : 'rgba(5, 150, 105, 0.18)';
    ctx.fillText(revealChar, w * 0.5, row.base);
    ctx.restore();
  }
}

function renderBoxStroke(
  ctx: CanvasRenderingContext2D,
  stroke: HandwritingStroke,
  isDark: boolean,
  options?: {
    glowAlpha?: number;
    inkAlpha?: number;
    neonTint?: string;
    isActive?: boolean;
  }
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  const baseColor = resolveStrokeColor(stroke.colorId, isDark);
  const glowColor = options?.neonTint ?? (isDark ? '#A78BFA' : '#7C3AED');
  const coreColor = options?.isActive
    ? isDark
      ? '#E9D5FF'
      : '#5B21B6'
    : options?.neonTint ?? baseColor;
  const lineW = Math.max(2.0, Math.min(4.2, stroke.width));
  const inkAlpha = options?.inkAlpha ?? 0.96;
  const glowAlpha = options?.glowAlpha ?? 0;

  if (inkAlpha <= 0.01 && glowAlpha <= 0.01) return;

  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) {
      ctx.arc(pts[0].x, pts[0].y, lineW * 0.58, 0, Math.PI * 2);
      return;
    }
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Luminous neon brush aura / trailing wake
  if (glowAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, glowAlpha * (isDark ? 0.82 : 0.55));
    ctx.strokeStyle = glowColor;
    ctx.fillStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = isDark ? 16 : 11;
    ctx.lineWidth = lineW * 1.9;
    tracePath();
    if (pts.length === 1) ctx.fill();
    else ctx.stroke();

    // Inner cyan-tinted bright halo when actively writing
    if (options?.isActive) {
      const accent = isDark ? '#38BDF8' : '#A855F7';
      ctx.globalAlpha = Math.min(1, glowAlpha * 0.6);
      ctx.strokeStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 9;
      ctx.lineWidth = lineW * 1.15;
      tracePath();
      if (pts.length > 1) ctx.stroke();
    }
    ctx.restore();
  }

  // Crisp ink core
  if (inkAlpha > 0.01) {
    ctx.globalAlpha = inkAlpha;
    ctx.strokeStyle = coreColor;
    ctx.fillStyle = coreColor;
    ctx.lineWidth = lineW;
    tracePath();
    if (pts.length === 1) ctx.fill();
    else ctx.stroke();
  }

  ctx.restore();
}

interface SingleCharBoxCanvasProps {
  boxIndex: number;
  width: number;
  height: number;
  strokes: HandwritingStroke[];
  isDark: boolean;
  disabled: boolean;
  isActive: boolean;
  verdict?: 'correct' | 'wrong' | null;
  revealChar?: string;
  showIndex?: boolean;
  penSettings: PenSettings;
  stylusSeenRef: React.MutableRefObject<boolean>;
  lastPenAtRef: React.MutableRefObject<number>;
  onStrokeStart: (boxIndex: number) => void;
  onStrokeEnd: (boxIndex: number, nextStrokes: HandwritingStroke[], row: RulingRowGeometry) => void;
  onClearBox: (boxIndex: number) => void;
  eraseBoxMode: boolean;
}

const SingleCharBoxCanvas: React.FC<SingleCharBoxCanvasProps> = ({
  boxIndex,
  width,
  height,
  strokes,
  isDark,
  disabled,
  isActive,
  verdict = null,
  revealChar,
  showIndex = false,
  penSettings,
  stylusSeenRef,
  lastPenAtRef,
  onStrokeStart,
  onStrokeEnd,
  onClearBox,
  eraseBoxMode,
}) => {
  const bgRef = useRef<HTMLCanvasElement | null>(null);
  const inkRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<HandwritingStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string | null>(null);
  const lastTouchStrokeRef = useRef<{ id: string; at: number } | null>(null);
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;

  const rafRef = useRef<number | null>(null);
  const strokeGlowTimesRef = useRef<Map<string, number>>(new Map());
  const verdictFadeStartRef = useRef<number | null>(null);
  const prevVerdictRef = useRef<'correct' | 'wrong' | null>(null);

  const row = useMemo(() => buildBoxRowGeometry(height), [height]);

  useEffect(() => {
    const canvas = bgRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBoxRuling(ctx, width, height, row, isDark, revealChar);
  }, [width, height, row, isDark, revealChar]);

  const redrawInk = useCallback(
    (list: HandwritingStroke[], active: HandwritingStroke | null) => {
      const canvas = inkRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const tw = Math.floor(width * dpr);
      const th = Math.floor(height * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const now = performance.now();
      const reduceMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      let needsMoreFrames = false;
      let fadeInkAlpha = 0.96;
      let verdictGlowAlpha = 0;
      let verdictTint: string | undefined;

      if (verdict && verdictFadeStartRef.current !== null && !reduceMotion) {
        const elapsed = now - verdictFadeStartRef.current;
        const duration = 900;
        const p = Math.min(1, elapsed / duration);
        // Bright neon flash first, then graceful ink fade-out down to soft trace
        verdictTint = verdict === 'correct' ? '#10B981' : '#F43F5E';
        verdictGlowAlpha = Math.max(0, 1 - p * 1.15);
        fadeInkAlpha = Math.max(0.14, 1 - p * 0.86);
        if (p < 1) needsMoreFrames = true;
      } else if (verdict) {
        verdictTint = verdict === 'correct' ? '#10B981' : '#F43F5E';
        fadeInkAlpha = 0.22;
      }

      for (const s of list) {
        let glowAlpha = verdictGlowAlpha;
        if (!verdict && !reduceMotion) {
          const endedAt = strokeGlowTimesRef.current.get(s.id);
          if (endedAt !== undefined) {
            const elapsed = now - endedAt;
            if (elapsed < 650) {
              glowAlpha = Math.max(0, 1 - elapsed / 650) * 0.9;
              needsMoreFrames = true;
            } else {
              strokeGlowTimesRef.current.delete(s.id);
            }
          }
        }
        renderBoxStroke(ctx, s, isDark, {
          glowAlpha,
          inkAlpha: fadeInkAlpha,
          neonTint: verdictTint,
        });
      }

      if (active) {
        renderBoxStroke(ctx, active, isDark, {
          glowAlpha: reduceMotion ? 0.25 : 1.0,
          inkAlpha: 1.0,
          isActive: true,
        });
      }

      if (needsMoreFrames) {
        if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          redrawInk(strokesRef.current, activeStrokeRef.current);
        });
      }
    },
    [width, height, isDark, verdict]
  );

  useEffect(() => {
    if (verdict && verdict !== prevVerdictRef.current) {
      verdictFadeStartRef.current = performance.now();
    } else if (!verdict) {
      verdictFadeStartRef.current = null;
    }
    prevVerdictRef.current = verdict;
    redrawInk(strokes, activeStrokeRef.current);
  }, [strokes, verdict, redrawInk]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const shouldRejectTouch = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>): boolean => {
      if (e.pointerType !== 'touch') return false;
      if (penSettings.palmRejection === 'pen_only') return true;
      if (penSettings.palmRejection === 'auto') {
        if (penSettings.stylusDetected || stylusSeenRef.current) return true;
        if (Date.now() - lastPenAtRef.current < 900) return true;
      }
      const native = e.nativeEvent as PointerEvent;
      if ((native.width || 0) > 30 || (native.height || 0) > 30) return true;
      return false;
    },
    [penSettings.palmRejection, penSettings.stylusDetected, stylusSeenRef, lastPenAtRef]
  );

  const toPt = (e: React.PointerEvent<HTMLCanvasElement>): HandwritingPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    // Allow minor overhang during fast strokes while keeping coordinates reasonable
    const x = Math.max(-4, Math.min(width + 4, e.clientX - rect.left));
    const y = Math.max(-4, Math.min(height + 4, e.clientY - rect.top));
    return {
      x,
      y,
      p: e.pointerType === 'pen' ? e.pressure : 0.5,
      t: Date.now(),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    if (eraseBoxMode) {
      e.preventDefault();
      if (strokesRef.current.length > 0) {
        onClearBox(boxIndex);
      }
      return;
    }

    if (e.pointerType === 'pen') {
      stylusSeenRef.current = true;
      lastPenAtRef.current = Date.now();
      if (activePointerTypeRef.current === 'touch' && activeStrokeRef.current) {
        activeStrokeRef.current = null;
        activePointerIdRef.current = null;
        activePointerTypeRef.current = null;
        redrawInk(strokesRef.current, null);
      }
      const recent = lastTouchStrokeRef.current;
      if (recent && Date.now() - recent.at < 650) {
        const cleaned = strokesRef.current.filter(s => s.id !== recent.id);
        if (cleaned.length !== strokesRef.current.length) {
          onStrokeEnd(boxIndex, cleaned, row);
        }
        lastTouchStrokeRef.current = null;
      }
    } else if (shouldRejectTouch(e)) {
      return;
    }

    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
      return;
    }

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    activePointerIdRef.current = e.pointerId;
    activePointerTypeRef.current = e.pointerType;

    onStrokeStart(boxIndex);

    const newStroke: HandwritingStroke = {
      id: `${boxIndex}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      tool: 'ballpoint',
      colorId: 'black',
      width: 2.8,
      points: [toPt(e)],
    };
    activeStrokeRef.current = newStroke;
    redrawInk(strokesRef.current, newStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || activePointerIdRef.current !== e.pointerId) return;
    if (e.pointerType === 'pen') {
      lastPenAtRef.current = Date.now();
    } else if (e.pointerType === 'touch' && shouldRejectTouch(e)) {
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      activePointerTypeRef.current = null;
      redrawInk(strokesRef.current, null);
      return;
    }
    e.preventDefault();

    const active = activeStrokeRef.current;
    if (!active) return;

    const native = e.nativeEvent as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] };
    if (typeof native.getCoalescedEvents === 'function') {
      const coalesced = native.getCoalescedEvents();
      if (coalesced.length > 0) {
        const rect = e.currentTarget.getBoundingClientRect();
        for (const ce of coalesced) {
          active.points.push({
            x: Math.max(-4, Math.min(width + 4, ce.clientX - rect.left)),
            y: Math.max(-4, Math.min(height + 4, ce.clientY - rect.top)),
            p: ce.pointerType === 'pen' ? ce.pressure : 0.5,
            t: Date.now(),
          });
        }
      } else {
        active.points.push(toPt(e));
      }
    } else {
      active.points.push(toPt(e));
    }

    redrawInk(strokesRef.current, active);
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'pen') {
      lastPenAtRef.current = Date.now();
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

    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;
    strokeGlowTimesRef.current.set(active.id, performance.now());

    const nextStrokes = [...strokesRef.current, active];
    if (endedType === 'touch') {
      lastTouchStrokeRef.current = { id: active.id, at: Date.now() };
    } else {
      lastTouchStrokeRef.current = null;
    }
    redrawInk(nextStrokes, null);
    onStrokeEnd(boxIndex, nextStrokes, row);
  };

  const hasInk = strokes.length > 0;
  const borderClass =
    verdict === 'correct'
      ? 'border-emerald-500 ring-2 ring-emerald-400/45 shadow-sm shadow-emerald-500/20'
      : verdict === 'wrong'
      ? 'border-rose-500 ring-2 ring-rose-400/45 shadow-sm shadow-rose-500/20'
      : eraseBoxMode && hasInk
      ? 'border-rose-400 hover:border-rose-500 ring-1 ring-rose-300/40'
      : isActive
      ? 'border-purple-500 ring-2 ring-purple-400/40'
      : hasInk
      ? 'border-purple-400/80 dark:border-purple-500/75'
      : 'border-[#C9A45C]/65 dark:border-purple-700/70';

  return (
    <div
      className={`relative shrink-0 rounded-lg overflow-hidden border-[1.5px] transition-all duration-150 ${borderClass} ${
        disabled ? 'opacity-95' : ''
      }`}
      style={{ width, height }}
    >
      <canvas
        ref={bgRef}
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        aria-hidden="true"
      />
      <canvas
        ref={inkRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onContextMenu={e => e.preventDefault()}
        className={`absolute inset-0 w-full h-full touch-none select-none ${
          disabled
            ? 'cursor-default'
            : eraseBoxMode
            ? 'cursor-pointer'
            : 'cursor-crosshair'
        }`}
        style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
        aria-label={`文字入力枠 ${boxIndex + 1}`}
      />

      {/* Subtle slot index for long words (never reveals any recognized char) */}
      {showIndex && (
        <span className="pointer-events-none absolute top-0.5 left-1 text-[9px] font-extrabold leading-none text-[#8B78A6]/70 dark:text-purple-300/45 tabular-nums select-none">
          {boxIndex + 1}
        </span>
      )}

      {/* Tiny verdict corner icon (post-judgment only — never shows recognized char!) */}
      {verdict === 'correct' && (
        <span className="pointer-events-none absolute top-0.5 right-0.5 text-emerald-500">
          <CheckCircle2 className="w-3.5 h-3.5 drop-shadow-xs" />
        </span>
      )}
      {verdict === 'wrong' && (
        <span className="pointer-events-none absolute top-0.5 right-0.5 text-rose-500">
          <XCircle className="w-3.5 h-3.5 drop-shadow-xs" />
        </span>
      )}
      {eraseBoxMode && hasInk && !disabled && (
        <span className="pointer-events-none absolute inset-0 bg-rose-500/12 flex items-center justify-center">
          <Eraser className="w-4 h-4 text-rose-500/80" />
        </span>
      )}
    </div>
  );
};

export interface HandwritingCharBoxPadProps {
  targetClean: string;
  boxStrokes: HandwritingStroke[][];
  onChangeBoxStrokes: (next: HandwritingStroke[][]) => void;
  penSettings: PenSettings;
  isDark: boolean;
  disabled?: boolean;
  /** Post-judgment per-box feedback (null while writing) */
  boxVerdicts?: Array<'correct' | 'wrong' | null>;
  /** Show faint answer letters inside boxes after submission */
  showRevealGhost?: boolean;
  /** Fired immediately after user finishes filling the last empty box (short smart grace delay) */
  onAutoJudgeRequest: () => void;
  /** Current box geometry width/height exposed via callback when judging */
  onBoxHeightChange?: (height: number) => void;
}

export const HandwritingCharBoxPad: React.FC<HandwritingCharBoxPadProps> = ({
  targetClean,
  boxStrokes,
  onChangeBoxStrokes,
  penSettings,
  isDark,
  disabled = false,
  boxVerdicts,
  showRevealGhost = false,
  onAutoJudgeRequest,
  onBoxHeightChange,
}) => {
  const layout = useMemo(() => buildCharBoxLayout(targetClean), [targetClean]);
  const [activeBoxIdx, setActiveBoxIdx] = useState<number>(0);
  const [eraseBoxMode, setEraseBoxMode] = useState<boolean>(false);
  const [largeBoxMode, setLargeBoxMode] = useState<boolean>(false);
  const [containerWidth, setContainerWidth] = useState<number>(560);
  const [undoHistory, setUndoHistory] = useState<Array<{ boxIndex: number; prev: HandwritingStroke[] }>>([]);
  const [boxDims, setBoxDims] = useState<{ w: number; h: number }>({ w: 48, h: 74 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const stylusSeenRef = useRef<boolean>(penSettings.stylusDetected);
  const lastPenAtRef = useRef<number>(0);
  const autoJudgeTimerRef = useRef<number | null>(null);
  const latestBoxStrokesRef = useRef(boxStrokes);
  latestBoxStrokesRef.current = boxStrokes;
  const onAutoJudgeRef = useRef(onAutoJudgeRequest);
  onAutoJudgeRef.current = onAutoJudgeRequest;

  const cancelAutoJudge = useCallback(() => {
    if (autoJudgeTimerRef.current !== null) {
      window.clearTimeout(autoJudgeTimerRef.current);
      autoJudgeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return cancelAutoJudge;
  }, [cancelAutoJudge]);

  useEffect(() => {
    if (disabled) {
      cancelAutoJudge();
      setEraseBoxMode(false);
    }
  }, [disabled, cancelAutoJudge]);

  // Reset history when word changes
  useEffect(() => {
    setActiveBoxIdx(0);
    setUndoHistory([]);
    setEraseBoxMode(false);
    cancelAutoJudge();
  }, [targetClean, cancelAutoJudge]);

  // Responsive box sizing tuned so narrow-gap rows stay readable & finger-friendly on mobile
  useEffect(() => {
    const updateSize = () => {
      const n = Math.max(1, layout.boxCount);
      const containerW = containerRef.current?.getBoundingClientRect().width || 360;
      setContainerWidth(containerW);
      const isWide = containerW >= 540;

      // Choose comfortable single-letter box dimensions (never cramped tiny slivers on phones)
      let w: number;
      let h: number;
      if (largeBoxMode) {
        w = isWide ? 64 : 56;
        h = isWide ? 94 : 84;
      } else if (n <= 6) {
        w = isWide ? 58 : 48;
        h = isWide ? 84 : 74;
      } else if (n <= 9) {
        w = isWide ? 52 : 44;
        h = isWide ? 78 : 70;
      } else if (n <= 12) {
        w = isWide ? 48 : 42;
        h = isWide ? 74 : 68;
      } else {
        w = isWide ? 44 : 40;
        h = isWide ? 70 : 64;
      }

      // Gently nudge down only by a couple px if a medium single word nearly fits one line
      if (!largeBoxMode && layout.groups.length === 1 && n >= 4 && n <= 8) {
        const gapPx = 4;
        const maxFitW = Math.floor((containerW - 18 - gapPx * (n - 1)) / n);
        if (maxFitW >= 40 && maxFitW < w) {
          w = maxFitW;
          h = Math.max(66, Math.min(82, Math.round(w * 1.56)));
        }
      }

      setBoxDims({ w, h });
      onBoxHeightChange?.(h);
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      const obs = new ResizeObserver(updateSize);
      obs.observe(containerRef.current);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [layout.boxCount, layout.groups.length, largeBoxMode, onBoxHeightChange]);

  const handleStrokeStart = useCallback(
    (boxIndex: number) => {
      cancelAutoJudge();
      setActiveBoxIdx(boxIndex);
    },
    [cancelAutoJudge]
  );

  const handleStrokeEnd = useCallback(
    (boxIndex: number, nextStrokes: HandwritingStroke[], row: RulingRowGeometry) => {
      const prevAll = latestBoxStrokesRef.current;
      const prevBox = prevAll[boxIndex] ?? [];
      setUndoHistory(hist => [...hist.slice(-39), { boxIndex, prev: prevBox }]);

      const nextAll = Array.from({ length: layout.boxCount }, (_, i) =>
        i === boxIndex ? nextStrokes : prevAll[i] ?? []
      );
      latestBoxStrokesRef.current = nextAll;
      onChangeBoxStrokes(nextAll);

      // Check immediately if every character box now has at least one stroke
      const allFilled = nextAll.every(s => s.length > 0);
      if (allFilled && !disabled) {
        cancelAutoJudge();
        // Quick local check (~2ms) only to decide whether the user might be mid-letter (e.g. stem of i / t / f / x)
        let delayMs = 300;
        try {
          const quick = recognizeSingleCharacter(nextStrokes, row);
          if (quick?.mightAwaitSecondStroke) {
            delayMs = 560;
          }
        } catch {
          delayMs = 320;
        }
        autoJudgeTimerRef.current = window.setTimeout(() => {
          autoJudgeTimerRef.current = null;
          const cur = latestBoxStrokesRef.current;
          if (cur.length === layout.boxCount && cur.every(s => s.length > 0)) {
            onAutoJudgeRef.current();
          }
        }, delayMs);
      }
    },
    [layout.boxCount, onChangeBoxStrokes, disabled, cancelAutoJudge]
  );

  const handleClearBox = useCallback(
    (boxIndex: number) => {
      cancelAutoJudge();
      const prevAll = latestBoxStrokesRef.current;
      const prevBox = prevAll[boxIndex] ?? [];
      if (prevBox.length === 0) return;
      setUndoHistory(hist => [...hist.slice(-39), { boxIndex, prev: prevBox }]);
      const nextAll = prevAll.map((s, i) => (i === boxIndex ? [] : s));
      latestBoxStrokesRef.current = nextAll;
      onChangeBoxStrokes(nextAll);
      setActiveBoxIdx(boxIndex);
    },
    [cancelAutoJudge, onChangeBoxStrokes]
  );

  const handleUndo = useCallback(() => {
    cancelAutoJudge();
    if (undoHistory.length === 0) return;
    const last = undoHistory[undoHistory.length - 1];
    setUndoHistory(hist => hist.slice(0, -1));
    const nextAll = latestBoxStrokesRef.current.map((s, i) =>
      i === last.boxIndex ? last.prev : s
    );
    latestBoxStrokesRef.current = nextAll;
    onChangeBoxStrokes(nextAll);
    setActiveBoxIdx(last.boxIndex);
  }, [undoHistory, onChangeBoxStrokes, cancelAutoJudge]);

  const handleClearAll = useCallback(() => {
    cancelAutoJudge();
    const empty = Array.from({ length: layout.boxCount }, () => [] as HandwritingStroke[]);
    latestBoxStrokesRef.current = empty;
    onChangeBoxStrokes(empty);
    setUndoHistory([]);
    setActiveBoxIdx(0);
    setEraseBoxMode(false);
  }, [layout.boxCount, onChangeBoxStrokes, cancelAutoJudge]);

  const filledCount = boxStrokes.filter(s => s.length > 0).length;
  const hasAnyInk = filledCount > 0;

  return (
    <div ref={containerRef} className="space-y-2.5">
      {/* Compact fixed ballpoint toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1B142C]/90 px-3 py-1.5">
        <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1E1638] dark:text-[#F5F3FF] select-none">
          <span className="inline-block w-3 h-3 rounded-full bg-[#1F1A2E] dark:bg-[#F3EEFF] ring-1 ring-black/15 dark:ring-white/25" />
          <span>1文字ひと枠</span>
          <span className="text-[11px] font-bold text-[#645785] dark:text-purple-300/80">
            {filledCount}/{layout.boxCount}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setLargeBoxMode(prev => !prev)}
            title={largeBoxMode ? '通常の枠サイズに戻す' : '書きやすい大きめ枠にする'}
            aria-pressed={largeBoxMode}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
              largeBoxMode
                ? 'bg-purple-600 border-purple-600 text-white'
                : 'border-purple-200 dark:border-purple-700 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44]'
            }`}
          >
            {largeBoxMode ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span>{largeBoxMode ? '通常' : '大枠'}</span>
          </button>
          <button
            type="button"
            onClick={() => setEraseBoxMode(prev => !prev)}
            disabled={disabled || !hasAnyInk}
            title="タップした枠だけ消す"
            aria-pressed={eraseBoxMode}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
              eraseBoxMode
                ? 'bg-rose-600 border-rose-600 text-white'
                : 'border-purple-200 dark:border-purple-700 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44]'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>1枠消去</span>
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={disabled || undoHistory.length === 0}
            title="1画戻す"
            aria-label="1画戻す"
            className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[#3D2B5A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44] disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            disabled={disabled || !hasAnyInk}
            title="全消去"
            aria-label="全消去"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800/80 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-35 disabled:cursor-not-allowed text-[11px] font-bold transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>消去</span>
          </button>
        </div>
      </div>

      {/* Tight-gap character boxes grouped by word; long words wrap into balanced rows */}
      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-2.5 py-2.5 px-2 rounded-2xl border border-purple-200/55 dark:border-purple-400/16 dark:border-purple-800/45 bg-purple-50/35 dark:bg-[#140E21]/55">
        {layout.groups.map((group, gIdx) => {
          const gapPx = 4;
          const availW = Math.max(220, containerWidth - 20);
          const maxPerRow = Math.max(3, Math.floor((availW + gapPx) / (boxDims.w + gapPx)));
          const rows: CharBoxLayoutSlot[][] = [];
          if (group.length <= maxPerRow) {
            rows.push(group);
          } else {
            const numRows = Math.ceil(group.length / maxPerRow);
            const balancedSize = Math.ceil(group.length / numRows);
            for (let i = 0; i < group.length; i += balancedSize) {
              rows.push(group.slice(i, i + balancedSize));
            }
          }
          const showIndex = layout.boxCount >= 7;

          return (
            <div key={gIdx} className="flex flex-col items-center gap-2 max-w-full">
              {rows.map((rowSlots, rIdx) => (
                <div
                  key={`${gIdx}-r${rIdx}`}
                  className="inline-flex items-center justify-center gap-[4px] max-w-full"
                >
                  {rowSlots.map((slot, sIdx) => {
                    if (slot.kind === 'symbol') {
                      return (
                        <span
                          key={`sym-${gIdx}-${rIdx}-${sIdx}`}
                          className="px-0.5 text-2xl font-black text-[#4B3969] dark:text-purple-300 select-none self-end pb-4"
                        >
                          {slot.symbol}
                        </span>
                      );
                    }
                    const bIdx = slot.boxIndex ?? 0;
                    return (
                      <SingleCharBoxCanvas
                        key={`box-${bIdx}`}
                        boxIndex={bIdx}
                        width={boxDims.w}
                        height={boxDims.h}
                        strokes={boxStrokes[bIdx] ?? []}
                        isDark={isDark}
                        disabled={disabled}
                        isActive={!disabled && activeBoxIdx === bIdx}
                        verdict={boxVerdicts?.[bIdx] ?? null}
                        revealChar={showRevealGhost ? layout.targetLetters[bIdx] : undefined}
                        showIndex={showIndex}
                        penSettings={penSettings}
                        stylusSeenRef={stylusSeenRef}
                        lastPenAtRef={lastPenAtRef}
                        onStrokeStart={handleStrokeStart}
                        onStrokeEnd={handleStrokeEnd}
                        onClearBox={handleClearBox}
                        eraseBoxMode={eraseBoxMode}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};
