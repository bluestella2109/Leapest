export interface LeapestBackupPayload {
  app: 'Leapest';
  version: 1;
  exportedAt: string;
  entries: Record<string, string>;
}

export interface TransferSummary {
  keyCount: number;
  masteredCount: number;
  bookmarkCount: number;
  grammarMasteredCount: number;
  customListCount: number;
  xp: number;
  exportedAt?: string;
}

const EXCLUDED_CACHE_KEYS = new Set([
  'vocatimer_sheet_words_cache_v4',
  'vocatimer_sheet_raw_csv_v4',
  'vocatimer_sheet_last_sync_v4',
  'leapest_cached_rankings_v1',
  'leapest_cached_rankings_v2',
  'leapest_last_auto_sync_time_v1',
  'leapest_grammar_sheet_cache_v1',
  'leapest_grammar_sheet_raw_csv_v1',
  'leapest_grammar_sheet_last_sync_v1',
  'leapest_idiom_sheet_cache_v1',
  'leapest_idiom_sheet_raw_csv_v1',
  'leapest_idiom_sheet_last_sync_v1',
  'leapest_syntax_sheet_cache_v1',
  'leapest_syntax_sheet_raw_csv_v1',
  'leapest_syntax_sheet_last_sync_v1',
  'leapest_timer_resume_v1',
  'leapest_quiz_resume_v1',
  'leapest_last_wrong_words_v1',
  'leapest_last_wrong_grammar_v1',
  'leapest_last_wrong_idioms_v1',
  'leapest_last_wrong_syntax_v1',
  'vocatimer_leap_settings_v3',
]);

const BITSET_ARRAY_KEYS = new Set([
  'vocatimer_word_mastered_v1',
  'vocatimer_word_bookmarks_v1',
  'leapest_word_vague_v1',
  'leapest_grammar_bookmarks_v1',
  'leapest_grammar_mastered_v1',
  'leapest_grammar_vague_v1',
  'leapest_idiom_mastered_v1',
  'leapest_idiom_bookmarks_v1',
  'leapest_idiom_vague_v1',
  'leapest_syntax_mastered_v1',
  'leapest_syntax_bookmarks_v1',
  'leapest_syntax_vague_v1',
]);

const TRANSFER_PREFIX_BASE45_DEFLATE = 'LEAPEST2:';
const TRANSFER_PREFIX_GZIP = 'LEAPEST1Z:';
const TRANSFER_PREFIX_UTF8 = 'LEAPEST1U:';
const BASE45_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

function collectBackupEntries(compact = false): Record<string, string> {
  const entries: Record<string, string> = {};
  if (typeof localStorage !== 'undefined') {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (EXCLUDED_CACHE_KEYS.has(key)) continue;
      if (key.startsWith('vocatimer_') || key.startsWith('leapest_')) {
        const val = localStorage.getItem(key);
        if (val !== null) {
          entries[key] = val;
        }
      }
    }
  }

  if (compact) {
    // Strip overly large custom CSV blobs from timer settings if present so QR stays scannable
    const settingsKey = 'vocatimer_leap_settings_v4';
    if (entries[settingsKey] && entries[settingsKey].length > 2000) {
      try {
        const parsed = JSON.parse(entries[settingsKey]);
        if (parsed && typeof parsed === 'object' && typeof parsed.customCsvText === 'string' && parsed.customCsvText.length > 500) {
          const { customCsvText: _omitted, ...rest } = parsed;
          entries[settingsKey] = JSON.stringify(rest);
        }
      } catch {}
    }

    // Cap session history logs if huge so QR stays fast and scannable
    const histKey = 'vocatimer_sessions_history_v1';
    if (entries[histKey] && entries[histKey].length > 1800) {
      try {
        const sessions = JSON.parse(entries[histKey]);
        if (Array.isArray(sessions) && sessions.length > 20) {
          entries[histKey] = JSON.stringify(sessions.slice(0, 20));
        }
      } catch {}
    }
  }

  return entries;
}

export function summarizeBackupEntries(
  entries: Record<string, string>,
  exportedAt?: string
): TransferSummary {
  const parseLen = (key: string): number => {
    try {
      const raw = entries[key];
      if (!raw) return 0;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  };

  let xp = 0;
  try {
    const rawProf = entries['vocatimer_user_profile_v1'];
    if (rawProf) {
      const parsedProf = JSON.parse(rawProf);
      if (parsedProf && typeof parsedProf.xp === 'number') {
        xp = parsedProf.xp;
      }
    }
  } catch {}

  return {
    keyCount: Object.keys(entries).length,
    masteredCount: parseLen('vocatimer_word_mastered_v1'),
    bookmarkCount: parseLen('vocatimer_word_bookmarks_v1'),
    grammarMasteredCount: parseLen('leapest_grammar_mastered_v1'),
    customListCount: parseLen('leapest_custom_word_lists_v1'),
    xp,
    exportedAt,
  };
}

export function getCurrentTransferSummary(): TransferSummary {
  return summarizeBackupEntries(collectBackupEntries(false));
}

export function createBackupPayload(compact = false): LeapestBackupPayload {
  return {
    app: 'Leapest',
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: collectBackupEntries(compact),
  };
}

export function createBackupJson(): string {
  return JSON.stringify(createBackupPayload(false), null, 2);
}

export function downloadBackupFile(): void {
  const json = createBackupJson();
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `leapest-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function uint8ToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUint8(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ToBase45(bytes: Uint8Array): string {
  const out: string[] = [];
  for (let i = 0; i < bytes.length; i += 2) {
    if (i + 1 < bytes.length) {
      const x = (bytes[i] << 8) + bytes[i + 1];
      const e = Math.floor(x / 2025);
      const rem = x % 2025;
      const d = Math.floor(rem / 45);
      const c = rem % 45;
      out.push(BASE45_ALPHABET[c], BASE45_ALPHABET[d], BASE45_ALPHABET[e]);
    } else {
      const x = bytes[i];
      const d = Math.floor(x / 45);
      const c = x % 45;
      out.push(BASE45_ALPHABET[c], BASE45_ALPHABET[d]);
    }
  }
  return out.join('');
}

function base45ToUint8(str: string): Uint8Array {
  const clean = str.toUpperCase();
  const out: number[] = [];
  for (let i = 0; i < clean.length; ) {
    if (i + 2 < clean.length) {
      const c = BASE45_ALPHABET.indexOf(clean[i]);
      const d = BASE45_ALPHABET.indexOf(clean[i + 1]);
      const e = BASE45_ALPHABET.indexOf(clean[i + 2]);
      if (c < 0 || d < 0 || e < 0) throw new Error('Invalid Base45 char');
      const x = c + d * 45 + e * 2025;
      if (x > 0xffff) throw new Error('Base45 overflow');
      out.push((x >> 8) & 0xff, x & 0xff);
      i += 3;
    } else if (i + 1 < clean.length) {
      const c = BASE45_ALPHABET.indexOf(clean[i]);
      const d = BASE45_ALPHABET.indexOf(clean[i + 1]);
      if (c < 0 || d < 0) throw new Error('Invalid Base45 char');
      const x = c + d * 45;
      if (x > 0xff) throw new Error('Base45 byte overflow');
      out.push(x & 0xff);
      i += 2;
    } else {
      throw new Error('Invalid Base45 length');
    }
  }
  return new Uint8Array(out);
}

function encodeBitsetIds(ids: number[]): string | null {
  if (ids.length < 16) return null;
  let maxId = 0;
  for (const n of ids) {
    if (!Number.isInteger(n) || n < 0 || n > 4096) return null;
    if (n > maxId) maxId = n;
  }
  const bytes = new Uint8Array(Math.floor(maxId / 8) + 1);
  for (const n of ids) {
    bytes[n >> 3] |= 1 << (n & 7);
  }
  return `@B:${uint8ToBase64Url(bytes)}`;
}

function decodeBitsetIds(encoded: string): number[] | null {
  if (!encoded.startsWith('@B:')) return null;
  try {
    const bytes = base64UrlToUint8(encoded.slice(3));
    const ids: number[] = [];
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b === 0) continue;
      for (let bit = 0; bit < 8; bit++) {
        if ((b & (1 << bit)) !== 0) {
          ids.push((i << 3) + bit);
        }
      }
    }
    return ids;
  } catch {
    return null;
  }
}

function packCompactEntries(entries: Record<string, string>): Record<string, unknown> {
  const packed: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(entries)) {
    try {
      const parsed = JSON.parse(val);
      if (BITSET_ARRAY_KEYS.has(key) && Array.isArray(parsed)) {
        const bitset = encodeBitsetIds(parsed);
        if (bitset) {
          packed[key] = bitset;
          continue;
        }
      }
      packed[key] = parsed;
    } catch {
      packed[key] = val;
    }
  }
  return packed;
}

function unpackCompactEntries(rawEntries: Record<string, unknown>): Record<string, string> {
  const restored: Record<string, string> = {};
  for (const [key, val] of Object.entries(rawEntries)) {
    if (typeof val === 'string') {
      if (val.startsWith('@B:')) {
        const ids = decodeBitsetIds(val);
        if (ids) {
          restored[key] = JSON.stringify(ids);
          continue;
        }
      }
      restored[key] = val;
    } else if (val !== undefined) {
      restored[key] = JSON.stringify(val);
    }
  }
  return restored;
}

async function compressWithFormat(bytes: Uint8Array, format: 'deflate-raw' | 'gzip'): Promise<Uint8Array> {
  const cs = new CompressionStream(format);
  const writer = cs.writable.getWriter();
  const chunk = new Uint8Array(bytes.byteLength);
  chunk.set(bytes);
  await writer.write(chunk);
  await writer.close();
  const out = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(out);
}

async function decompressWithFormat(bytes: Uint8Array, format: 'deflate-raw' | 'gzip'): Promise<Uint8Array> {
  const ds = new DecompressionStream(format);
  const writer = ds.writable.getWriter();
  const chunk = new Uint8Array(bytes.byteLength);
  chunk.set(bytes);
  await writer.write(chunk);
  await writer.close();
  const out = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(out);
}

export async function createCompactTransferCode(): Promise<{
  code: string;
  summary: TransferSummary;
  compressed: boolean;
}> {
  const payload = createBackupPayload(true);
  const summary = summarizeBackupEntries(payload.entries, payload.exportedAt);
  const compactObj = {
    a: 'L',
    v: 2,
    t: payload.exportedAt,
    e: packCompactEntries(payload.entries),
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(compactObj));

  if (typeof CompressionStream !== 'undefined') {
    try {
      const deflated = await compressWithFormat(jsonBytes, 'deflate-raw');
      return {
        code: TRANSFER_PREFIX_BASE45_DEFLATE + uint8ToBase45(deflated),
        summary,
        compressed: true,
      };
    } catch {
      try {
        const zipped = await compressWithFormat(jsonBytes, 'gzip');
        return {
          code: TRANSFER_PREFIX_GZIP + uint8ToBase64Url(zipped),
          summary,
          compressed: true,
        };
      } catch (e) {
        console.warn('transfer compression failed, falling back to utf8:', e);
      }
    }
  }

  return {
    code: TRANSFER_PREFIX_UTF8 + uint8ToBase64Url(jsonBytes),
    summary,
    compressed: false,
  };
}

function normalizeParsedPayload(rawObj: unknown): LeapestBackupPayload | null {
  if (!rawObj || typeof rawObj !== 'object') return null;
  const obj = rawObj as Record<string, unknown>;

  if (obj.app === 'Leapest' && obj.entries && typeof obj.entries === 'object') {
    return {
      app: 'Leapest',
      version: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      entries: obj.entries as Record<string, string>,
    };
  }

  if (obj.a === 'L' && obj.e && typeof obj.e === 'object') {
    const entries =
      obj.v === 2
        ? unpackCompactEntries(obj.e as Record<string, unknown>)
        : (obj.e as Record<string, string>);
    return {
      app: 'Leapest',
      version: 1,
      exportedAt: typeof obj.t === 'string' ? obj.t : new Date().toISOString(),
      entries,
    };
  }

  return null;
}

export async function inspectTransferInput(rawInput: string): Promise<{
  ok: boolean;
  payload?: LeapestBackupPayload;
  summary?: TransferSummary;
  error?: string;
}> {
  let text = rawInput.trim();
  if (!text) {
    return { ok: false, error: '引き継ぎコードまたはJSONが空です。' };
  }

  // If scanned text is a URL with ?transfer=...
  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const param = url.searchParams.get('transfer');
      if (param) {
        text = param.trim();
      }
    } catch {}
  }

  try {
    let jsonText = '';
    if (text.startsWith(TRANSFER_PREFIX_BASE45_DEFLATE)) {
      if (typeof DecompressionStream === 'undefined') {
        return {
          ok: false,
          error: 'このブラウザは圧縮コードの展開に対応していません。JSONファイルでの復元をご利用ください。',
        };
      }
      const b45 = text.slice(TRANSFER_PREFIX_BASE45_DEFLATE.length).replace(/[\r\n\t]+/g, '');
      const unzipped = await decompressWithFormat(base45ToUint8(b45), 'deflate-raw');
      jsonText = new TextDecoder().decode(unzipped);
    } else if (text.startsWith(TRANSFER_PREFIX_GZIP)) {
      if (typeof DecompressionStream === 'undefined') {
        return {
          ok: false,
          error: 'このブラウザは圧縮コードの展開に対応していません。JSONファイルでの復元をご利用ください。',
        };
      }
      const b64 = text.slice(TRANSFER_PREFIX_GZIP.length).replace(/\s+/g, '');
      const unzipped = await decompressWithFormat(base64UrlToUint8(b64), 'gzip');
      jsonText = new TextDecoder().decode(unzipped);
    } else if (text.startsWith(TRANSFER_PREFIX_UTF8)) {
      const b64 = text.slice(TRANSFER_PREFIX_UTF8.length).replace(/\s+/g, '');
      jsonText = new TextDecoder().decode(base64UrlToUint8(b64));
    } else {
      jsonText = text;
    }

    const parsed = JSON.parse(jsonText);
    const payload = normalizeParsedPayload(parsed);
    if (!payload) {
      return { ok: false, error: 'Leapestの引き継ぎデータ形式ではありません。' };
    }

    return {
      ok: true,
      payload,
      summary: summarizeBackupEntries(payload.entries, payload.exportedAt),
    };
  } catch (e) {
    console.warn('inspectTransferInput error:', e);
    return {
      ok: false,
      error: '引き継ぎコードまたはデータの読み取りに失敗しました。文字欠けがないか確認してください。',
    };
  }
}

const ARRAY_UNION_KEYS = new Set([
  'vocatimer_word_mastered_v1',
  'vocatimer_word_bookmarks_v1',
  'leapest_word_vague_v1',
  'leapest_idiom_mastered_v1',
  'leapest_idiom_bookmarks_v1',
  'leapest_idiom_vague_v1',
  'leapest_syntax_mastered_v1',
  'leapest_syntax_bookmarks_v1',
  'leapest_syntax_vague_v1',
  'leapest_grammar_bookmarks_v1',
  'leapest_grammar_mastered_v1',
  'leapest_grammar_vague_v1',
]);

const COUNT_SUM_MAX_KEYS = new Set([
  'leapest_word_miss_counts_v1',
  'leapest_word_correct_counts_v1',
  'leapest_idiom_miss_counts_v1',
  'leapest_idiom_correct_counts_v1',
  'leapest_syntax_miss_counts_v1',
  'leapest_syntax_correct_counts_v1',
  'leapest_grammar_miss_counts_v1',
  'leapest_grammar_correct_counts_v1',
]);

export function applyBackupPayload(
  payload: LeapestBackupPayload,
  mode: 'replace' | 'merge' = 'replace'
): { ok: boolean; count: number } {
  let count = 0;

  for (const [key, val] of Object.entries(payload.entries)) {
    if (!(key.startsWith('vocatimer_') || key.startsWith('leapest_')) || typeof val !== 'string') {
      continue;
    }

    if (mode === 'merge') {
      const existing = localStorage.getItem(key);
      if (existing) {
        if (ARRAY_UNION_KEYS.has(key)) {
          try {
            const curArr = JSON.parse(existing);
            const incArr = JSON.parse(val);
            if (Array.isArray(curArr) && Array.isArray(incArr)) {
              const merged = Array.from(new Set([...curArr, ...incArr]));
              localStorage.setItem(key, JSON.stringify(merged));
              count++;
              continue;
            }
          } catch {}
        }

        if (COUNT_SUM_MAX_KEYS.has(key)) {
          try {
            const curMap = JSON.parse(existing) as Record<string, number>;
            const incMap = JSON.parse(val) as Record<string, number>;
            if (curMap && incMap && typeof curMap === 'object' && typeof incMap === 'object') {
              const merged: Record<string, number> = { ...curMap };
              for (const [k, v] of Object.entries(incMap)) {
                merged[k] = Math.max(Number(merged[k] || 0), Number(v || 0));
              }
              localStorage.setItem(key, JSON.stringify(merged));
              count++;
              continue;
            }
          } catch {}
        }

        if (key === 'vocatimer_user_profile_v1') {
          try {
            const curProf = JSON.parse(existing);
            const incProf = JSON.parse(val);
            if (curProf && incProf) {
              const merged = {
                ...curProf,
                ...incProf,
                xp: Math.max(Number(curProf.xp || 0), Number(incProf.xp || 0)),
                totalStudySeconds: Math.max(
                  Number(curProf.totalStudySeconds || 0),
                  Number(incProf.totalStudySeconds || 0)
                ),
                streakDays: Math.max(Number(curProf.streakDays || 0), Number(incProf.streakDays || 0)),
                quizBestScore: Math.max(
                  Number(curProf.quizBestScore || 0),
                  Number(incProf.quizBestScore || 0)
                ),
              };
              localStorage.setItem(key, JSON.stringify(merged));
              count++;
              continue;
            }
          } catch {}
        }
      }
    }

    localStorage.setItem(key, val);
    count++;
  }

  return { ok: true, count };
}

export function restoreBackupFromJson(rawJson: string): { ok: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(rawJson);
    const payload = normalizeParsedPayload(parsed);
    if (!payload) {
      return { ok: false, count: 0, error: 'Leapestのバックアップファイル形式ではありません。' };
    }
    const res = applyBackupPayload(payload, 'replace');
    return { ok: true, count: res.count };
  } catch {
    return { ok: false, count: 0, error: 'JSONファイルの読み込みに失敗しました。' };
  }
}
