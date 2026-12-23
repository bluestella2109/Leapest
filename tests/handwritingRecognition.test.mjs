import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeHandwriting } from '../src/utils/handwritingRecognition.ts';

const stroke = (points, dx = 0, dy = 0, scale = 7) => ({
  id: String(dx), tool: 'ballpoint', colorId: 'black', width: 3,
  points: points.map(([x, y]) => ({ x: (x + dx) * scale, y: (y * scale) + 4 + dy })),
});
const c = [[8,5],[6,4],[3,4],[1,6],[1,8],[3,9],[6,9],[8,8]];
const a = [[8,5],[6,4],[3,4],[1,6],[1,8],[3,9],[5,9],[8,5],[8,9]];
const t = [[4,1],[4,8],[5,9],[7,9],[8,8]];
const cross = [[1,4],[8,4]];
const o = [[5,4],[3,4],[1,6],[1,8],[3,9],[6,9],[8,7],[8,5],[6,4],[5,4]];

test('reads a word from continuous canvas coordinates without character boxes', () => {
  const result = recognizeHandwriting([stroke(c), stroke(a, 10), stroke(t, 20), stroke(cross, 20)], 112, ['cat', 'car']);
  assert.equal(result.text, 'cat');
  assert.ok(result.alternatives.length > 1);
});
test('recognizes a dot and a separate stem', () => {
  assert.equal(recognizeHandwriting([stroke([[3,4],[3,9]]), stroke([[3,1]])], 112).text, 'i');
});
test('dictionary does not replace the written letter with the expected word', () => {
  const result = recognizeHandwriting([stroke(c), stroke(o, 10), stroke(t, 20), stroke(cross, 20)], 112, ['cat']);
  assert.equal(result.text, 'cot');
});
test('separates lines and ignores highlighter strokes', () => {
  const marker = { ...stroke(c), tool: 'marker' };
  const result = recognizeHandwriting([stroke(c), stroke(o, 0, 112), marker], 112);
  assert.deepEqual(result.lines, ['c', 'o']);
});
test('empty input remains uncertain', () => {
  assert.equal(recognizeHandwriting([]).text, '');
  assert.equal(recognizeHandwriting([]).uncertain, true);
});
