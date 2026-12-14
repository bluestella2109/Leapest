import { WordItem } from '../types';
import { LEAP_CSV } from '../data/leapCsv';
import { getWordPhonetic } from './phonetics';

export const GOOGLE_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQtTuMVPAi4Is5ysLsvhyLtokBTNqNfhVwT5p79hLd8uyUARNjQ6SOpYre0bVkTXdCWlgbBbgA0VwWj/pub?output=csv';

/**
 * Robust CSV parser that handles quotes, commas, tabs, Google Sheets 5-column format
 * (No., word, meaning, example, example_jp), and fallback 2/3/4-column formats.
 */
export function parseCsv(csvText: string): WordItem[] {
  if (!csvText || !csvText.trim()) return [];

  const lines = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const items: WordItem[] = [];
  let idCounter = 1;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine) continue;

    const row = parseCsvLine(rawLine);
    if (row.length === 0) continue;

    // Check if this looks like a header line on the first row
    if (items.length === 0 && isHeaderRow(row)) {
      continue;
    }

    // Skip footer / sheet-title lines like ["単語帳", "", ""]
    if (row[0] === '単語帳' && (!row[1] || !row[2])) {
      continue;
    }

    let id = idCounter;
    let word = '';
    let meaning = '';
    let example: string | undefined;
    let exampleJp: string | undefined;

    const col0IsNumberOrEmpty = !row[0] || (!isNaN(Number(row[0])) && Number.isFinite(Number(row[0])));

    if (row.length >= 5 && col0IsNumberOrEmpty && row[1]) {
      // 5-column Google Sheet format: [No., word, meaning, example, example_jp]
      const parsedId = Number(row[0]);
      id = (!isNaN(parsedId) && parsedId > 0) ? parsedId : idCounter;
      word = row[1]?.trim() || '';
      meaning = row[2]?.trim() || '（意味なし）';
      example = row[3]?.trim() || undefined;
      exampleJp = row.slice(4).join(',').trim() || undefined;
    } else if (row.length === 4 && col0IsNumberOrEmpty && row[1]) {
      // 4-column format: [No., word, meaning, example]
      const parsedId = Number(row[0]);
      id = (!isNaN(parsedId) && parsedId > 0) ? parsedId : idCounter;
      word = row[1]?.trim() || '';
      meaning = row[2]?.trim() || '（意味なし）';
      example = row[3]?.trim() || undefined;
    } else if (row.length >= 3 && col0IsNumberOrEmpty && row[1]) {
      // 3-column format: [No., word, meaning]
      const parsedId = Number(row[0]);
      id = (!isNaN(parsedId) && parsedId > 0) ? parsedId : idCounter;
      word = row[1]?.trim() || '';
      meaning = row.slice(2).join(',').trim() || '（意味なし）';
    } else {
      // Standard 2-column [word, meaning]
      word = row[0]?.trim() || '';
      meaning = row.slice(1).join(',').trim() || '（意味なし）';
    }

    if (word && word !== 'word' && word !== '英単語' && word !== '単語') {
      const phonetic = getWordPhonetic(word);
      items.push({
        id,
        word,
        meaning: meaning || '（意味なし）',
        ...(phonetic ? { phonetic } : {}),
        ...(example ? { example } : {}),
        ...(exampleJp ? { exampleJp } : {}),
        rawCsvLine: rawLine,
      });
      idCounter = id + 1;
    }
  }

  return items;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  const delimiter = line.includes('\t') && !line.includes(',') ? '\t' : ',';

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++; // skip escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);

  return result.map(col => col.trim().replace(/^"|"$/g, ''));
}

function isHeaderRow(cols: string[]): boolean {
  if (cols.length === 0) return false;
  const col0 = cols[0].toLowerCase().trim();
  const col1 = (cols[1] || '').toLowerCase().trim();
  const col2 = (cols[2] || '').toLowerCase().trim();
  return (
    col0 === 'word' ||
    col0 === 'english' ||
    col0 === '単語' ||
    col0 === '英単語' ||
    col0 === 'term' ||
    col0 === 'no' ||
    col0 === 'no.' ||
    col0 === '#' ||
    col0 === 'id' ||
    col1 === 'word' ||
    col1 === 'english' ||
    col1 === '単語' ||
    col1 === '英単語' ||
    col1 === 'meaning' ||
    col1 === '意味' ||
    col1 === 'japanese' ||
    col1 === '和訳' ||
    col2 === 'meaning' ||
    col2 === '意味' ||
    col2 === 'japanese' ||
    col2 === '和訳'
  );
}

export function generateCsvString(items: WordItem[]): string {
  const header = 'No.,word,meaning,example,example_jp\n';
  const rows = items.map(item => {
    const w = `"${item.word.replace(/"/g, '""')}"`;
    const m = `"${item.meaning.replace(/"/g, '""')}"`;
    const e = `"${(item.example || '').replace(/"/g, '""')}"`;
    const ej = `"${(item.exampleJp || '').replace(/"/g, '""')}"`;
    return `${item.id},${w},${m},${e},${ej}`;
  });
  return header + rows.join('\n');
}

let cachedLeapWords: WordItem[] | null = null;
let latestRawCsvText: string = LEAP_CSV;

export function getLatestRawCsvText(): string {
  return latestRawCsvText;
}

export function setLatestRawCsvText(text: string): void {
  latestRawCsvText = text;
}

/**
 * Returns all words of LEAP parsed and indexed
 */
export function getLeapWords(): WordItem[] {
  if (!cachedLeapWords) {
    cachedLeapWords = parseCsv(latestRawCsvText);
  }
  return cachedLeapWords;
}

export function setCachedLeapWords(words: WordItem[]): void {
  cachedLeapWords = words;
}
