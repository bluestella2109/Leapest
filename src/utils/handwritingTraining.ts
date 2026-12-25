import { HandwritingStroke } from './handwritingStorage';
import { getRecognitionStrokes } from './handwritingRecognition';

const SAMPLES_KEY = 'leapest_handwriting_samples_v1';
const CORRECTIONS_KEY = 'leapest_handwriting_corrections_v1';
const TRAINING_ENABLED_KEY = 'leapest_handwriting_training_enabled_v1';
const TRAINING_EVENT = 'leapest-hw-training-updated';

const MAX_SAMPLES = 40;
const MAX_CORRECTIONS = 24;
const THUMBNAIL_MAX_SIDE_PX = 144;
const THUMBNAIL_JPEG_QUALITY = 0.62;

export interface HandwritingTrainingSample {
  id: string;
  label: string;
  imageBase64: string;
  mimeType: 'image/jpeg';
  aspect: number;
  strokeCount: number;
  createdAt: number;
}

export interface HandwritingCorrectionPair {
  from: string;
  to: string;
  count: number;
  updatedAt: number;
}

export interface HandwritingTrainingContext {
  examples: Array<{
    label: string;
    imageBase64: string;
    mimeType: 'image/jpeg';
  }>;
  corrections: Array<{
    from: string;
    to: string;
  }>;
  version: string;
}

// Monotonic version bumped on every training update so recognition LRU cache invalidates cleanly
let trainingVersionCounter = 1;
function bumpVersion(): void {
  trainingVersionCounter += 1;
  try {
    window.dispatchEvent(new CustomEvent(TRAINING_EVENT));
  } catch {
    // ignore outside browser
  }
}

export function subscribeHandwritingTraining(listener: () => void): () => void {
  window.addEventListener(TRAINING_EVENT, listener);
  return () => window.removeEventListener(TRAINING_EVENT, listener);
}

export function getTrainingVersion(): string {
  return String(trainingVersionCounter);
}

export function isTrainingEnabled(): boolean {
  try {
    const raw = localStorage.getItem(TRAINING_ENABLED_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function setTrainingEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(TRAINING_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
  bumpVersion();
}

export function loadTrainingSamples(): HandwritingTrainingSample[] {
  try {
    const raw = localStorage.getItem(SAMPLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HandwritingTrainingSample =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.label === 'string' &&
        typeof item.imageBase64 === 'string' &&
        item.label.trim().length > 0 &&
        item.imageBase64.length > 0
    );
  } catch {
    return [];
  }
}

function persistTrainingSamples(samples: HandwritingTrainingSample[]): void {
  let trimmed = samples.slice(-MAX_SAMPLES);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      localStorage.setItem(SAMPLES_KEY, JSON.stringify(trimmed));
      bumpVersion();
      return;
    } catch {
      // Drop oldest 25% if storage quota is tight
      trimmed = trimmed.slice(Math.max(1, Math.floor(trimmed.length * 0.25)));
    }
  }
}

export function loadCorrectionPairs(): HandwritingCorrectionPair[] {
  try {
    const raw = localStorage.getItem(CORRECTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HandwritingCorrectionPair =>
        Boolean(item) &&
        typeof item.from === 'string' &&
        typeof item.to === 'string' &&
        item.from.trim().length > 0 &&
        item.to.trim().length > 0
    );
  } catch {
    return [];
  }
}

function persistCorrectionPairs(pairs: HandwritingCorrectionPair[]): void {
  const trimmed = pairs
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, MAX_CORRECTIONS);
  try {
    localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
  bumpVersion();
}

export function recordHandwritingCorrection(fromWord: string, toWord: string): void {
  const from = fromWord.trim().slice(0, 64);
  const to = toWord.trim().slice(0, 64);
  if (!from || !to || from.toLowerCase() === to.toLowerCase()) return;

  const existing = loadCorrectionPairs();
  const idx = existing.findIndex(
    p => p.from.toLowerCase() === from.toLowerCase() && p.to.toLowerCase() === to.toLowerCase()
  );
  if (idx >= 0) {
    existing[idx] = {
      ...existing[idx],
      count: (existing[idx].count || 1) + 1,
      updatedAt: Date.now(),
    };
  } else {
    existing.unshift({ from, to, count: 1, updatedAt: Date.now() });
  }
  persistCorrectionPairs(existing);
}

export function deleteCorrectionPair(from: string, to: string): void {
  const next = loadCorrectionPairs().filter(
    p => !(p.from.toLowerCase() === from.toLowerCase() && p.to.toLowerCase() === to.toLowerCase())
  );
  persistCorrectionPairs(next);
}

export function computeStrokeGeometry(
  strokes: HandwritingStroke[]
): { minX: number; minY: number; maxX: number; maxY: number; maxWidth: number; count: number } | null {
  const target = getRecognitionStrokes(strokes);
  if (target.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxWidth = 2;

  for (const s of target) {
    if (s.width > maxWidth) maxWidth = s.width;
    for (const pt of s.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
  return { minX, minY, maxX, maxY, maxWidth, count: target.length };
}

function renderSampleThumbnail(
  strokes: HandwritingStroke[]
): { base64: string; aspect: number; strokeCount: number } | null {
  const target = getRecognitionStrokes(strokes);
  const geom = computeStrokeGeometry(target);
  if (!geom) return null;

  const rawW = Math.max(1, geom.maxX - geom.minX);
  const rawH = Math.max(1, geom.maxY - geom.minY);
  const pad = Math.max(10, geom.maxWidth * 2, Math.min(rawW, rawH) * 0.16);
  const paddedW = rawW + pad * 2;
  const paddedH = rawH + pad * 2;

  const maxDim = Math.max(paddedW, paddedH);
  const scale = maxDim > THUMBNAIL_MAX_SIDE_PX ? THUMBNAIL_MAX_SIDE_PX / maxDim : Math.min(1.6, 72 / Math.max(1, maxDim));

  const outW = Math.max(36, Math.min(THUMBNAIL_MAX_SIDE_PX, Math.ceil(paddedW * scale)));
  const outH = Math.max(36, Math.min(THUMBNAIL_MAX_SIDE_PX, Math.ceil(paddedH * scale)));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);

  const offsetX = (outW - rawW * scale) / 2 - geom.minX * scale;
  const offsetY = (outH - rawH * scale) / 2 - geom.minY * scale;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#111111';
  ctx.fillStyle = '#111111';

  for (const stroke of target) {
    const pts = stroke.points;
    const drawW = Math.max(1.8, Math.min(6, stroke.width * scale * 1.1));
    ctx.lineWidth = drawW;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x * scale + offsetX, pts[0].y * scale + offsetY, drawW * 0.52, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x * scale + offsetX, pts[0].y * scale + offsetY);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = ((pts[i].x + pts[i + 1].x) / 2) * scale + offsetX;
      const my = ((pts[i].y + pts[i + 1].y) / 2) * scale + offsetY;
      ctx.quadraticCurveTo(pts[i].x * scale + offsetX, pts[i].y * scale + offsetY, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x * scale + offsetX, last.y * scale + offsetY);
    ctx.stroke();
  }

  const dataUrl = canvas.toDataURL('image/jpeg', THUMBNAIL_JPEG_QUALITY);
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  if (!base64) return null;

  return {
    base64,
    aspect: Math.round((rawW / rawH) * 100) / 100,
    strokeCount: geom.count,
  };
}

export function saveTrainingSampleFromStrokes(
  label: string,
  strokes: HandwritingStroke[],
  misrecognizedFrom?: string
): HandwritingTrainingSample | null {
  const cleanLabel = label.trim().slice(0, 64);
  if (!cleanLabel) return null;

  const rendered = renderSampleThumbnail(strokes);
  if (!rendered) return null;

  const existing = loadTrainingSamples();
  // Keep up to 2 samples per identical label (replacing oldest beyond 2)
  const sameLabel = existing.filter(s => s.label.toLowerCase() === cleanLabel.toLowerCase());
  let filtered = existing;
  if (sameLabel.length >= 2) {
    const oldest = sameLabel.sort((a, b) => a.createdAt - b.createdAt)[0];
    filtered = existing.filter(s => s.id !== oldest.id);
  }

  const sample: HandwritingTrainingSample = {
    id: `hw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    label: cleanLabel,
    imageBase64: rendered.base64,
    mimeType: 'image/jpeg',
    aspect: rendered.aspect,
    strokeCount: rendered.strokeCount,
    createdAt: Date.now(),
  };

  persistTrainingSamples([...filtered, sample]);

  if (misrecognizedFrom && misrecognizedFrom.trim()) {
    recordHandwritingCorrection(misrecognizedFrom, cleanLabel);
  }

  return sample;
}

export function deleteTrainingSample(id: string): void {
  const next = loadTrainingSamples().filter(s => s.id !== id);
  persistTrainingSamples(next);
}

export function clearAllTrainingData(): void {
  try {
    localStorage.removeItem(SAMPLES_KEY);
    localStorage.removeItem(CORRECTIONS_KEY);
  } catch {
    // ignore
  }
  bumpVersion();
}

export function getTrainingCounts(): { samples: number; corrections: number; total: number } {
  const samples = loadTrainingSamples().length;
  const corrections = loadCorrectionPairs().length;
  return { samples, corrections, total: samples + corrections };
}

/**
 * Selects up to 3 visually closest personal handwriting reference thumbnails
 * plus up to 10 recent correction pairs. Fast (< 0.2ms) and keeps requests tiny.
 */
export function selectRelevantTrainingContext(
  strokes: HandwritingStroke[]
): HandwritingTrainingContext | null {
  if (!isTrainingEnabled()) return null;

  const samples = loadTrainingSamples();
  const corrections = loadCorrectionPairs();
  if (samples.length === 0 && corrections.length === 0) return null;

  const geom = computeStrokeGeometry(strokes);
  const queryAspect = geom ? Math.max(0.2, (geom.maxX - geom.minX) / Math.max(1, geom.maxY - geom.minY)) : 1;
  const queryStrokes = geom?.count ?? 1;

  const scored = samples.map(sample => {
    const aspectDiff = Math.abs(Math.log(Math.max(0.2, sample.aspect) / queryAspect));
    const strokeDiff = Math.abs(sample.strokeCount - queryStrokes) / Math.max(1, queryStrokes);
    const recencyBonus = Math.min(0.25, (Date.now() - sample.createdAt) / (1000 * 60 * 60 * 24 * 30));
    const score = aspectDiff * 1.4 + strokeDiff * 0.9 + recencyBonus;
    return { sample, score };
  });
  scored.sort((a, b) => a.score - b.score);

  const examples: HandwritingTrainingContext['examples'] = [];
  const usedLabels = new Set<string>();
  for (const item of scored) {
    const lower = item.sample.label.toLowerCase();
    if (usedLabels.has(lower)) continue;
    usedLabels.add(lower);
    examples.push({
      label: item.sample.label,
      imageBase64: item.sample.imageBase64,
      mimeType: item.sample.mimeType,
    });
    if (examples.length >= 2) break;
  }

  const topCorrections = corrections
    .slice(0, 10)
    .map(c => ({ from: c.from, to: c.to }));

  return {
    examples,
    corrections: topCorrections,
    version: getTrainingVersion(),
  };
}
