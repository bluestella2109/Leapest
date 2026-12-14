import { WordItem } from '../types';
import { parseCsv, GOOGLE_SHEET_CSV_URL, setCachedLeapWords, getLeapWords, setLatestRawCsvText } from './csv';

const SHEET_CACHE_KEY = 'vocatimer_google_sheet_words_cache_v3';
const LAST_SYNC_KEY = 'vocatimer_google_sheet_last_sync_v3';
const RAW_CSV_KEY = 'vocatimer_google_sheet_raw_csv_v3';

export interface SheetSyncState {
  isSyncing: boolean;
  lastSyncedAt: number | null;
  error: string | null;
  wordCount: number;
}

let inMemoryWords: WordItem[] | null = null;
let inMemoryLastSync: number | null = null;

/**
 * Returns cached Google Sheet words from memory or localStorage, or falls back to bundled LEAP words
 */
export function getInitialSheetWords(): WordItem[] {
  if (inMemoryWords && inMemoryWords.length > 0) {
    return inMemoryWords;
  }

  try {
    const raw = localStorage.getItem(SHEET_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= 100) {
        inMemoryWords = parsed;
        const lastSyncRaw = localStorage.getItem(LAST_SYNC_KEY);
        if (lastSyncRaw) inMemoryLastSync = Number(lastSyncRaw);
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to read cached Google Sheet words from localStorage:', e);
  }

  // Fallback to bundled words (which were also initialized from Google Sheets)
  const bundled = getLeapWords();
  inMemoryWords = bundled;
  return bundled;
}

export function getLastSyncTimestamp(): number | null {
  if (inMemoryLastSync) return inMemoryLastSync;
  try {
    const raw = localStorage.getItem(LAST_SYNC_KEY);
    if (raw) return Number(raw);
  } catch {}
  return null;
}

/**
 * Real-time fetch from published Google Spreadsheet CSV
 */
export async function fetchRealtimeGoogleSheetWords(): Promise<{
  words: WordItem[];
  timestamp: number;
}> {
  const cacheBustUrl = `${GOOGLE_SHEET_CSV_URL}&_ts=${Date.now()}`;

  const response = await fetch(cacheBustUrl, {
    method: 'GET',
    cache: 'no-cache',
    headers: {
      Accept: 'text/csv, text/plain, */*',
    },
  });

  if (!response.ok) {
    throw new Error(`Google Spreadsheet 取得エラー: HTTP ${response.status} (${response.statusText})`);
  }

  const csvText = await response.text();
  if (!csvText || csvText.length < 100) {
    throw new Error('取得したスプレッドシートデータが空または無効です。');
  }

  const parsed = parseCsv(csvText);
  if (parsed.length < 50) {
    throw new Error(`単語の解析数が少なすぎます (${parsed.length}単語)`);
  }

  const now = Date.now();
  inMemoryWords = parsed;
  inMemoryLastSync = now;
  setCachedLeapWords(parsed);
  setLatestRawCsvText(csvText);

  try {
    localStorage.setItem(SHEET_CACHE_KEY, JSON.stringify(parsed));
    localStorage.setItem(LAST_SYNC_KEY, String(now));
    localStorage.setItem(RAW_CSV_KEY, csvText);
  } catch (e) {
    console.warn('Failed to store Google Sheet words in localStorage:', e);
  }

  return { words: parsed, timestamp: now };
}

export function getStoredRawCsvText(): string {
  try {
    const raw = localStorage.getItem(RAW_CSV_KEY);
    if (raw && raw.length > 500) return raw;
  } catch {}
  return '';
}
