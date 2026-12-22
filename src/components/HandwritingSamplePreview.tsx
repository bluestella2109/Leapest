import React, { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { TrainingSample, SampleSource } from '../utils/handwritingTrainer';
import { GRID } from '../utils/handwritingRecognizer';

export function formatSampleSourceLabel(source: SampleSource): string {
  switch (source) {
    case 'manual':
      return '手書き';
    case 'json_import':
      return 'JSON取込';
    case 'csv_import':
      return 'CSV取込';
    case 'synthetic':
      return '合成生成';
    default:
      return source;
  }
}

export function formatSampleDate(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  try {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}/${m}/${day} ${hh}:${mm}`;
  } catch {
    return '—';
  }
}

const STROKE_ORDER_PALETTE = [
  '#7C3AED', // 1st stroke: violet
  '#0284C7', // 2nd stroke: sky
  '#059669', // 3rd stroke: emerald
  '#D97706', // 4th stroke: amber
  '#DC2626', // 5th stroke: crimson
];

interface AspectBitmapCanvasProps {
  aspectVec: number[];
  size: number;
  isDark: boolean;
  className?: string;
}

const AspectBitmapCanvas: React.FC<AspectBitmapCanvasProps> = ({
  aspectVec,
  size,
  isDark,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const px = Math.round(size * dpr);
    canvas.width = px;
    canvas.height = px;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);

    if (!aspectVec || aspectVec.length < GRID * GRID) return;

    const off = document.createElement('canvas');
    off.width = GRID;
    off.height = GRID;
    const octx = off.getContext('2d');
    if (!octx) return;

    const img = octx.createImageData(GRID, GRID);
    const data = img.data;
    const r = isDark ? 243 : 36;
    const g = isDark ? 238 : 23;
    const b = isDark ? 255 : 56;

    for (let i = 0; i < GRID * GRID; i++) {
      const val = Math.max(0, Math.min(1, aspectVec[i] ?? 0));
      const alpha = Math.round(Math.pow(val, 0.85) * 255);
      const idx = i * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = alpha;
    }
    octx.putImageData(img, 0, 0);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, px, px);
  }, [aspectVec, size, isDark]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={className}
      aria-hidden="true"
    />
  );
};

interface HandwritingSampleThumbnailProps {
  sample: TrainingSample;
  size?: number;
  isDark?: boolean;
  showStrokeOrder?: boolean;
  forceBitmap?: boolean;
}

export const HandwritingSampleThumbnail: React.FC<HandwritingSampleThumbnailProps> = ({
  sample,
  size = 44,
  isDark = false,
  showStrokeOrder = false,
  forceBitmap = false,
}) => {
  const hasStrokes =
    !forceBitmap && Array.isArray(sample.orderedStrokes) && sample.orderedStrokes.length > 0;

  if (!hasStrokes) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-purple-200/80 dark:border-purple-800/70 bg-white dark:bg-[#1B142B] shrink-0 overflow-hidden"
        style={{ width: size, height: size }}
      >
        <AspectBitmapCanvas
          aspectVec={sample.aspectVec}
          size={Math.max(16, size - 4)}
          isDark={isDark}
        />
      </div>
    );
  }

  const strokes = sample.orderedStrokes!;
  const ar = Math.max(0.28, Math.min(1.6, sample.aspectRatio || 0.75));
  const inner = 80; // coordinate space inside 100x100 SVG viewBox
  const drawW = ar >= 1 ? inner : inner * ar;
  const drawH = ar >= 1 ? inner / ar : inner;
  const ox = (100 - drawW) / 2;
  const oy = (100 - drawH) / 2;

  return (
    <div
      className="flex items-center justify-center rounded-lg border border-purple-200/80 dark:border-purple-800/70 bg-white dark:bg-[#1B142B] shrink-0 overflow-hidden"
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className="block"
        aria-hidden="true"
      >
        {showStrokeOrder && (
          <>
            <line x1="8" y1="22" x2="92" y2="22" stroke={isDark ? '#3B2C5E' : '#E9D5FF'} strokeWidth="1" strokeDasharray="3 3" />
            <line x1="8" y1="50" x2="92" y2="50" stroke={isDark ? '#3B2C5E' : '#E9D5FF'} strokeWidth="1" strokeDasharray="3 3" />
            <line x1="8" y1="78" x2="92" y2="78" stroke={isDark ? '#4C3978' : '#DDD6FE'} strokeWidth="1.2" />
          </>
        )}
        {strokes.map((st, idx) => {
          const pts = st.pts || [];
          if (pts.length === 0) return null;
          const color = showStrokeOrder
            ? STROKE_ORDER_PALETTE[idx % STROKE_ORDER_PALETTE.length]
            : isDark
              ? '#F3EEFF'
              : '#241738';
          const mapped = pts.map(([x, y]) => [ox + x * drawW, oy + y * drawH] as const);
          const strokeWidth = showStrokeOrder ? 5.2 : 6.4;

          if (st.isDot || mapped.length === 1) {
            const [cx, cy] = mapped[0];
            return (
              <g key={idx}>
                <circle cx={cx} cy={cy} r={showStrokeOrder ? 4 : 4.2} fill={color} />
                {showStrokeOrder && (
                  <text
                    x={Math.min(92, cx + 6)}
                    y={Math.max(12, cy - 4)}
                    fontSize="10"
                    fontWeight="700"
                    fill={color}
                  >
                    {idx + 1}
                  </text>
                )}
              </g>
            );
          }

          const d = mapped
            .map(([px, py], pIdx) => `${pIdx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`)
            .join(' ');
          const [sx, sy] = mapped[0];

          return (
            <g key={idx}>
              <path
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {showStrokeOrder && (
                <>
                  <circle cx={sx} cy={sy} r={3.6} fill={color} />
                  <text
                    x={Math.min(90, sx + 5)}
                    y={Math.max(12, sy - 4)}
                    fontSize="10"
                    fontWeight="700"
                    fill={color}
                  >
                    {idx + 1}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface HandwritingSampleDetailModalProps {
  sample: TrainingSample | null;
  isDark: boolean;
  isBusy: boolean;
  onClose: () => void;
  onDelete: (id: string) => Promise<void> | void;
}

export const HandwritingSampleDetailModal: React.FC<HandwritingSampleDetailModalProps> = ({
  sample,
  isDark,
  isBusy,
  onClose,
  onDelete,
}) => {
  const [showOrder, setShowOrder] = useState(true);

  useEffect(() => {
    if (!sample) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sample, onClose]);

  if (!sample) return null;

  const hasStrokes =
    Array.isArray(sample.orderedStrokes) && sample.orderedStrokes.length > 0;
  const strokeCount = sample.strokeCount ?? sample.orderedStrokes?.length ?? null;
  const isUpper = sample.label >= 'A' && sample.label <= 'Z';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="hw-sample-detail-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#1B142B] shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-purple-200/80 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#23193A]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] flex items-center justify-center text-xl font-extrabold text-[#241738] dark:text-purple-50 shrink-0">
              {sample.label}
            </span>
            <div className="min-w-0">
              <h3
                id="hw-sample-detail-title"
                className="text-sm font-extrabold text-[#241738] dark:text-purple-50 truncate"
              >
                サンプル詳細プレビュー
              </h3>
              <p className="text-[11px] text-[#6E5B8C] dark:text-purple-300/80 truncate">
                {formatSampleSourceLabel(sample.source)} · {isUpper ? '大文字' : '小文字'} ·{' '}
                <span className="tabular-nums">{formatSampleDate(sample.createdAt)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#5D4B7A] dark:text-purple-300 cursor-pointer"
            aria-label="プレビューを閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Visual previews */}
          <div className="flex flex-wrap items-center justify-center gap-4">
            {hasStrokes && (
              <div className="flex flex-col items-center gap-1.5">
                <HandwritingSampleThumbnail
                  sample={sample}
                  size={156}
                  isDark={isDark}
                  showStrokeOrder={showOrder}
                />
                <div className="flex items-center gap-2 text-[11px] text-[#5D4B7A] dark:text-purple-300">
                  <span>筆跡ストローク</span>
                  <button
                    type="button"
                    onClick={() => setShowOrder(v => !v)}
                    className="underline hover:text-purple-700 dark:hover:text-purple-100 cursor-pointer"
                  >
                    {showOrder ? '書き順番号を隠す' : '書き順番号を表示'}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col items-center gap-1.5">
              <HandwritingSampleThumbnail
                sample={sample}
                size={156}
                isDark={isDark}
                forceBitmap
              />
              <span className="text-[11px] text-[#5D4B7A] dark:text-purple-300">
                20×20 特徴ビットマップ
              </span>
            </div>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-purple-100 dark:border-purple-800/50 text-xs">
            <div className="rounded-lg border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/40 dark:bg-[#23193A]/60 px-3 py-2">
              <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/75">画数 / 点数</div>
              <div className="font-bold text-[#241738] dark:text-purple-50 tabular-nums mt-0.5">
                {strokeCount !== null ? `${strokeCount} 画` : '—'}
                {hasStrokes && (
                  <span className="text-[10px] font-normal text-[#6E5B8C] dark:text-purple-300/80 ml-1">
                    ({sample.orderedStrokes![0]?.pts?.length ?? 0}点/画)
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-lg border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/40 dark:bg-[#23193A]/60 px-3 py-2">
              <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/75">縦横比 / 閉領域</div>
              <div className="font-bold text-[#241738] dark:text-purple-50 tabular-nums mt-0.5">
                {sample.aspectRatio.toFixed(2)} / {sample.holes} 個
              </div>
            </div>
            <div className="rounded-lg border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/40 dark:bg-[#23193A]/60 px-3 py-2 col-span-2 sm:col-span-1">
              <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/75">補助特徴</div>
              <div className="font-bold text-[#241738] dark:text-purple-50 mt-0.5">
                {sample.hasUpperDot ? '上点あり' : sample.hasCrossbar ? '横棒あり' : '標準'}
              </div>
            </div>
          </div>

          <div className="text-[11px] font-mono text-[#6E5B8C] dark:text-purple-300/75 bg-purple-50/50 dark:bg-[#23193A]/50 border border-purple-200/60 dark:border-purple-800/40 rounded-lg px-3 py-2 break-all">
            ID: {sample.id}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-purple-200/80 dark:border-purple-800/60 bg-purple-50/50 dark:bg-[#23193A]/60">
          <button
            type="button"
            disabled={isBusy}
            onClick={async () => {
              await onDelete(sample.id);
              onClose();
            }}
            className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>このサンプルを削除</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer transition"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
