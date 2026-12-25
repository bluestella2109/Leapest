import { StudyDataset } from '../types';

export type PenTool = 'ballpoint' | 'pencil' | 'fountain' | 'marker' | 'eraser';
export type RulingSpacing = 'compact' | 'normal' | 'large';
export type PalmRejectionMode = 'auto' | 'pen_only' | 'all';
export type NotebookHandedness = 'right' | 'left';

export interface PenColorOption {
  id: string;
  label: string;
  lightHex: string;
  darkHex: string;
  swatchHex: string;
}

export const PEN_COLORS: PenColorOption[] = [
  { id: 'black', label: '黒', lightHex: '#1F1A2E', darkHex: '#F3EEFF', swatchHex: '#1F1A2E' },
  { id: 'red', label: '赤', lightHex: '#DC2626', darkHex: '#FB7185', swatchHex: '#DC2626' },
  { id: 'blue', label: '青', lightHex: '#2563EB', darkHex: '#60A5FA', swatchHex: '#2563EB' },
  { id: 'navy', label: '紺', lightHex: '#1E3A8A', darkHex: '#93C5FD', swatchHex: '#1E3A8A' },
  { id: 'purple', label: '紫', lightHex: '#6D28D9', darkHex: '#C4B5FD', swatchHex: '#6D28D9' },
  { id: 'green', label: '緑', lightHex: '#059669', darkHex: '#6EE7B7', swatchHex: '#059669' },
  { id: 'orange', label: '橙', lightHex: '#EA580C', darkHex: '#FDBA74', swatchHex: '#EA580C' },
  { id: 'gold', label: '黄マ', lightHex: '#EAB308', darkHex: '#FDE047', swatchHex: '#EAB308' },
];

export const PEN_TOOL_META: Record<
  PenTool,
  { label: string; shortLabel: string; desc: string; defaultWidth: number; widthMin: number; widthMax: number }
> = {
  ballpoint: {
    label: 'ボールペン',
    shortLabel: 'ボールペン',
    desc: 'くっきり均一な書き心地',
    defaultWidth: 3,
    widthMin: 1.5,
    widthMax: 7,
  },
  pencil: {
    label: '鉛筆',
    shortLabel: '鉛筆',
    desc: 'かすれ感のある柔らかな線',
    defaultWidth: 3.5,
    widthMin: 2,
    widthMax: 9,
  },
  fountain: {
    label: '万年筆',
    shortLabel: '万年筆',
    desc: '筆圧・速度で太さが変化',
    defaultWidth: 4,
    widthMin: 2,
    widthMax: 10,
  },
  marker: {
    label: 'マーカー',
    shortLabel: 'マーカー',
    desc: '半透明の太字ライン',
    defaultWidth: 14,
    widthMin: 8,
    widthMax: 26,
  },
  eraser: {
    label: '消しゴム',
    shortLabel: '消しゴム',
    desc: 'なぞった線をすっきり消去',
    defaultWidth: 18,
    widthMin: 10,
    widthMax: 34,
  },
};

export const RULING_HEIGHT_PX: Record<RulingSpacing, number> = {
  compact: 88,
  normal: 112,
  large: 140,
};

export interface PenSettings {
  tool: PenTool;
  colorId: string;
  width: number;
  showGhostGuide: boolean;
  showCharGuides: boolean;
  rulingSpacing: RulingSpacing;
  /** Palm rejection mode: 'auto' locks out touch automatically when Apple Pencil is detected */
  palmRejection: PalmRejectionMode;
  /** Remembers whether a stylus/Apple Pencil has been detected on this device */
  stylusDetected: boolean;
  /** Notebook spread layout: 'right' puts writing pad on the right, 'left' puts it on the left */
  notebookHandedness: NotebookHandedness;
}

export const DEFAULT_PEN_SETTINGS: PenSettings = {
  tool: 'ballpoint',
  colorId: 'black',
  width: 3,
  showGhostGuide: false,
  showCharGuides: false,
  rulingSpacing: 'normal',
  palmRejection: 'auto',
  stylusDetected: false,
  notebookHandedness: 'right',
};

export interface HandwritingPoint {
  x: number;
  y: number;
  /** Normalized pressure 0..1 */
  p?: number;
  /** Timestamp ms (stored losslessly as relative ms from stroke start) */
  t?: number;
}

export interface HandwritingStroke {
  id: string;
  tool: Exclude<PenTool, 'eraser'>;
  /** Color id (e.g. 'black', 'red') or raw hex fallback */
  colorId: string;
  width: number;
  points: HandwritingPoint[];
}

export interface SavedNotebookEntry {
  strokes: HandwritingStroke[];
  canvasWidth: number;
  canvasHeight: number;
  /** Exact 4-line row height in px when these strokes were written (enables distortion-free uniform scaling!) */
  rowHeight?: number;
  rowCount: number;
  updatedAt: number;
}

export interface RulingRowGeometry {
  index: number;
  top: number;
  mid: number;
  base: number;
  bottom: number;
  height: number;
}

/** Standard English 4-line proportions inside a single row height */
export const RULING_RATIOS = {
  top: 0.14,
  mid: 0.42,
  base: 0.74,
  bottom: 0.94,
} as const;

export function buildRulingRows(
  rowCount: number,
  rowHeight: number,
  paddingTop = 0
): RulingRowGeometry[] {
  const rows: RulingRowGeometry[] = [];
  for (let i = 0; i < rowCount; i++) {
    const rowStart = paddingTop + i * rowHeight;
    rows.push({
      index: i,
      top: rowStart + rowHeight * RULING_RATIOS.top,
      mid: rowStart + rowHeight * RULING_RATIOS.mid,
      base: rowStart + rowHeight * RULING_RATIOS.base,
      bottom: rowStart + rowHeight * RULING_RATIOS.bottom,
      height: rowHeight,
    });
  }
  return rows;
}

const PEN_PREFS_KEY = 'leapest_handwriting_pen_prefs_v1';
const NOTEBOOK_STROKES_KEY = 'leapest_handwriting_notes_v1';
const MAX_NOTEBOOK_ENTRIES = 260;

export function resolveStrokeColor(colorId: string, isDark: boolean): string {
  const found = PEN_COLORS.find(c => c.id === colorId);
  if (found) return isDark ? found.darkHex : found.lightHex;
  if (colorId.startsWith('#')) return colorId;
  return isDark ? '#F3EEFF' : '#1F1A2E';
}

export function loadPenSettings(): PenSettings {
  try {
    const raw = localStorage.getItem(PEN_PREFS_KEY);
    if (!raw) return DEFAULT_PEN_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PenSettings>;
    return {
      ...DEFAULT_PEN_SETTINGS,
      ...parsed,
      tool:
        parsed.tool && parsed.tool in PEN_TOOL_META
          ? parsed.tool
          : DEFAULT_PEN_SETTINGS.tool,
      colorId:
        parsed.colorId && PEN_COLORS.some(c => c.id === parsed.colorId)
          ? parsed.colorId
          : DEFAULT_PEN_SETTINGS.colorId,
      width:
        typeof parsed.width === 'number' && Number.isFinite(parsed.width)
          ? Math.max(1.5, Math.min(34, parsed.width))
          : DEFAULT_PEN_SETTINGS.width,
      rulingSpacing:
        parsed.rulingSpacing === 'compact' ||
        parsed.rulingSpacing === 'normal' ||
        parsed.rulingSpacing === 'large'
          ? parsed.rulingSpacing
          : DEFAULT_PEN_SETTINGS.rulingSpacing,
      palmRejection:
        parsed.palmRejection === 'auto' ||
        parsed.palmRejection === 'pen_only' ||
        parsed.palmRejection === 'all'
          ? parsed.palmRejection
          : DEFAULT_PEN_SETTINGS.palmRejection,
      stylusDetected: Boolean(parsed.stylusDetected),
      notebookHandedness: parsed.notebookHandedness === 'left' ? 'left' : 'right',
    };
  } catch {
    return DEFAULT_PEN_SETTINGS;
  }
}

export function savePenSettings(prefs: PenSettings): void {
  try {
    localStorage.setItem(PEN_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota / storage failures
  }
}

type NotebookStoreMap = Record<string, SavedNotebookEntry>;

function makeNoteKey(dataset: StudyDataset, itemId: number): string {
  return `${dataset}:${itemId}`;
}

function loadNotebookStore(): NotebookStoreMap {
  try {
    const raw = localStorage.getItem(NOTEBOOK_STROKES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as NotebookStoreMap) : {};
  } catch {
    return {};
  }
}

/**
 * Lossless stroke serialization:
 * - Keeps EVERY original point (never drops corners or curves!)
 * - Rounds coordinates only to 0.1px precision (sub-pixel identical on any Retina display)
 * - Preserves pen pressure (p) and relative timing (t) so fountain pen taper stays identical after reload
 */
function serializeStrokesLossless(strokes: HandwritingStroke[]): HandwritingStroke[] {
  return strokes.map(stroke => {
    const t0 = stroke.points[0]?.t ?? 0;
    const hasTimes = stroke.points.some(pt => pt.t !== undefined);
    const hasPressure = stroke.points.some(pt => pt.p !== undefined);

    return {
      ...stroke,
      points: stroke.points.map(pt => {
        const out: HandwritingPoint = {
          x: Math.round(pt.x * 10) / 10,
          y: Math.round(pt.y * 10) / 10,
        };
        if (hasPressure && pt.p !== undefined) {
          out.p = Math.round(pt.p * 100) / 100;
        }
        if (hasTimes && pt.t !== undefined) {
          out.t = Math.max(0, Math.round(pt.t - t0));
        }
        return out;
      }),
    };
  });
}

function persistNotebookStore(store: NotebookStoreMap): void {
  const entries = Object.entries(store);
  if (entries.length > MAX_NOTEBOOK_ENTRIES) {
    entries.sort((a, b) => (a[1].updatedAt || 0) - (b[1].updatedAt || 0));
    const dropCount = entries.length - MAX_NOTEBOOK_ENTRIES;
    for (let i = 0; i < dropCount; i++) {
      delete store[entries[i][0]];
    }
  }
  try {
    localStorage.setItem(NOTEBOOK_STROKES_KEY, JSON.stringify(store));
  } catch {
    // If quota is hit, prune oldest 30% and retry once (never corrupts remaining strokes)
    const sorted = Object.entries(store).sort(
      (a, b) => (a[1].updatedAt || 0) - (b[1].updatedAt || 0)
    );
    const keepFrom = Math.floor(sorted.length * 0.3);
    const pruned: NotebookStoreMap = {};
    for (let i = keepFrom; i < sorted.length; i++) {
      pruned[sorted[i][0]] = sorted[i][1];
    }
    try {
      localStorage.setItem(NOTEBOOK_STROKES_KEY, JSON.stringify(pruned));
    } catch {
      // Give up silently
    }
  }
}

export function loadNotebookEntry(
  dataset: StudyDataset,
  itemId: number
): SavedNotebookEntry | null {
  const store = loadNotebookStore();
  return store[makeNoteKey(dataset, itemId)] ?? null;
}

export function saveNotebookEntry(
  dataset: StudyDataset,
  itemId: number,
  entry: Omit<SavedNotebookEntry, 'updatedAt'>
): void {
  const store = loadNotebookStore();
  const key = makeNoteKey(dataset, itemId);
  if (entry.strokes.length === 0) {
    delete store[key];
  } else {
    store[key] = {
      ...entry,
      strokes: serializeStrokesLossless(entry.strokes),
      updatedAt: Date.now(),
    };
  }
  persistNotebookStore(store);
}

export function getSavedNotebookItemIds(dataset: StudyDataset): Set<number> {
  const store = loadNotebookStore();
  const prefix = `${dataset}:`;
  const ids = new Set<number>();
  for (const key of Object.keys(store)) {
    if (key.startsWith(prefix) && store[key]?.strokes?.length > 0) {
      const id = Number(key.slice(prefix.length));
      if (Number.isFinite(id)) ids.add(id);
    }
  }
  return ids;
}

export function clearNotebookDataset(dataset: StudyDataset): void {
  const store = loadNotebookStore();
  const prefix = `${dataset}:`;
  for (const key of Object.keys(store)) {
    if (key.startsWith(prefix)) {
      delete store[key];
    }
  }
  persistNotebookStore(store);
}
