import { WordItem } from '../types';
import { BUNDLED_SYNTAX_CSV } from '../data/syntaxCsv';

export const SYNTAX_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQtTuMVPAi4Is5ysLsvhyLtokBTNqNfhVwT5p79hLd8uyUARNjQ6SOpYre0bVkTXdCWlgbBbgA0VwWj/pub?gid=835421996&single=true&output=csv';

const SYNTAX_CACHE_KEY = 'leapest_syntax_sheet_cache_v1';
const SYNTAX_LAST_SYNC_KEY = 'leapest_syntax_sheet_last_sync_v1';
const SYNTAX_RAW_CSV_KEY = 'leapest_syntax_sheet_raw_csv_v1';

let inMemorySyntax: WordItem[] | null = null;
let inMemorySyntaxLastSync: number | null = null;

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

function isSyntaxHeaderRow(cols: string[]): boolean {
  if (cols.length === 0) return false;
  const c0 = (cols[0] || '').toLowerCase().trim();
  const c1 = (cols[1] || '').toLowerCase().trim();
  const c2 = (cols[2] || '').toLowerCase().trim();
  return (
    c0 === 'no' ||
    c0 === 'no.' ||
    c0 === '#' ||
    c0 === 'id' ||
    c1 === '構文' ||
    c1 === '英語構文' ||
    c1 === '英熟語' ||
    c1 === 'syntax' ||
    c1 === 'pattern' ||
    c2 === '構文の意味' ||
    c2 === '英熟語の意味' ||
    c2 === '意味' ||
    c2 === 'meaning'
  );
}

/**
 * Parses Google Sheet "構文" CSV (No., 構文/英熟語, 意味, 例文, 例文の意味)
 * into WordItem[] so syntax constructions share the exact same UI, quiz, timer, exam, and PDF pipelines.
 */
export function parseSyntaxCsv(csvText: string): WordItem[] {
  if (!csvText || !csvText.trim()) return [];
  const rows = parseCsvRows(csvText);
  const items: WordItem[] = [];
  let autoId = 1;

  for (let i = 0; i < rows.length; i++) {
    const cols = rows[i];
    if (cols.length === 0) continue;
    if (items.length === 0 && isSyntaxHeaderRow(cols)) continue;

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

    if (
      !phrase ||
      phrase === '構文' ||
      phrase === '英熟語' ||
      phrase.toLowerCase() === 'syntax'
    ) {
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

export function generateSyntaxCsvString(items: WordItem[]): string {
  const header = 'No.,構文,構文の意味,例文,例文の意味\n';
  const rows = items.map(item => {
    const w = `"${item.word.replace(/"/g, '""')}"`;
    const m = `"${item.meaning.replace(/"/g, '""')}"`;
    const e = `"${(item.example || '').replace(/"/g, '""')}"`;
    const ej = `"${(item.exampleJp || '').replace(/"/g, '""')}"`;
    return `${item.id},${w},${m},${e},${ej}`;
  });
  return header + rows.join('\n');
}

export function getBundledSyntaxItems(): WordItem[] {
  return parseSyntaxCsv(BUNDLED_SYNTAX_CSV);
}

export function getInitialSyntaxItems(): WordItem[] {
  if (inMemorySyntax && inMemorySyntax.length > 0) {
    return inMemorySyntax;
  }

  const bundled = getBundledSyntaxItems();

  try {
    const raw = localStorage.getItem(SYNTAX_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= bundled.length) {
        inMemorySyntax = parsed;
        const lastSyncRaw = localStorage.getItem(SYNTAX_LAST_SYNC_KEY);
        if (lastSyncRaw) inMemorySyntaxLastSync = Number(lastSyncRaw);
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to read cached syntax items from localStorage:', e);
  }

  inMemorySyntax = bundled;
  return bundled;
}

export function getLastSyntaxSyncTimestamp(): number | null {
  if (inMemorySyntaxLastSync) return inMemorySyntaxLastSync;
  try {
    const raw = localStorage.getItem(SYNTAX_LAST_SYNC_KEY);
    if (raw) return Number(raw);
  } catch {}
  return null;
}

export async function fetchRealtimeSyntaxItems(): Promise<{
  items: WordItem[];
  timestamp: number;
}> {
  const cacheBustUrl = `${SYNTAX_SHEET_CSV_URL}&_ts=${Date.now()}`;
  const response = await fetch(cacheBustUrl, {
    method: 'GET',
    cache: 'no-cache',
    headers: {
      Accept: 'text/csv, text/plain, */*',
    },
  });

  if (!response.ok) {
    throw new Error(`構文スプレッドシート取得エラー: HTTP ${response.status}`);
  }

  const csvText = await response.text();
  if (!csvText || csvText.length < 100) {
    throw new Error('取得した構文データが空または無効です。');
  }

  const parsed = parseSyntaxCsv(csvText);
  if (parsed.length < 20) {
    throw new Error(`構文データの解析数が少なすぎます (${parsed.length}件)`);
  }

  const now = Date.now();
  inMemorySyntax = parsed;
  inMemorySyntaxLastSync = now;

  try {
    localStorage.setItem(SYNTAX_CACHE_KEY, JSON.stringify(parsed));
    localStorage.setItem(SYNTAX_LAST_SYNC_KEY, String(now));
    localStorage.setItem(SYNTAX_RAW_CSV_KEY, csvText);
  } catch (e) {
    console.warn('Failed to cache syntax items in localStorage:', e);
  }

  return { items: parsed, timestamp: now };
}
