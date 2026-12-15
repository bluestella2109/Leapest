import { WordItem, LearningSessionRecord } from '../types';
import { getUserProfile, saveUserProfile, getTodayKey, formatDateNice, addDailyStudySeconds } from './history';

// SHA-256 hash of admin passphrase so plaintext password is never embedded in UI or source
const ADMIN_PASS_HASH = 'ce3d89a65e6e2fc856714186eae2a3338b09ae025657246c98da616f0f922695';
export const MASTER_WORDS_OVERRIDE_KEY = 'vocatimer_custom_master_words_v1';
export const WORD_OVERRIDES_STORAGE_KEY = 'vocatimer_word_overrides_v2';
const SYSTEM_NOTICE_STORAGE_KEY = 'vocatimer_system_notice_v1';

let adminSessionAuthenticated = false;

export interface WordOverride {
  word?: string;
  meaning?: string;
  example?: string;
  exampleJp?: string;
  updatedAt: number;
}

export type WordOverrideMap = Record<number, WordOverride>;

function sha256Fallback(asciiInput: string): string {
  const bytes = new TextEncoder().encode(asciiInput);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H).map(v => v.toString(16).padStart(8, '0')).join('');
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256Fallback(input);
}

export function isAdminAuthenticated(): boolean {
  return adminSessionAuthenticated;
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const hashed = await sha256Hex(password.trim());
  if (hashed === ADMIN_PASS_HASH) {
    adminSessionAuthenticated = true;
    return true;
  }
  return false;
}

export function logoutAdmin(): void {
  adminSessionAuthenticated = false;
}

/** 1単語ごとの個別オーバーライド（単語・意味・例文の修正）を取得 */
export function getWordOverrides(): WordOverrideMap {
  try {
    const raw = localStorage.getItem(WORD_OVERRIDES_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn('Failed to load word overrides:', e);
  }
  return {};
}

/** 1単語の修正を保存 */
export function saveWordOverride(
  id: number,
  patch: { word?: string; meaning?: string; example?: string; exampleJp?: string }
): WordOverrideMap {
  const current = getWordOverrides();
  const existing = current[id] || { updatedAt: Date.now() };
  const updated: WordOverrideMap = {
    ...current,
    [id]: {
      ...existing,
      ...(patch.word !== undefined ? { word: patch.word.trim() } : {}),
      ...(patch.meaning !== undefined ? { meaning: patch.meaning.trim() } : {}),
      ...(patch.example !== undefined ? { example: patch.example.trim() } : {}),
      ...(patch.exampleJp !== undefined ? { exampleJp: patch.exampleJp.trim() } : {}),
      updatedAt: Date.now(),
    },
  };
  try {
    localStorage.setItem(WORD_OVERRIDES_STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.warn('Failed to save word override:', e);
  }
  return updated;
}

/** 1単語の個別修正を削除（CSVの元データに戻す） */
export function removeWordOverride(id: number): WordOverrideMap {
  const current = getWordOverrides();
  const next = { ...current };
  delete next[id];
  try {
    localStorage.setItem(WORD_OVERRIDES_STORAGE_KEY, JSON.stringify(next));
  } catch (e) {
    console.warn('Failed to delete word override:', e);
  }
  return next;
}

/** すべての個別単語修正をリセット */
export function clearAllWordOverrides(): void {
  try {
    localStorage.removeItem(WORD_OVERRIDES_STORAGE_KEY);
    localStorage.removeItem(MASTER_WORDS_OVERRIDE_KEY);
  } catch (e) {
    console.warn('Failed to clear word overrides:', e);
  }
}

/** ベース単語リストに1単語ずつの修正を適用 */
export function applyWordOverrides(
  baseWords: WordItem[],
  overrides: WordOverrideMap = getWordOverrides()
): WordItem[] {
  if (!overrides || Object.keys(overrides).length === 0) {
    return baseWords;
  }

  return baseWords.map(item => {
    const ov = overrides[item.id];
    if (!ov) return item;

    return {
      ...item,
      word: ov.word !== undefined ? ov.word : item.word,
      meaning: ov.meaning !== undefined ? ov.meaning : item.meaning,
      example: ov.example !== undefined ? ov.example : item.example,
      exampleJp: ov.exampleJp !== undefined ? ov.exampleJp : item.exampleJp,
      isCustomEdited: true,
    };
  });
}

export function purgeLegacyMasterWords(): void {
  try {
    localStorage.removeItem(MASTER_WORDS_OVERRIDE_KEY);
  } catch {}
}

export function getSystemNotice(): string {
  try {
    return localStorage.getItem(SYSTEM_NOTICE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSystemNotice(notice: string): void {
  try {
    localStorage.setItem(SYSTEM_NOTICE_STORAGE_KEY, notice.trim());
  } catch (e) {
    console.warn(e);
  }
}

export function injectSampleLearningData(): void {
  const sessions: LearningSessionRecord[] = [];
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  let totalDuration = 0;
  let todayDuration = 0;
  let totalWords = 0;

  for (let dayOffset = 4; dayOffset >= 0; dayOffset--) {
    const sessionDate = new Date(now - dayOffset * dayMs);
    const year = sessionDate.getFullYear();
    const month = String(sessionDate.getMonth() + 1).padStart(2, '0');
    const day = String(sessionDate.getDate()).padStart(2, '0');
    const dateKey = `${year}-${month}-${day}`;

    const duration1 = 480 + Math.floor(Math.random() * 300);
    const duration2 = 360 + Math.floor(Math.random() * 240);
    const words1 = 50;
    const words2 = 50;

    totalDuration += duration1 + duration2;
    totalWords += words1 + words2;
    if (dayOffset === 0) {
      todayDuration += duration1 + duration2;
    }

    sessions.push({
      id: `sample_${sessionDate.getTime()}_1`,
      timestamp: sessionDate.getTime() - 3600000,
      dateFormatted: formatDateNice(sessionDate.getTime() - 3600000),
      dateKey,
      durationSeconds: duration1,
      wordsCount: words1,
      rangeStart: 1 + (4 - dayOffset) * 100,
      rangeEnd: 50 + (4 - dayOffset) * 100,
      displayMode: 'word_and_timer',
      completed: true,
    });

    sessions.push({
      id: `sample_${sessionDate.getTime()}_2`,
      timestamp: sessionDate.getTime(),
      dateFormatted: formatDateNice(sessionDate.getTime()),
      dateKey,
      durationSeconds: duration2,
      wordsCount: words2,
      rangeStart: 51 + (4 - dayOffset) * 100,
      rangeEnd: 100 + (4 - dayOffset) * 100,
      displayMode: 'timer_only',
      completed: true,
    });
  }

  try {
    localStorage.setItem('vocatimer_sessions_history_v1', JSON.stringify(sessions));
  } catch (e) {
    console.warn(e);
  }

  const profile = getUserProfile();
  const updatedProfile = {
    ...profile,
    totalStudySeconds: profile.totalStudySeconds + totalDuration,
    todayStudySeconds: profile.todayStudySeconds + todayDuration,
    totalWordsLearned: profile.totalWordsLearned + totalWords,
    xp: (profile.xp || 0) + 450,
    streakDays: 5,
    lastActiveTimestamp: now,
    lastStudyDate: getTodayKey(),
  };
  saveUserProfile(updatedProfile);
}

export function addBonusStudyTime(bonusSeconds: number): void {
  const todayKey = getTodayKey();
  const profile = getUserProfile();
  const unifiedToday =
    bonusSeconds > 0
      ? addDailyStudySeconds(todayKey, bonusSeconds)
      : Math.max(0, profile.todayStudySeconds + bonusSeconds);
  const updated = {
    ...profile,
    totalStudySeconds: Math.max(0, profile.totalStudySeconds + bonusSeconds),
    todayStudySeconds: unifiedToday,
    lastStudyDate: todayKey,
  };
  saveUserProfile(updated);
}
