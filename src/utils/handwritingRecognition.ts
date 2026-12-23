import type { HandwritingPoint, HandwritingStroke } from './handwritingStorage';

type Point = { x: number; y: number };
type Ink = Point[][];
type Template = { char: string; strokes: Ink };

// Coordinates use a common baseline at 9 and x-height at 4. A slash lifts the pen.
// These are manually drawn geometric prototypes, not a trained model.
const outlines: Record<string, string[]> = {
  a: ['8,5 6,4 3,4 1,6 1,8 3,9 5,9 8,5 8,9', '8,5 6,4 3,4 1,6 1,8 3,9 6,8 8,5 / 8,4 8,9'],
  b: ['1,0 1,9 1,6 3,4 6,4 8,6 8,8 6,9 3,9 1,8'],
  c: ['8,5 6,4 3,4 1,6 1,8 3,9 6,9 8,8'],
  d: ['8,0 8,9 8,5 6,4 3,4 1,6 1,8 3,9 5,9 8,7', '8,5 6,4 3,4 1,6 1,8 3,9 6,9 8,7 / 8,0 8,9'],
  e: ['1,7 7,6 8,5 6,4 3,4 1,6 1,8 3,9 6,9 8,8'],
  f: ['3,11 3,3 4,1 6,0 8,1 / 1,4 7,4'],
  g: ['8,5 6,4 3,4 1,6 1,8 3,9 5,9 8,6 8,10 7,12 4,13 2,12'],
  h: ['1,0 1,9 1,7 4,4 6,4 8,6 8,9', '1,0 1,9 / 1,7 4,4 6,4 8,6 8,9'],
  i: ['3,4 3,9 / 3,1'],
  j: ['5,4 5,10 4,12 2,13 0,12 / 5,1'],
  k: ['1,0 1,9 / 8,4 1,7 8,9'],
  l: ['3,0 3,9', '3,0 3,8 4,9'],
  m: ['1,9 1,4 1,6 3,4 5,4 6,6 6,9 6,6 8,4 10,4 12,6 12,9'],
  n: ['1,9 1,4 1,6 4,4 6,4 8,6 8,9'],
  o: ['5,4 3,4 1,6 1,8 3,9 6,9 8,7 8,5 6,4 5,4', '5,4 8,5 8,7 6,9 3,9 1,8 1,6 3,4 5,4'],
  p: ['1,13 1,4 1,6 3,4 6,4 8,6 8,8 6,9 3,9 1,8'],
  q: ['8,13 8,4 8,5 6,4 3,4 1,6 1,8 3,9 5,9 8,7'],
  r: ['1,9 1,4 1,6 4,4 7,4'],
  s: ['8,5 6,4 3,4 1,5 2,6 6,7 8,8 6,9 3,9 1,8'],
  t: ['4,1 4,8 5,9 7,9 8,8 / 1,4 8,4'],
  u: ['1,4 1,7 2,9 5,9 8,6 8,4 8,9'],
  v: ['1,4 4,9 5,9 8,4'],
  w: ['1,4 3,9 4,9 7,5 9,9 10,9 13,4'],
  x: ['1,4 8,9 / 8,4 1,9'],
  y: ['1,4 4,9 8,4 5,10 3,13 1,13'],
  z: ['1,4 8,4 1,9 8,9'],
  A: ['0,9 4,0 5,0 9,9 / 2,6 7,6'],
  B: ['1,9 1,0 5,0 8,1 8,3 5,4 1,4 6,4 9,6 8,8 6,9 1,9'],
  C: ['9,2 7,0 4,0 1,2 0,5 1,8 4,9 7,9 9,7'],
  D: ['1,9 1,0 4,0 8,2 9,5 8,7 5,9 1,9'],
  E: ['8,0 1,0 1,9 8,9 / 1,4 7,4'],
  F: ['1,9 1,0 8,0 / 1,4 7,4'],
  G: ['9,2 7,0 4,0 1,2 0,5 1,8 4,9 7,9 9,7 9,5 5,5'],
  H: ['1,0 1,9 / 8,0 8,9 / 1,4 8,4'],
  I: ['4,0 4,9', '1,0 7,0 / 4,0 4,9 / 1,9 7,9'],
  J: ['8,0 8,6 7,8 5,9 2,9 0,7'],
  K: ['1,0 1,9 / 9,0 1,5 9,9'],
  L: ['1,0 1,9 8,9'],
  M: ['0,9 0,0 5,6 10,0 10,9'],
  N: ['1,9 1,0 9,9 9,0'],
  O: ['5,0 2,1 0,4 1,7 3,9 6,9 9,7 9,3 7,0 5,0'],
  P: ['1,9 1,0 6,0 9,2 8,4 6,5 1,5'],
  Q: ['5,0 2,1 0,4 1,7 3,9 6,9 9,7 9,3 7,0 5,0 / 6,6 10,10'],
  R: ['1,9 1,0 6,0 9,2 8,4 1,5 / 5,5 9,9'],
  S: ['9,1 6,0 3,0 1,2 2,4 7,5 9,7 7,9 3,9 0,8'],
  T: ['0,0 10,0 / 5,0 5,9'],
  U: ['1,0 1,6 2,8 4,9 6,9 8,7 8,0'],
  V: ['0,0 4,9 5,9 9,0'],
  W: ['0,0 3,9 4,9 7,2 10,9 11,9 14,0'],
  X: ['0,0 9,9 / 9,0 0,9'],
  Y: ['0,0 5,5 10,0 / 5,5 5,9'],
  Z: ['0,0 9,0 0,9 9,9'],
};
// Common alternatives for single-storey letters, rounded strokes and crossed letters.
const variants: Record<string, string[]> = {
  a: ['4,4 2,5 1,7 2,9 5,9 8,6 8,4 8,9'],
  b: ['2,0 1,9 2,6 4,4 7,4 9,6 8,8 5,9 1,9'],
  c: ['8,4 5,4 2,5 1,7 2,9 5,9 8,8'],
  e: ['1,7 4,7 8,6 7,4 4,4 2,5 1,7 2,9 5,10 8,8'],
  f: ['5,12 4,9 4,3 5,1 7,0 8,1 / 1,5 8,5'],
  g: ['5,4 2,5 1,7 2,9 5,9 8,6 8,4 8,10 6,13 3,13 1,12'],
  h: ['2,0 1,9 3,6 5,4 7,4 8,6 8,9'],
  j: ['5,4 5,10 4,12 2,13 0,12 / 5,1 5.2,1'],
  k: ['2,0 1,9 / 8,4 2,7 5,7 8,9'],
  l: ['4,0 3,5 3,8 5,9'],
  m: ['1,4 1,9 2,6 4,4 6,4 7,6 7,9 8,6 10,4 12,5 13,9'],
  n: ['1,4 1,9 3,6 5,4 7,4 8,6 8,9'],
  p: ['2,13 1,4 / 1,6 4,4 7,4 9,6 8,8 5,9 2,8'],
  r: ['2,9 1,4 2,7 4,4 7,4 8,5'],
  s: ['8,4 5,4 2,5 1,6 3,7 7,8 7,9 4,10 1,9'],
  t: ['4,1 3,7 4,9 6,9 8,8 / 1,4 7,4'],
  u: ['2,4 1,7 2,9 4,9 7,6 8,4 8,9'],
  v: ['1,4 3,9 5,9 8,4'],
  w: ['1,4 3,9 5,9 7,5 9,9 11,9 13,4'],
  x: ['1,4 4,6 8,9 / 8,4 5,6 1,9'],
  y: ['1,4 3,8 5,9 / 8,4 5,10 2,13'],
  z: ['1,4 8,4 2,9 9,9 / 3,7 7,7'],
};
for (const [char, extra] of Object.entries(variants)) outlines[char].push(...extra);

function parseInk(value: string): Ink {
  return value.split('/').map(part => part.trim().split(/\s+/).map(pair => {
    const [x, y] = pair.split(',').map(Number);
    return { x, y };
  }));
}
const templates: Template[] = Object.entries(outlines).flatMap(([char, variants]) =>
  variants.map(value => ({ char, strokes: parseInk(value) }))
);

function bounds(ink: Ink) {
  const points = ink.flat();
  return {
    left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
    top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)),
  };
}

function sample(points: Point[], count = 24): Point[] {
  if (points.length < 2) return Array.from({ length: count }, () => points[0]);
  const lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const total = lengths[lengths.length - 1];
  let j = 1;
  return Array.from({ length: count }, (_, i) => {
    const d = total * i / (count - 1);
    while (j < lengths.length - 1 && lengths[j] < d) j++;
    const f = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
    return { x: points[j - 1].x + f * (points[j].x - points[j - 1].x),
      y: points[j - 1].y + f * (points[j].y - points[j - 1].y) };
  });
}

function normalize(ink: Ink): Ink {
  const b = bounds(ink);
  const size = Math.max(b.right - b.left, b.bottom - b.top, 0.001);
  return ink.map(s => s.map(p => ({ x: (p.x - (b.left + b.right) / 2) / size,
    y: (p.y - (b.top + b.bottom) / 2) / size })));
}

function dtw(a: Point[], b: Point[]): number {
  let previous = Array(b.length + 1).fill(Infinity) as number[];
  previous[0] = 0;
  for (const p of a) {
    const current = Array(b.length + 1).fill(Infinity) as number[];
    for (let j = 1; j <= b.length; j++) {
      const cost = Math.hypot(p.x - b[j - 1].x, p.y - b[j - 1].y);
      current[j] = cost + Math.min(previous[j], current[j - 1], previous[j - 1]);
    }
    previous = current;
  }
  return previous[b.length] / (a.length + b.length);
}

function shapeDistance(aa: Point[], bb: Point[]): number {
  const directed = (from: Point[], to: Point[]) => {
    let sum = 0;
    for (const p of from) {
      let best = Infinity;
      for (const q of to) {
        const dx = p.x - q.x, dy = p.y - q.y;
        best = Math.min(best, dx * dx + dy * dy);
      }
      sum += Math.sqrt(best);
    }
    return sum / from.length;
  };
  return (directed(aa, bb) + directed(bb, aa)) / 2;
}

function longestStroke(ink: Ink): Point[] {
  const length = (v: Point[]) => v.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - v[i].x, p.y - v[i].y), 0);
  return ink.reduce((best, s) => length(s) > length(best) ? s : best);
}
function describe(ink: Ink) {
  const norm = normalize(ink);
  const points = norm.flatMap(s => sample(s, 10));
  const grid = Array(64).fill(0) as number[];
  for (const p of points) {
    const x = Math.max(0, Math.min(7, Math.floor((p.x + 0.5) * 8)));
    const y = Math.max(0, Math.min(7, Math.floor((p.y + 0.5) * 8)));
    grid[y * 8 + x] += 1 / points.length;
  }
  return { points, grid, ends: norm.map(s => [s[0], s[s.length - 1]]), main: sample(longestStroke(norm), 16) };
}
const prepared = templates.map(t => ({ ...t, descriptor: describe(t.strokes), box: bounds(t.strokes) }));

export type LetterCandidate = { char: string; cost: number };
export type WordCandidate = { text: string; cost: number };
export type RecognitionResult = {
  text: string;
  alternatives: WordCandidate[];
  lines: string[];
  uncertain: boolean;
};

function classify(ink: Ink, rowHeight: number): LetterCandidate[] {
  const descriptor = describe(ink);
  const box = bounds(ink);
  const height = (box.bottom - box.top) / rowHeight;
  const tb = new Map<string, number>();
  // A coarse grid selects prototypes for the more expensive trajectory comparison.
  const shortlist = prepared.map(t => ({
    t, distance: t.descriptor.grid.reduce((n, v, i) => n + Math.abs(v - descriptor.grid[i]), 0),
  })).sort((a, b) => a.distance - b.distance).slice(0, 18);
  for (const { t } of shortlist) {
    const shape = shapeDistance(descriptor.points, t.descriptor.points);
    // Compare the main stroke in both directions. Allow different stroke order with a penalty.
    const a = descriptor.main;
    const b = t.descriptor.main;
    const order = Math.min(dtw(a, b), dtw(a, [...b].reverse()) + 0.035);
    const sourceEnds = descriptor.ends;
    const targetEnds = t.descriptor.ends;
    let sequence = 0;
    for (let i = 0; i < Math.min(sourceEnds.length, targetEnds.length); i++) {
      const [u, v] = sourceEnds[i], [x, y] = targetEnds[i];
      sequence += (Math.hypot(u.x - x.x, u.y - x.y) + Math.hypot(v.x - y.x, v.y - y.y)) / 2;
    }
    sequence /= Math.max(sourceEnds.length, targetEnds.length);
    const targetBox = t.box;
    const expectedHeight = (targetBox.bottom - targetBox.top) * 0.064;
    const sizeCost = Math.min(0.2, Math.abs(height - expectedHeight)) * 0.32;
    const cost = shape * 0.65 + order * 0.25 + sequence * 0.10 +
      Math.min(3, Math.abs(ink.length - t.strokes.length)) * 0.018 + sizeCost;
    tb.set(t.char, Math.min(tb.get(t.char) ?? Infinity, cost));
  }
  return [...tb].map(([char, cost]) => ({ char, cost })).sort((a, b) => a.cost - b.cost).slice(0, 3);
}

// Clip polylines to a vertical interval, preserving pen order and crossing points.
function clip(ink: Ink, left: number, right: number): Ink {
  const out: Ink = [];
  for (const stroke of ink) {
    if (stroke.length === 1) {
      if (stroke[0].x >= left && stroke[0].x < right) out.push(stroke);
      continue;
    }
    let run: Point[] = [];
    const flush = () => { if (run.length) out.push(run); run = []; };
    for (let i = 1; i < stroke.length; i++) {
      const a = stroke[i - 1], b = stroke[i], dx = b.x - a.x;
      let lo = 0, hi = 1;
      if (Math.abs(dx) < 1e-9) {
        if (a.x < left || a.x >= right) { flush(); continue; }
      } else {
        const u = (left - a.x) / dx, v = (right - a.x) / dx;
        lo = Math.max(0, Math.min(u, v)); hi = Math.min(1, Math.max(u, v));
        if (lo > hi) { flush(); continue; }
      }
      const at = (t: number) => ({ x: a.x + t * dx, y: a.y + t * (b.y - a.y) });
      if (lo > 0) flush();
      if (!run.length) run.push(at(lo));
      run.push(at(hi));
      if (hi < 1) flush();
    }
    flush();
  }
  return out;
}

function recognizeLine(ink: Ink, rowHeight: number, dictionary: readonly string[]): WordCandidate[] {
  const b = bounds(ink);
  const width = b.right - b.left;
  if (width < rowHeight * 0.025) return classify(ink, rowHeight).map(c => ({ text: c.char, cost: c.cost }));
  // Candidate boundaries include stroke edges and low-density positions. Uniform samples
  // also allow a connected cursive stroke to be split.
  const step = Math.max(rowHeight * 0.07, width / 55);
  const cuts = [b.left];
  for (let x = b.left + step; x < b.right - step * 0.45; x += step) cuts.push(x);
  cuts.push(b.right + 0.001);
  const beam: WordCandidate[][] = cuts.map(() => []);
  const words = new Set(dictionary.map(w => w.toLowerCase()));
  const prefixes = new Set<string>();
  for (const word of words) for (let i = 1; i <= word.length; i++) prefixes.add(word.slice(0, i));
  beam[0] = [{ text: '', cost: 0 }];
  const maxWidth = rowHeight * 0.9;
  for (let end = 1; end < cuts.length; end++) {
    const options: WordCandidate[] = [];
    for (let start = end - 1; start >= 0; start--) {
      const span = cuts[end] - cuts[start];
      if (span > maxWidth) break;
      if (!beam[start].length || (span < rowHeight * 0.035 && end !== cuts.length - 1)) continue;
      const part = clip(ink, cuts[start], cuts[end]);
      if (!part.length) continue;
      const box = bounds(part);
      if (box.right - box.left < rowHeight * 0.015 && box.bottom - box.top < rowHeight * 0.07) continue;
      const letters = classify(part, rowHeight);
      // Penalize slicing through ink, especially a continuous stroke.
      const crossing = end === cuts.length - 1 ? 0 : ink.reduce((n, s) =>
        n + s.slice(1).filter((p, i) => (s[i].x < cuts[end] && p.x > cuts[end]) ||
          (s[i].x > cuts[end] && p.x < cuts[end])).length, 0);
      const penalty = 0.035 + Math.min(3, crossing) * 0.025;
      for (const prev of beam[start])
        for (const letter of letters)
          options.push({ text: prev.text + letter.char, cost: prev.cost + letter.cost + penalty });
    }
    const rank = (v: WordCandidate) => v.cost - (prefixes.has(v.text.toLowerCase()) ? 0.012 : 0);
    options.sort((a, c) => rank(a) - rank(c));
    const seen = new Set<string>();
    beam[end] = options.filter(o => !seen.has(o.text) && !!seen.add(o.text)).slice(0, 8);
  }
  const candidates = beam[beam.length - 1];
  // Dictionary membership is a small tie-breaker only. Never insert the expected answer.
  return candidates.map(c => ({ ...c, cost: c.cost - (words.has(c.text.toLowerCase()) ? 0.012 : 0) }))
    .sort((a, c) => a.cost - c.cost).slice(0, 5);
}

function splitWords(ink: Ink, height: number): Ink[] {
  // Only split on large empty horizontal gaps. Overlapping dots stay with their letter.
  const spans = ink.map(s => ({ stroke: s, ...bounds([s]) })).sort((a, b) => a.left - b.left);
  const groups: { left: number; right: number }[] = [];
  let right = -Infinity;
  for (const span of spans) {
    if (!groups.length || span.left - right > height * 0.32) groups.push({ left: span.left, right: span.right });
    groups[groups.length - 1].right = Math.max(groups[groups.length - 1].right, span.right);
    right = Math.max(right, span.right);
  }
  return groups.map(g => ink.filter(s => {
    const b = bounds([s]);
    return b.left >= g.left && b.right <= g.right;
  }));
}

export function recognizeHandwriting(
  strokes: HandwritingStroke[], rowHeight = 112, dictionary: readonly string[] = []
): RecognitionResult {
  const height = Number.isFinite(rowHeight) && rowHeight > 16 ? rowHeight : 112;
  const valid = strokes.filter(s => s.tool !== 'marker').map(s =>
    s.points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y)) as HandwritingPoint[]
  ).filter(s => s.length > 0);
  if (!valid.length) return { text: '', alternatives: [], lines: [], uncertain: true };
  const rows = new Map<number, Ink>();
  for (const s of valid) {
    const ys = s.map(p => p.y).sort((a, b) => a - b);
    const row = Math.max(0, Math.floor((ys[Math.floor(ys.length / 2)] - 4) / height));
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row)!.push(s);
  }
  const results = [...rows.entries()].sort((a, b) => a[0] - b[0])
    .map(([, ink]) => {
      const parts = splitWords(ink, height).map(group => recognizeLine(group, height, dictionary));
      if (parts.length === 1) return parts[0];
      let combined: WordCandidate[] = [{ text: '', cost: 0 }];
      for (const part of parts) {
        combined = combined.flatMap(a => part.map(b => ({
          text: a.text ? a.text + ' ' + b.text : b.text, cost: a.cost + b.cost,
        }))).sort((a, b) => a.cost - b.cost).slice(0, 5);
      }
      return combined;
    });
  const lines = results.map(r => r[0]?.text ?? '');
  const alternatives = results.length === 1 ? results[0] :
    [{ text: lines.join('\n'), cost: results.reduce((n, r) => n + (r[0]?.cost ?? 1), 0) }];
  const first = alternatives[0], second = alternatives[1];
  const uncertain = !first || first.cost / Math.max(1, first.text.length) > 0.19 ||
    (!!second && second.cost - first.cost < 0.035);
  return { text: lines.join('\n'), alternatives, lines, uncertain };
}
