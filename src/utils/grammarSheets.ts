import { GrammarSentenceItem, GrammarStatus } from '../types';
import { RONHYO_GRAMMAR_CSV } from '../data/grammarCsv';

export const RONHYO_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQtTuMVPAi4Is5ysLsvhyLtokBTNqNfhVwT5p79hLd8uyUARNjQ6SOpYre0bVkTXdCWlgbBbgA0VwWj/pub?gid=717206639&single=true&output=csv';

const GRAMMAR_CACHE_KEY = 'leapest_grammar_sheet_cache_v1';
const GRAMMAR_LAST_SYNC_KEY = 'leapest_grammar_sheet_last_sync_v1';
const GRAMMAR_RAW_CSV_KEY = 'leapest_grammar_sheet_raw_csv_v1';

const GRAMMAR_BOOKMARKS_KEY = 'leapest_grammar_bookmarks_v1';
const GRAMMAR_MASTERED_KEY = 'leapest_grammar_mastered_v1';
const GRAMMAR_VAGUE_KEY = 'leapest_grammar_vague_v1';
const GRAMMAR_MISS_COUNTS_KEY = 'leapest_grammar_miss_counts_v1';
const GRAMMAR_CORRECT_COUNTS_KEY = 'leapest_grammar_correct_counts_v1';

let inMemoryGrammarItems: GrammarSentenceItem[] | null = null;
let inMemoryGrammarLastSync: number | null = null;

/**
 * Full multi-line RFC 4180 CSV parser handling quotes, escaped quotes (""), and embedded newlines.
 */
function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\n') {
        row.push(field.trim());
        if (row.some(cell => cell !== '')) {
          rows.push(row);
        }
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some(cell => cell !== '')) {
      rows.push(row);
    }
  }

  return rows;
}

function isGrammarHeaderRow(cols: string[]): boolean {
  if (cols.length === 0) return false;
  const c0 = (cols[0] || '').toLowerCase().trim();
  const c1 = (cols[1] || '').toLowerCase().trim();
  const c2 = (cols[2] || '').toLowerCase().trim();
  return (
    c0 === 'no' ||
    c0 === 'no.' ||
    c0 === '#' ||
    c0 === 'id' ||
    c1 === '例文' ||
    c1 === 'example' ||
    c2 === '意味' ||
    c2 === 'meaning'
  );
}

/**
 * Parses "論表例文データ" CSV (No., 例文, 意味, 構文, 備考・補足) into typed items.
 */
export function parseGrammarCsv(csvText: string): GrammarSentenceItem[] {
  if (!csvText || !csvText.trim()) return [];
  const rows = parseCsvRows(csvText);
  const items: GrammarSentenceItem[] = [];
  let autoId = 1;

  for (let i = 0; i < rows.length; i++) {
    const cols = rows[i];
    if (cols.length === 0) continue;
    if (items.length === 0 && isGrammarHeaderRow(cols)) continue;

    // Supports either [No., 例文, 意味, 構文, 備考・補足] or 2+ col fallback [例文, 意味]
    const col0Num = Number(cols[0]);
    const hasNumericCol0 = cols[0] !== '' && Number.isFinite(col0Num) && col0Num > 0;

    let id = autoId;
    let exampleEn = '';
    let meaningJp = '';
    let syntax: string | undefined;
    let note: string | undefined;

    if (hasNumericCol0 && cols.length >= 3) {
      id = Math.round(col0Num);
      exampleEn = (cols[1] || '').trim();
      meaningJp = (cols[2] || '').trim();
      syntax = (cols[3] || '').trim() || undefined;
      note = (cols[4] || '').trim() || undefined;
    } else if (!cols[0] && cols.length >= 3) {
      exampleEn = (cols[1] || '').trim();
      meaningJp = (cols[2] || '').trim();
      syntax = (cols[3] || '').trim() || undefined;
      note = (cols[4] || '').trim() || undefined;
    } else if (cols.length >= 2) {
      exampleEn = (cols[0] || '').trim();
      meaningJp = (cols[1] || '').trim();
      syntax = (cols[2] || '').trim() || undefined;
      note = (cols[3] || '').trim() || undefined;
    }

    if (!exampleEn || !meaningJp) continue;

    items.push({
      id,
      exampleEn,
      meaningJp,
      ...(syntax ? { syntax } : {}),
      ...(note ? { note } : {}),
    });
    autoId = id + 1;
  }

  return items;
}

export function getInitialGrammarSentences(): GrammarSentenceItem[] {
  if (inMemoryGrammarItems && inMemoryGrammarItems.length > 0) {
    return inMemoryGrammarItems;
  }

  try {
    const raw = localStorage.getItem(GRAMMAR_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= 20) {
        inMemoryGrammarItems = parsed;
        const lastSyncRaw = localStorage.getItem(GRAMMAR_LAST_SYNC_KEY);
        if (lastSyncRaw) inMemoryGrammarLastSync = Number(lastSyncRaw);
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to read cached grammar sentences:', e);
  }

  const bundled = parseGrammarCsv(RONHYO_GRAMMAR_CSV);
  inMemoryGrammarItems = bundled;
  return bundled;
}

export function getLastGrammarSyncTimestamp(): number | null {
  if (inMemoryGrammarLastSync) return inMemoryGrammarLastSync;
  try {
    const raw = localStorage.getItem(GRAMMAR_LAST_SYNC_KEY);
    if (raw) return Number(raw);
  } catch {}
  return null;
}

export function getStoredGrammarRawCsvText(): string {
  try {
    const raw = localStorage.getItem(GRAMMAR_RAW_CSV_KEY);
    if (raw && raw.length > 100) return raw;
  } catch {}
  return RONHYO_GRAMMAR_CSV;
}

export async function fetchRealtimeGrammarSentences(): Promise<{
  items: GrammarSentenceItem[];
  timestamp: number;
}> {
  const cacheBustUrl = `${RONHYO_SHEET_CSV_URL}&_ts=${Date.now()}`;

  const response = await fetch(cacheBustUrl, {
    method: 'GET',
    cache: 'no-cache',
    headers: {
      Accept: 'text/csv, text/plain, */*',
    },
  });

  if (!response.ok) {
    throw new Error(`論表例文データ取得エラー: HTTP ${response.status} (${response.statusText})`);
  }

  const csvText = await response.text();
  if (!csvText || csvText.length < 100) {
    throw new Error('論表例文データのスプレッドシート内容が空または無効です。');
  }

  const parsed = parseGrammarCsv(csvText);
  if (parsed.length < 20) {
    throw new Error(`論表例文の解析数が少なすぎます (${parsed.length}文)`);
  }

  const now = Date.now();
  inMemoryGrammarItems = parsed;
  inMemoryGrammarLastSync = now;

  try {
    localStorage.setItem(GRAMMAR_CACHE_KEY, JSON.stringify(parsed));
    localStorage.setItem(GRAMMAR_LAST_SYNC_KEY, String(now));
    localStorage.setItem(GRAMMAR_RAW_CSV_KEY, csvText);
  } catch (e) {
    console.warn('Failed to store grammar sentences in localStorage:', e);
  }

  return { items: parsed, timestamp: now };
}

// ---------- Persistence: Bookmarks / Mastery Status / Practice Stats ----------

function readNumSet(key: string): Set<number> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return new Set(JSON.parse(raw));
  } catch {}
  return new Set();
}

function writeNumSet(key: string, set: Set<number>): void {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {}
}

function readNumMap(key: string): Record<number, number> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

function writeNumMap(key: string, map: Record<number, number>): void {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {}
}

export function getGrammarBookmarks(): Set<number> {
  return readNumSet(GRAMMAR_BOOKMARKS_KEY);
}

export function toggleGrammarBookmark(id: number): boolean {
  const set = getGrammarBookmarks();
  let added = false;
  if (set.has(id)) {
    set.delete(id);
  } else {
    set.add(id);
    added = true;
  }
  writeNumSet(GRAMMAR_BOOKMARKS_KEY, set);
  return added;
}

export function getGrammarMastered(): Set<number> {
  return readNumSet(GRAMMAR_MASTERED_KEY);
}

export function getGrammarVague(): Set<number> {
  return readNumSet(GRAMMAR_VAGUE_KEY);
}

export function getGrammarMissCounts(): Record<number, number> {
  return readNumMap(GRAMMAR_MISS_COUNTS_KEY);
}

export function getGrammarCorrectCounts(): Record<number, number> {
  return readNumMap(GRAMMAR_CORRECT_COUNTS_KEY);
}

export function setGrammarStatus(
  id: number,
  status: GrammarStatus,
  options?: { incrementMissIfUnmemorized?: boolean }
): void {
  const mastered = getGrammarMastered();
  const vague = getGrammarVague();

  if (status === 'mastered') {
    mastered.add(id);
    vague.delete(id);
  } else if (status === 'vague') {
    mastered.delete(id);
    vague.add(id);
  } else {
    mastered.delete(id);
    vague.delete(id);
    if (options?.incrementMissIfUnmemorized) {
      const misses = getGrammarMissCounts();
      misses[id] = (misses[id] || 0) + 1;
      writeNumMap(GRAMMAR_MISS_COUNTS_KEY, misses);
    }
  }

  writeNumSet(GRAMMAR_MASTERED_KEY, mastered);
  writeNumSet(GRAMMAR_VAGUE_KEY, vague);
}

export function bulkSetGrammarStatus(ids: number[], status: GrammarStatus): void {
  const mastered = getGrammarMastered();
  const vague = getGrammarVague();

  for (const id of ids) {
    if (status === 'mastered') {
      mastered.add(id);
      vague.delete(id);
    } else if (status === 'vague') {
      mastered.delete(id);
      vague.add(id);
    } else {
      mastered.delete(id);
      vague.delete(id);
    }
  }

  writeNumSet(GRAMMAR_MASTERED_KEY, mastered);
  writeNumSet(GRAMMAR_VAGUE_KEY, vague);
}

/** Reset a single grammar sentence's unmemorized/miss count and status without incrementing misses. */
export function resetGrammarUnmemorized(
  id: number,
  opts?: { keepMastered?: boolean }
): void {
  const misses = getGrammarMissCounts();
  if (id in misses) {
    delete misses[id];
    writeNumMap(GRAMMAR_MISS_COUNTS_KEY, misses);
  }
  const vague = getGrammarVague();
  if (vague.has(id)) {
    vague.delete(id);
    writeNumSet(GRAMMAR_VAGUE_KEY, vague);
  }
  if (!opts?.keepMastered) {
    const mastered = getGrammarMastered();
    if (mastered.has(id)) {
      mastered.delete(id);
      writeNumSet(GRAMMAR_MASTERED_KEY, mastered);
    }
  }
}

/** Reset unmemorized/miss counts (and optionally vague/mastered status) for all grammar sentences. */
export function resetAllGrammarUnmemorized(opts?: {
  resetMastered?: boolean;
  scopeIds?: number[];
}): number {
  const scopeSet = opts?.scopeIds ? new Set(opts.scopeIds) : null;
  const misses = getGrammarMissCounts();
  const vague = getGrammarVague();
  const mastered = getGrammarMastered();
  let resetCount = 0;

  if (scopeSet) {
    let missChanged = false;
    let vagueChanged = false;
    let masteredChanged = false;
    for (const id of scopeSet) {
      let touched = false;
      if (id in misses) {
        delete misses[id];
        missChanged = true;
        touched = true;
      }
      if (vague.has(id)) {
        vague.delete(id);
        vagueChanged = true;
        touched = true;
      }
      if (opts?.resetMastered && mastered.has(id)) {
        mastered.delete(id);
        masteredChanged = true;
        touched = true;
      }
      if (touched) resetCount++;
    }
    if (missChanged) writeNumMap(GRAMMAR_MISS_COUNTS_KEY, misses);
    if (vagueChanged) writeNumSet(GRAMMAR_VAGUE_KEY, vague);
    if (masteredChanged) writeNumSet(GRAMMAR_MASTERED_KEY, mastered);
    return resetCount;
  }

  const touchedIds = new Set<number>();
  for (const key of Object.keys(misses)) {
    const id = Number(key);
    if (Number(misses[id]) > 0) touchedIds.add(id);
  }
  for (const id of vague) touchedIds.add(id);
  if (opts?.resetMastered) {
    for (const id of mastered) touchedIds.add(id);
  }

  writeNumMap(GRAMMAR_MISS_COUNTS_KEY, {});
  writeNumSet(GRAMMAR_VAGUE_KEY, new Set());
  if (opts?.resetMastered && mastered.size > 0) {
    writeNumSet(GRAMMAR_MASTERED_KEY, new Set());
  }
  return touchedIds.size;
}

export const GRAMMAR_AUTO_MASTER_THRESHOLD = 3;

export function recordGrammarPracticeResult(
  id: number,
  isCorrect: boolean
): { correctCount: number; autoMastered: boolean } {
  if (isCorrect) {
    const map = getGrammarCorrectCounts();
    const next = (Number(map[id]) || 0) + 1;
    map[id] = next;
    writeNumMap(GRAMMAR_CORRECT_COUNTS_KEY, map);

    let autoMastered = false;
    if (next >= GRAMMAR_AUTO_MASTER_THRESHOLD && !getGrammarMastered().has(id)) {
      setGrammarStatus(id, 'mastered');
      autoMastered = true;
    }

    return { correctCount: next, autoMastered };
  } else {
    const map = getGrammarMissCounts();
    map[id] = (map[id] || 0) + 1;
    writeNumMap(GRAMMAR_MISS_COUNTS_KEY, map);
    return {
      correctCount: Number(getGrammarCorrectCounts()[id] || 0),
      autoMastered: false,
    };
  }
}

export function exportGrammarCsvString(items: GrammarSentenceItem[]): string {
  const header = 'No.,例文,意味,構文,備考・補足\n';
  const rows = items.map(item => {
    const en = `"${item.exampleEn.replace(/"/g, '""')}"`;
    const jp = `"${item.meaningJp.replace(/"/g, '""')}"`;
    const syn = `"${(item.syntax || '').replace(/"/g, '""')}"`;
    const note = `"${(item.note || '').replace(/"/g, '""')}"`;
    return `${item.id},${en},${jp},${syn},${note}`;
  });
  return header + rows.join('\n');
}
