import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Highlighter, MousePointer2, PenTool, Trash2, Undo2 } from 'lucide-react';

export type InkToolMode = 'select' | 'pen' | 'marker' | 'eraser';

interface NormalizedPoint {
  x: number; // 0..1 relative to canvas width
  y: number; // 0..1 relative to canvas height
}

interface InkStroke {
  tool: 'pen' | 'marker';
  color: string;
  width: number; // px at reference width
  points: NormalizedPoint[];
}

const INK_STORAGE_KEY = 'leapest_textbook_ink_v1';

const PEN_COLORS = [
  { id: 'indigo', label: '紺', pen: '#312E81', marker: 'rgba(129, 140, 248, 0.34)' },
  { id: 'rose', label: '赤', pen: '#BE123C', marker: 'rgba(251, 113, 133, 0.34)' },
  { id: 'amber', label: '黄', pen: '#B45309', marker: 'rgba(250, 204, 21, 0.42)' },
  { id: 'emerald', label: '緑', pen: '#047857', marker: 'rgba(52, 211, 153, 0.34)' },
  { id: 'sky', label: '青', pen: '#0369A1', marker: 'rgba(56, 189, 248, 0.34)' },
];

function loadInkMap(): Record<string, InkStroke[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(INK_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveInkStrokes(lessonId: string, strokes: InkStroke[]): void {
  if (typeof window === 'undefined') return;
  try {
    const map = loadInkMap();
    if (strokes.length === 0) delete map[lessonId];
    else map[lessonId] = strokes;
    window.localStorage.setItem(INK_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

interface PlainTextInkToolbarProps {
  tool: InkToolMode;
  onChangeTool: (tool: InkToolMode) => void;
  colorId: string;
  onChangeColorId: (id: string) => void;
  canUndo: boolean;
  hasStrokes: boolean;
  onUndo: () => void;
  onClearAll: () => void;
}

export const PlainTextInkToolbar: React.FC<PlainTextInkToolbarProps> = ({
  tool,
  onChangeTool,
  colorId,
  onChangeColorId,
  canUndo,
  hasStrokes,
  onUndo,
  onClearAll,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/60 dark:border-purple-400/16 shadow-xs">
      <div className="flex flex-wrap items-center gap-1">
        {(
          [
            { id: 'select', label: '選択', icon: MousePointer2 },
            { id: 'pen', label: 'ペン', icon: PenTool },
            { id: 'marker', label: 'マーカー', icon: Highlighter },
            { id: 'eraser', label: '消しゴム', icon: Eraser },
          ] as const
        ).map(item => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setConfirmClear(false);
                onChangeTool(item.id);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                active
                  ? item.id === 'marker'
                    ? 'bg-amber-400 text-[#1E1638] shadow-xs'
                    : item.id === 'pen'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : item.id === 'eraser'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-[#1E1638] dark:bg-purple-200 text-white dark:text-[#1F183B]'
                  : 'text-[#594E78] dark:text-purple-200 hover:bg-purple-100/70 dark:hover:bg-purple-900/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5">
        {(tool === 'pen' || tool === 'marker') && (
          <div className="flex items-center gap-1 pr-1.5 mr-0.5 border-r border-purple-200 dark:border-purple-700">
            {PEN_COLORS.map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => onChangeColorId(c.id)}
                aria-label={`${c.label}色`}
                className={`w-5 h-5 rounded-full border-2 transition cursor-pointer ${
                  colorId === c.id ? 'border-[#1E1638] dark:border-white scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: c.pen }}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[#594E78] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 disabled:opacity-35 cursor-pointer disabled:cursor-default"
          aria-label="1つ戻す"
          title="1つ戻す"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>

        {confirmClear ? (
          <button
            type="button"
            onClick={() => {
              onClearAll();
              setConfirmClear(false);
            }}
            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
          >
            消去確定
          </button>
        ) : (
          <button
            type="button"
            disabled={!hasStrokes}
            onClick={() => setConfirmClear(true)}
            className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[#594E78] dark:text-purple-200 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-35 cursor-pointer disabled:cursor-default"
            aria-label="すべて消去"
            title="すべて消去"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

interface PlainTextInkCanvasProps {
  lessonId: string;
  tool: InkToolMode;
  colorId: string;
  strokes: InkStroke[];
  onChangeStrokes: (next: InkStroke[]) => void;
}

export const PlainTextInkCanvas: React.FC<PlainTextInkCanvasProps> = ({
  lessonId,
  tool,
  colorId,
  strokes,
  onChangeStrokes,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activeStrokeRef = useRef<InkStroke | null>(null);

  const redraw = useCallback(
    (strokeList: InkStroke[], draft?: InkStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const all = draft ? [...strokeList, draft] : strokeList;
      for (const s of all) {
        if (s.points.length === 0) continue;
        ctx.beginPath();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
        // Use source-over with translucent marker RGBA so highlights stay visible in both light and dark mode
        ctx.globalCompositeOperation = 'source-over';

        const p0 = s.points[0];
        ctx.moveTo(p0.x * width, p0.y * height);
        if (s.points.length === 1) {
          ctx.lineTo(p0.x * width + 0.5, p0.y * height + 0.5);
        } else {
          for (let i = 1; i < s.points.length; i++) {
            const p = s.points[i];
            ctx.lineTo(p.x * width, p.y * height);
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    },
    []
  );

  // Sync canvas size with parent article element via ResizeObserver
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    const parent = canvas.parentElement;

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      redraw(strokes, activeStrokeRef.current);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [strokes, redraw]);

  useEffect(() => {
    redraw(strokes, null);
  }, [strokes, redraw, lessonId]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormalizedPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const eraseNear = (pt: NormalizedPoint) => {
    const hitRadius = 0.032;
    const next = strokes.filter(s => {
      const hit = s.points.some(p => Math.hypot(p.x - pt.x, p.y - pt.y) < hitRadius);
      return !hit;
    });
    if (next.length !== strokes.length) {
      onChangeStrokes(next);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'select') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);

    if (tool === 'eraser') {
      drawingRef.current = true;
      eraseNear(pt);
      return;
    }

    const preset = PEN_COLORS.find(c => c.id === colorId) ?? PEN_COLORS[0];
    const stroke: InkStroke = {
      tool,
      color: tool === 'marker' ? preset.marker : preset.pen,
      width: tool === 'marker' ? 18 : 2.6,
      points: [pt],
    };
    drawingRef.current = true;
    activeStrokeRef.current = stroke;
    redraw(strokes, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || tool === 'select') return;
    e.preventDefault();
    const pt = getNormPoint(e);

    if (tool === 'eraser') {
      eraseNear(pt);
      return;
    }

    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.points.push(pt);
    redraw(strokes, activeStrokeRef.current);
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (tool !== 'eraser' && activeStrokeRef.current) {
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      const next = [...strokes, finished];
      onChangeStrokes(next);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      className={`absolute inset-0 w-full h-full rounded-3xl z-10 ${
        tool === 'select'
          ? 'pointer-events-none'
          : tool === 'eraser'
          ? 'cursor-cell touch-none'
          : 'cursor-crosshair touch-none'
      }`}
      aria-label="手書きメモ・マーカー用レイヤー"
    />
  );
};

export function useLessonInkStrokes(lessonId: string | null) {
  const [strokes, setStrokes] = useState<InkStroke[]>(() => {
    if (!lessonId) return [];
    return loadInkMap()[lessonId] ?? [];
  });

  useEffect(() => {
    if (!lessonId) {
      setStrokes([]);
      return;
    }
    setStrokes(loadInkMap()[lessonId] ?? []);
  }, [lessonId]);

  const updateStrokes = useCallback(
    (next: InkStroke[]) => {
      setStrokes(next);
      if (lessonId) saveInkStrokes(lessonId, next);
    },
    [lessonId]
  );

  const undo = useCallback(() => {
    setStrokes(prev => {
      const next = prev.slice(0, -1);
      if (lessonId) saveInkStrokes(lessonId, next);
      return next;
    });
  }, [lessonId]);

  const clearAll = useCallback(() => {
    setStrokes([]);
    if (lessonId) saveInkStrokes(lessonId, []);
  }, [lessonId]);

  return { strokes, updateStrokes, undo, clearAll };
}
