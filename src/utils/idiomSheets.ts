import { WordItem } from '../types';
import { IDIOMS_CSV } from '../data/idiomsCsv';

export const IDIOM_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQtTuMVPAi4Is5ysLsvhyLtokBTNqNfhVwT5p79hLd8uyUARNjQ6SOpYre0bVkTXdCWlgbBbgA0VwWj/pub?gid=1442041260&single=true&output=csv';

const IDIOM_CACHE_KEY = 'leapest_idiom_sheet_cache_v1';
const IDIOM_LAST_SYNC_KEY = 'leapest_idiom_sheet_last_sync_v1';
const IDIOM_RAW_CSV_KEY = 'leapest_idiom_sheet_raw_csv_v1';

let inMemoryIdioms: WordItem[] | null = null;
let inMemoryIdiomLastSync: number | null = null;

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

function isIdiomHeaderRow(cols: string[]): boolean {
  if (cols.length === 0) return false;
  const c0 = (cols[0] || '').toLowerCase().trim();
  const c1 = (cols[1] || '').toLowerCase().trim();
  const c2 = (cols[2] || '').toLowerCase().trim();
  return (
    c0 === 'no' ||
    c0 === 'no.' ||
    c0 === '#' ||
    c0 === 'id' ||
    c1 === '英熟語' ||
    c1 === '熟語' ||
    c1 === 'idiom' ||
    c1 === 'phrase' ||
    c2 === '英熟語の意味' ||
    c2 === '意味' ||
    c2 === 'meaning'
  );
}

/**
 * Parses Google Sheet "英熟語" CSV (No., 英熟語, 英熟語の意味, 例文, 例文の意味)
 * into WordItem[] so idioms reuse the exact same UI, quiz, timer, exam, and PDF pipelines.
 */
export function parseIdiomCsv(csvText: string): WordItem[] {
  if (!csvText || !csvText.trim()) return [];
  const rows = parseCsvRows(csvText);
  const items: WordItem[] = [];
  let autoId = 1;

  for (let i = 0; i < rows.length; i++) {
    const cols = rows[i];
    if (cols.length === 0) continue;
    if (items.length === 0 && isIdiomHeaderRow(cols)) continue;

    const col0Num = Number(cols[0]);
    const hasNumericCol0 = cols[0] !== '' && Number.isFinite(col0Num) && col0Num > 0;

    let id = autoId;
    let phrase = '';
    let meaning = '';
    let example: string | undefined;
    let exampleJp: string | undefined;

    if (hasNumericCol0 && cols.length >= 3) {
      id = Math.round(col0Num);
      phrase = (cols[1] || '').trim();
      meaning = (cols[2] || '').trim();
      example = (cols[3] || '').trim() || undefined;
      exampleJp = cols.slice(4).join(',').trim() || undefined;
    } else if (!cols[0] && cols.length >= 3) {
      phrase = (cols[1] || '').trim();
      meaning = (cols[2] || '').trim();
      example = (cols[3] || '').trim() || undefined;
      exampleJp = cols.slice(4).join(',').trim() || undefined;
    } else if (cols.length >= 2) {
      phrase = (cols[0] || '').trim();
      meaning = (cols[1] || '').trim();
      example = (cols[2] || '').trim() || undefined;
      exampleJp = (cols[3] || '').trim() || undefined;
    }

    // Skip empty placeholder rows (e.g. "405,,,,") or repeated headers
    if (!phrase || phrase === '英熟語' || phrase === '熟語' || phrase.toLowerCase() === 'idiom') {
      continue;
    }

    items.push({
      id,
      word: phrase,
      meaning: meaning || '（意味なし）',
      ...(example ? { example } : {}),
      ...(exampleJp ? { exampleJp } : {}),
      rawCsvLine: cols.join(','),
    });
    autoId = id + 1;
  }

  return items;
}

export function generateIdiomCsvString(items: WordItem[]): string {
  const header = 'No.,英熟語,英熟語の意味,例文,例文の意味\n';
  const rows = items.map(item => {
    const w = `"${item.word.replace(/"/g, '""')}"`;
    const m = `"${item.meaning.replace(/"/g, '""')}"`;
    const e = `"${(item.example || '').replace(/"/g, '""')}"`;
    const ej = `"${(item.exampleJp || '').replace(/"/g, '""')}"`;
    return `${item.id},${w},${m},${e},${ej}`;
  });
  return header + rows.join('\n');
}

export function getBundledIdioms(): WordItem[] {
  return parseIdiomCsv(IDIOMS_CSV);
}

export function getInitialIdioms(): WordItem[] {
  if (inMemoryIdioms && inMemoryIdioms.length > 0) {
    return inMemoryIdioms;
  }

  const bundled = getBundledIdioms();

  try {
    const raw = localStorage.getItem(IDIOM_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= bundled.length) {
        inMemoryIdioms = parsed;
        const lastSyncRaw = localStorage.getItem(IDIOM_LAST_SYNC_KEY);
        if (lastSyncRaw) inMemoryIdiomLastSync = Number(lastSyncRaw);
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to read cached idioms from localStorage:', e);
  }

  inMemoryIdioms = bundled;
  return bundled;
}

export function getLastIdiomSyncTimestamp(): number | null {
  if (inMemoryIdiomLastSync) return inMemoryIdiomLastSync;
  try {
    const raw = localStorage.getItem(IDIOM_LAST_SYNC_KEY);
    if (raw) return Number(raw);
  } catch {}
  return null;
}

export async function fetchRealtimeIdioms(): Promise<{
  items: WordItem[];
  timestamp: number;
}> {
  const cacheBustUrl = `${IDIOM_SHEET_CSV_URL}&_ts=${Date.now()}`;
  const response = await fetch(cacheBustUrl, {
    method: 'GET',
    cache: 'no-cache',
    headers: {
      Accept: 'text/csv, text/plain, */*',
    },
  });

  if (!response.ok) {
    throw new Error(`英熟語スプレッドシート取得エラー: HTTP ${response.status}`);
  }

  const csvText = await response.text();
  if (!csvText || csvText.length < 100) {
    throw new Error('取得した英熟語データが空または無効です。');
  }

  const parsed = parseIdiomCsv(csvText);
  if (parsed.length < 20) {
    throw new Error(`英熟語の解析数が少なすぎます (${parsed.length}件)`);
  }

  const now = Date.now();
  inMemoryIdioms = parsed;
  inMemoryIdiomLastSync = now;

  try {
    localStorage.setItem(IDIOM_CACHE_KEY, JSON.stringify(parsed));
    localStorage.setItem(IDIOM_LAST_SYNC_KEY, String(now));
    localStorage.setItem(IDIOM_RAW_CSV_KEY, csvText);
  } catch (e) {
    console.warn('Failed to cache idioms in localStorage:', e);
  }

  return { items: parsed, timestamp: now };
}
