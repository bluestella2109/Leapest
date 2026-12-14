import { WordItem, LearningSessionRecord } from '../types';
import { getUserProfile, saveUserProfile, getTodayKey, formatDateNice } from './history';

// SHA-256 hash of admin passphrase so plaintext password is never embedded in UI
const ADMIN_PASS_HASH = 'a7c666692ea84e733b2d22a92fb967e883cf5ba8887f80758f74f93e697450b6';
const ADMIN_AUTH_STORAGE_KEY = 'vocatimer_admin_auth_v1';
export const MASTER_WORDS_OVERRIDE_KEY = 'vocatimer_custom_master_words_v1';
export const WORD_OVERRIDES_STORAGE_KEY = 'vocatimer_word_overrides_v2';
const SYSTEM_NOTICE_STORAGE_KEY = 'vocatimer_system_notice_v1';

export interface WordOverride {
  word?: string;
  meaning?: string;
  example?: string;
  exampleJp?: string;
  updatedAt: number;
}

export type WordOverrideMap = Record<number, WordOverride>;

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '';
}

export function isAdminAuthenticated(): boolean {
  try {
    return localStorage.getItem(ADMIN_AUTH_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const hashed = await sha256Hex(password);
  if (hashed === ADMIN_PASS_HASH) {
    try {
      localStorage.setItem(ADMIN_AUTH_STORAGE_KEY, 'true');
    } catch {}
    return true;
  }
  return false;
}

export function logoutAdmin(): void {
  try {
    localStorage.removeItem(ADMIN_AUTH_STORAGE_KEY);
  } catch {}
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
    nickname: profile.nickname || 'LEAP特進生',
    totalStudySeconds: profile.totalStudySeconds + totalDuration,
    todayStudySeconds: profile.todayStudySeconds + todayDuration,
    totalWordsLearned: profile.totalWordsLearned + totalWords,
    streakDays: 5,
    lastActiveTimestamp: now,
    lastStudyDate: getTodayKey(),
  };
  saveUserProfile(updatedProfile);
}

export function addBonusStudyTime(bonusSeconds: number): void {
  const profile = getUserProfile();
  const updated = {
    ...profile,
    totalStudySeconds: Math.max(0, profile.totalStudySeconds + bonusSeconds),
    todayStudySeconds: Math.max(0, profile.todayStudySeconds + bonusSeconds),
  };
  saveUserProfile(updated);
}
