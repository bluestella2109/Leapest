import {
  getUserProfile,
  getLearnerRankInfo,
  getCurrentWeekStudySeconds,
  getTodayStudySeconds,
  getOrCreatePersistentDeviceId,
  getLiveStreakInfo,
} from './history';
import { getMasteredWords } from './wordbook';

export const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycby48Gk21LvkX3tpgBzU5OZXwDHFsFGl_kl4G2mGnZddrUEuT2VffKSEQFVLH6JBsunDlg/exec';

export const DEFAULT_SHEET_PUB_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRe1P2PW7RcxLQtXWV6P0xwbZM9wtoOie9aofIUTCcxQPwZExCWhGzEoKkndUtfvVlveSU6B1bKRfdS/pubhtml';

export const USERNAME_STORAGE_KEY = 'leapest_ranking_username_v1';
export const USERNAME_LOCK_STORAGE_KEY = 'leapest_ranking_username_locked_v1';
const USERNAME_COOKIE_NAME = 'leapest_ranking_username';
export const GAS_URL_STORAGE_KEY = 'leapest_gas_webapp_url_v1';
export const CACHED_RANKINGS_STORAGE_KEY = 'leapest_cached_rankings_v1';
export const LAST_AUTO_SYNC_TIME_KEY = 'leapest_last_auto_sync_time_v1';
const CLEANED_ADVENTURERS_SESSION_KEY = 'leapest_cleaned_adventurers_v1';

export interface LeaderboardEntry {
  username: string;
  weeklyStudySeconds: number;
  masteredCount: number;
  streakDays?: number;
  todayStudySeconds?: number;
  quizBestScore?: number;
  level?: number;
  rankTitle?: string;
  xp?: number;
  updatedAt: string;
  deviceId?: string;
}

/** 「冒険者」「冒険者_123」「冒険者〇〇」などの仮名・旧自動IDを判定 */
export function isAdventurerPlaceholderName(name: string): boolean {
  const trimmed = String(name || '').trim();
  if (!trimmed) return true;
  return /^冒険者([_\-\s]*\d*|[_\-\s]*[○〇]+)?$/i.test(trimmed);
}

function readUsernameCookie(): string {
  try {
    if (typeof document === 'undefined') return '';
    const prefix = `${USERNAME_COOKIE_NAME}=`;
    for (const part of document.cookie.split(';')) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length)).trim();
      }
    }
  } catch {}
  return '';
}

function writeUsernameCookie(name: string): void {
  try {
    if (typeof document === 'undefined') return;
    if (!name) {
      document.cookie = `${USERNAME_COOKIE_NAME}=; max-age=0; path=/; SameSite=Lax`;
    } else {
      document.cookie = `${USERNAME_COOKIE_NAME}=${encodeURIComponent(name)}; max-age=${60 * 60 * 24 * 365 * 2}; path=/; SameSite=Lax`;
    }
  } catch {}
}

export function getStoredGasUrl(): string {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(GAS_URL_STORAGE_KEY)) {
      localStorage.removeItem(GAS_URL_STORAGE_KEY);
    }
  } catch {}
  return DEFAULT_GAS_URL;
}

export function setStoredGasUrl(_url: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(GAS_URL_STORAGE_KEY);
    }
  } catch {}
}

/** ローカル・Cookie双方から登録済みユーザー名を取得（冒険者〇〇等の仮名は自動破棄＆シートから削除予約） */
export function getStoredUsername(): string {
  let lsName = '';
  try {
    lsName = (localStorage.getItem(USERNAME_STORAGE_KEY) || '').trim();
  } catch {}

  const cookieName = readUsernameCookie();

  // 旧「冒険者_XXX」がローカルやCookieに残っていた場合は破棄し、スプレッドシート側からも削除する
  if (lsName && isAdventurerPlaceholderName(lsName)) {
    const legacy = lsName;
    try {
      localStorage.removeItem(USERNAME_STORAGE_KEY);
      localStorage.removeItem(USERNAME_LOCK_STORAGE_KEY);
    } catch {}
    scheduleBackgroundAdventurerDelete([legacy]);
    lsName = '';
  }
  if (cookieName && isAdventurerPlaceholderName(cookieName)) {
    writeUsernameCookie('');
    scheduleBackgroundAdventurerDelete([cookieName]);
  }

  const resolved = lsName || (!isAdventurerPlaceholderName(cookieName) ? cookieName : '');
  if (resolved) {
    //片方のみ残っていた場合に同期しておく
    try {
      if (!lsName) localStorage.setItem(USERNAME_STORAGE_KEY, resolved);
      localStorage.setItem(USERNAME_LOCK_STORAGE_KEY, '1');
    } catch {}
    if (!cookieName) writeUsernameCookie(resolved);
    return resolved;
  }

  return '';
}

export function hasRegisteredUsername(): boolean {
  return Boolean(getStoredUsername());
}

/** 同一ブラウザ・同一端末での複数ID乱立を防ぐため、1度登録されたらロック済みとみなす */
export function isUsernameLocked(): boolean {
  return Boolean(getStoredUsername());
}

export function setStoredUsername(name: string): void {
  const clean = name.trim();
  if (!clean || isAdventurerPlaceholderName(clean)) return;
  try {
    localStorage.setItem(USERNAME_STORAGE_KEY, clean);
    localStorage.setItem(USERNAME_LOCK_STORAGE_KEY, '1');
  } catch {}
  writeUsernameCookie(clean);
}

export function getCachedRankings(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(CACHED_RANKINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (r: Partial<LeaderboardEntry>) => r && r.username && !isAdventurerPlaceholderName(r.username)
        );
      }
    }
  } catch {}
  return [];
}

export function setCachedRankings(list: LeaderboardEntry[]): void {
  try {
    const cleaned = list.filter(r => r.username && !isAdventurerPlaceholderName(r.username));
    localStorage.setItem(CACHED_RANKINGS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {}
}

export function getLastAutoSyncTime(): number | null {
  try {
    const val = localStorage.getItem(LAST_AUTO_SYNC_TIME_KEY);
    return val ? Number(val) : null;
  } catch {
    return null;
  }
}

export function setLastAutoSyncTime(timestamp: number): void {
  try {
    localStorage.setItem(LAST_AUTO_SYNC_TIME_KEY, String(timestamp));
  } catch {}
}

/** 現在の週の月曜0:00〜日曜23:59:59の範囲を取得 */
export function getCurrentWeekRange() {
  const now = new Date();
  const day = now.getDay(); // 0(日) - 6(土)
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  mon.setHours(0, 0, 0, 0);

  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  sun.setHours(23, 59, 59, 999);

  const fmt = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
  return {
    start: mon.getTime(),
    end: sun.getTime(),
    label: `${fmt(mon)}(月) 〜 ${fmt(sun)}(日)`,
  };
}

/** 自身の学習総合スタッツ（合計学習時間秒数・習得語数・連続学習日数・称号など）を算出 */
export function calculateMyWeeklyStats(totalMasterWords = 2300) {
  const todaySec = getTodayStudySeconds();
  const profile = getUserProfile();
  const totalSec = Math.max(
    profile.totalStudySeconds || 0,
    getCurrentWeekStudySeconds(),
    todaySec
  );

  const masteredSet = getMasteredWords();
  const masteredCount = Math.min(totalMasterWords, masteredSet.size);

  const rankInfo = getLearnerRankInfo(profile.xp || 0);
  const streakInfo = getLiveStreakInfo();

  return {
    weeklyStudySeconds: totalSec,
    masteredCount,
    streakDays: Math.max(streakInfo.currentStreak, 0),
    todayStudySeconds: todaySec,
    quizBestScore: profile.quizBestScore || 0,
    level: rankInfo.level,
    rankTitle: rankInfo.title,
    xp: profile.xp || 0,
    deviceId: profile.userId || getOrCreatePersistentDeviceId(),
  };
}

function parseLevelFromRankTitle(rankTitle?: string, explicitLevel?: number): number {
  if (explicitLevel && explicitLevel > 0) return explicitLevel;
  if (rankTitle) {
    const match = rankTitle.match(/Lv\.?\s*(\d+)/i);
    if (match) return Number(match[1]) || 1;
  }
  return 1;
}

function normalizeLeaderboardEntry(raw: Partial<LeaderboardEntry>): LeaderboardEntry {
  const level = parseLevelFromRankTitle(raw.rankTitle, raw.level);
  const todayStudySeconds = Math.max(0, Math.round(Number(raw.todayStudySeconds) || 0));
  const weeklyStudySeconds = Math.max(todayStudySeconds, Math.round(Number(raw.weeklyStudySeconds) || 0));
  return {
    username: String(raw.username || '').trim(),
    rankTitle: raw.rankTitle ? String(raw.rankTitle) : `Lv.${level}`,
    level,
    weeklyStudySeconds,
    masteredCount: Number(raw.masteredCount) || 0,
    todayStudySeconds,
    quizBestScore: Number(raw.quizBestScore) || 0,
    xp: Number(raw.xp) || 0,
    streakDays: Math.max(0, Math.round(Number(raw.streakDays) || 0)),
    updatedAt: String(raw.updatedAt || ''),
    deviceId: raw.deviceId ? String(raw.deviceId).trim() : undefined,
  };
}

function deduplicateLeaderboardEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  const byName = new Map<string, LeaderboardEntry>();
  for (const entry of entries) {
    const key = entry.username.trim();
    if (!key || isAdventurerPlaceholderName(key)) continue;
    const prev = byName.get(key);
    if (!prev) {
      byName.set(key, entry);
      continue;
    }
    const prevScore = prev.weeklyStudySeconds * 2 + prev.masteredCount * 10 + (prev.xp || 0);
    const curScore = entry.weeklyStudySeconds * 2 + entry.masteredCount * 10 + (entry.xp || 0);
    if (curScore >= prevScore) {
      byName.set(key, entry);
    }
  }
  return Array.from(byName.values());
}

/** シート上に残っている旧「冒険者○○」エントリをセッション内1回だけバックグラウンド削除する */
function scheduleBackgroundAdventurerDelete(names: string[]): void {
  if (typeof window === 'undefined' || names.length === 0) return;
  const targets = Array.from(new Set(names.map(n => n.trim()).filter(isAdventurerPlaceholderName))).filter(Boolean);
  if (targets.length === 0) return;

  let alreadyCleaned = new Set<string>();
  try {
    const raw = sessionStorage.getItem(CLEANED_ADVENTURERS_SESSION_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) alreadyCleaned = new Set(arr.map(String));
    }
  } catch {}

  const pending = targets.filter(t => !alreadyCleaned.has(t));
  if (pending.length === 0) return;

  pending.forEach(t => alreadyCleaned.add(t));
  try {
    sessionStorage.setItem(CLEANED_ADVENTURERS_SESSION_KEY, JSON.stringify(Array.from(alreadyCleaned)));
  } catch {}

  void (async () => {
    for (const name of pending.slice(0, 15)) {
      try {
        await deleteLeaderboardUser(name);
      } catch {}
    }
  })();
}

/** GASまたはキャッシュからランキング一覧を取得（冒険者○○は常に除外・自動削除） */
export async function fetchLeaderboardData(targetGasUrl?: string): Promise<LeaderboardEntry[]> {
  const url = targetGasUrl || getStoredGasUrl();
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    let rawList: LeaderboardEntry[] = [];
    if (Array.isArray(data)) {
      rawList = data.map(normalizeLeaderboardEntry).filter(r => r.username);
    } else if (data && Array.isArray(data.rankings)) {
      rawList = data.rankings.map(normalizeLeaderboardEntry).filter(r => r.username);
    }

    const legacyAdventurers = rawList
      .filter(r => isAdventurerPlaceholderName(r.username))
      .map(r => r.username);
    if (legacyAdventurers.length > 0) {
      scheduleBackgroundAdventurerDelete(legacyAdventurers);
    }

    const cleanList = deduplicateLeaderboardEntries(rawList);
    setCachedRankings(cleanList);
    return cleanList;
  } catch (err) {
    console.warn('GAS fetch failed:', err);
  }

  const cached = getCachedRankings();
  if (cached.length > 0) {
    return deduplicateLeaderboardEntries(cached.map(normalizeLeaderboardEntry));
  }

  const currentUsername = getStoredUsername();
  if (currentUsername) {
    const my = calculateMyWeeklyStats();
    return [
      {
        username: currentUsername,
        weeklyStudySeconds: my.weeklyStudySeconds,
        masteredCount: my.masteredCount,
        streakDays: my.streakDays,
        todayStudySeconds: my.todayStudySeconds,
        quizBestScore: my.quizBestScore,
        level: my.level,
        rankTitle: `Lv.${my.level} ${my.rankTitle}`,
        xp: my.xp,
        updatedAt: new Date().toLocaleString('ja-JP'),
        deviceId: my.deviceId,
      },
    ];
  }

  return [];
}

/** 自身のスコアをGASスプレッドシートへ送信（8カラム A〜H + deviceId 付記） */
export async function postMyLeaderboardScore(
  username: string,
  statsOrWeeklySec:
    | number
    | {
        weeklyStudySeconds: number;
        masteredCount: number;
        streakDays?: number;
        todayStudySeconds?: number;
        quizBestScore?: number;
        level?: number;
        rankTitle?: string;
        xp?: number;
        previousUsername?: string;
        deviceId?: string;
      },
  legacyMasteredCount?: number,
  _targetGasUrl?: string
): Promise<void> {
  const cleanName = username.trim();
  const url = DEFAULT_GAS_URL;
  if (!url || !cleanName || isAdventurerPlaceholderName(cleanName)) return;

  const deviceId = getOrCreatePersistentDeviceId();
  const nowStr = new Date().toLocaleString('ja-JP');
  let payload: Record<string, unknown>;

  if (typeof statsOrWeeklySec === 'object') {
    const lvl = statsOrWeeklySec.level ?? 1;
    const rawTitle = statsOrWeeklySec.rankTitle ?? '見習い単語士';
    const combinedTitle = rawTitle.startsWith('Lv.') ? rawTitle : `Lv.${lvl} ${rawTitle}`;
    payload = {
      username: cleanName,
      previousUsername: statsOrWeeklySec.previousUsername || undefined,
      deviceId: statsOrWeeklySec.deviceId || deviceId,
      rankTitle: combinedTitle,
      level: lvl,
      weeklyStudySeconds: statsOrWeeklySec.weeklyStudySeconds,
      masteredCount: statsOrWeeklySec.masteredCount,
      todayStudySeconds: statsOrWeeklySec.todayStudySeconds ?? 0,
      quizBestScore: statsOrWeeklySec.quizBestScore ?? 0,
      xp: statsOrWeeklySec.xp ?? 0,
      streakDays: Math.max(0, Math.round(statsOrWeeklySec.streakDays ?? 0)),
      updatedAt: nowStr,
    };
  } else {
    const myStats = calculateMyWeeklyStats();
    const combinedTitle = `Lv.${myStats.level} ${myStats.rankTitle}`;
    payload = {
      username: cleanName,
      deviceId,
      rankTitle: combinedTitle,
      level: myStats.level,
      weeklyStudySeconds: statsOrWeeklySec,
      masteredCount: legacyMasteredCount ?? myStats.masteredCount,
      todayStudySeconds: myStats.todayStudySeconds,
      quizBestScore: myStats.quizBestScore,
      xp: myStats.xp,
      streakDays: myStats.streakDays,
      updatedAt: nowStr,
    };
  }

  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });

  setLastAutoSyncTime(Date.now());
}

/**
 * 学習完了時や暗記変更時にリアルタイムでスプレッドシートへ自動同期する（デバウンス付）
 * ※ ユーザー名未登録時や仮名の場合は絶対に自動登録・送信しない
 */
let autoSyncDebounceTimer: number | null = null;

export function autoSyncLeaderboardToSheet(customName?: string): void {
  if (typeof window === 'undefined') return;

  if (autoSyncDebounceTimer !== null) {
    window.clearTimeout(autoSyncDebounceTimer);
  }

  autoSyncDebounceTimer = window.setTimeout(async () => {
    try {
      const username = (customName || getStoredUsername()).trim();
      if (!username || isAdventurerPlaceholderName(username)) {
        return;
      }

      const stats = calculateMyWeeklyStats();
      await postMyLeaderboardScore(username, stats);

      const cached = getCachedRankings();
      const idx = cached.findIndex(c => c.username.trim() === username.trim());
      const myEntry: LeaderboardEntry = {
        username,
        weeklyStudySeconds: stats.weeklyStudySeconds,
        masteredCount: stats.masteredCount,
        streakDays: stats.streakDays,
        todayStudySeconds: stats.todayStudySeconds,
        quizBestScore: stats.quizBestScore,
        level: stats.level,
        rankTitle: `Lv.${stats.level} ${stats.rankTitle}`,
        xp: stats.xp,
        updatedAt: new Date().toLocaleString('ja-JP'),
        deviceId: stats.deviceId,
      };

      if (idx >= 0) {
        cached[idx] = myEntry;
      } else {
        cached.unshift(myEntry);
      }
      setCachedRankings(cached);
    } catch (err) {
      console.warn('Auto-sync to Google Sheets failed:', err);
    }
  }, 800);
}

/**
 * ユーザー名を初回登録して同一端末・ブラウザにロック固定し、スプレッドシートへ同期する
 */
export async function registerLockedUsername(newUsername: string): Promise<LeaderboardEntry> {
  const cleanNew = newUsername.trim();
  if (!cleanNew || isAdventurerPlaceholderName(cleanNew)) {
    throw new Error('有効なユーザー名を入力してください（「冒険者」などの仮名は使用できません）。');
  }

  if (typeof window !== 'undefined' && autoSyncDebounceTimer !== null) {
    window.clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = null;
  }

  const prevStored = getStoredUsername();
  if (prevStored && prevStored !== cleanNew) {
    // すでにこの端末にロックされた名前がある場合は既存名を維持（重複登録防止）
    throw new Error(`この端末ではすでに「${prevStored}」として登録されています。`);
  }

  setStoredUsername(cleanNew);

  const stats = calculateMyWeeklyStats();
  await postMyLeaderboardScore(cleanNew, stats);

  const myEntry: LeaderboardEntry = {
    username: cleanNew,
    weeklyStudySeconds: stats.weeklyStudySeconds,
    masteredCount: stats.masteredCount,
    streakDays: stats.streakDays,
    todayStudySeconds: stats.todayStudySeconds,
    quizBestScore: stats.quizBestScore,
    level: stats.level,
    rankTitle: `Lv.${stats.level} ${stats.rankTitle}`,
    xp: stats.xp,
    updatedAt: new Date().toLocaleString('ja-JP'),
    deviceId: stats.deviceId,
  };

  const cached = getCachedRankings().filter(c => c.username.trim() !== cleanNew);
  cached.unshift(myEntry);
  setCachedRankings(cached);

  return myEntry;
}

/**
 * 既存呼び出し互換用（端末ロック済みで同名なら同期のみ、未登録なら登録）
 */
export async function renameAndSyncLeaderboardUser(
  oldUsername: string,
  newUsername: string
): Promise<LeaderboardEntry> {
  const cleanNew = newUsername.trim();
  const cleanOld = oldUsername.trim();

  if (!cleanNew || isAdventurerPlaceholderName(cleanNew)) {
    throw new Error('「冒険者」などの仮名は登録できません。');
  }

  if (typeof window !== 'undefined' && autoSyncDebounceTimer !== null) {
    window.clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = null;
  }

  const currentLocked = getStoredUsername();
  if (currentLocked && currentLocked !== cleanNew) {
    throw new Error(`同一端末からの重複登録を防ぐため、登録済みのユーザー名「${currentLocked}」から別IDへの変更はできません。`);
  }

  setStoredUsername(cleanNew);

  if (cleanOld && isAdventurerPlaceholderName(cleanOld)) {
    try {
      await deleteLeaderboardUser(cleanOld);
    } catch {}
  }

  const stats = calculateMyWeeklyStats();
  await postMyLeaderboardScore(cleanNew, stats);

  const myEntry: LeaderboardEntry = {
    username: cleanNew,
    weeklyStudySeconds: stats.weeklyStudySeconds,
    masteredCount: stats.masteredCount,
    streakDays: stats.streakDays,
    todayStudySeconds: stats.todayStudySeconds,
    quizBestScore: stats.quizBestScore,
    level: stats.level,
    rankTitle: `Lv.${stats.level} ${stats.rankTitle}`,
    xp: stats.xp,
    updatedAt: new Date().toLocaleString('ja-JP'),
    deviceId: stats.deviceId,
  };

  const cached = getCachedRankings().filter(
    c => c.username.trim() !== cleanNew && (!cleanOld || c.username.trim() !== cleanOld)
  );
  cached.unshift(myEntry);
  setCachedRankings(cached);

  return myEntry;
}

/** 管理者: 特定ユーザーのランキング記録を削除 */
export async function deleteLeaderboardUser(
  username: string,
  targetGasUrl?: string
): Promise<void> {
  const url = targetGasUrl || getStoredGasUrl();
  if (!url || !username) return;

  const payload = {
    action: 'delete',
    username,
  };

  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });

  const cached = getCachedRankings();
  const next = cached.filter(c => c.username.trim() !== username.trim());
  setCachedRankings(next);
}

/** 管理者: 「冒険者○○」などの仮名レコードを一括削除 */
export async function purgeAdventurerEntries(targetGasUrl?: string): Promise<number> {
  const url = targetGasUrl || getStoredGasUrl();
  if (!url) return 0;

  let removedCount = 0;
  try {
    const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      const rawArr: Partial<LeaderboardEntry>[] = Array.isArray(data)
        ? data
        : data && Array.isArray(data.rankings)
        ? data.rankings
        : [];
      const targets = Array.from(
        new Set(
          rawArr
            .map(r => String(r.username || '').trim())
            .filter(name => name && isAdventurerPlaceholderName(name))
        )
      );
      for (const name of targets) {
        await deleteLeaderboardUser(name, url);
        removedCount++;
      }
    }
  } catch {}

  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'purge_adventurers' }),
    });
  } catch {}

  return removedCount;
}

/** 管理者: ランキング全データを一括リセット */
export async function resetAllLeaderboardData(targetGasUrl?: string): Promise<void> {
  const url = targetGasUrl || getStoredGasUrl();
  if (!url) return;

  const payload = {
    action: 'reset_all',
  };

  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });

  setCachedRankings([]);
}

/** スプレッドシート用 Google Apps Script (GAS) の完全なソースコード（A〜J 端末重複・仮名排除・連続学習日数対応版） */
export function getGasScriptTemplate(): string {
  return `// === Leapest 学習ランキング用 Google Apps Script (GAS 重複登録＆仮名自動排除・連続学習日数対応版) ===
// 列構成: A:ユーザー名 | B:レベル・称号 | C:合計学習秒数 | D:習得語数 | E:（予備・旧本日学習秒数） | F:クエスト最高点 | G:累計XP | H:更新日時 | I:端末ID | J:連続学習日数

var HEADERS = [
  "ユーザー名",
  "レベル・称号",
  "合計学習秒数",
  "習得語数",
  "予備",
  "クエスト最高点",
  "累計XP",
  "更新日時",
  "端末ID",
  "連続学習日数"
];

function isPlaceholderName(name) {
  var s = String(name || "").trim();
  if (!s) return true;
  return /^冒険者([_\\-\\s]*\\d*|[○〇]+)?$/i.test(s);
}

function doGet(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var rows = sheet.getDataRange().getValues();
  var rankings = [];

  if (rows.length <= 1) {
    return ContentService.createTextOutput(JSON.stringify(rankings))
      .setMimeType(ContentService.MimeType.JSON);
  }

  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var uname = String(r[0] || "").trim();
    if (uname !== "" && !isPlaceholderName(uname)) {
      rankings.push({
        username: uname,
        rankTitle: String(r[1] || ""),
        weeklyStudySeconds: Number(r[2]) || 0,
        masteredCount: Number(r[3]) || 0,
        todayStudySeconds: Number(r[4]) || 0,
        quizBestScore: Number(r[5]) || 0,
        xp: Number(r[6]) || 0,
        updatedAt: String(r[7] || ""),
        deviceId: String(r[8] || ""),
        streakDays: Number(r[9]) || 0
      });
    }
  }

  rankings.sort(function(a, b) {
    if (b.weeklyStudySeconds !== a.weeklyStudySeconds) {
      return b.weeklyStudySeconds - a.weeklyStudySeconds;
    }
    return b.masteredCount - a.masteredCount;
  });

  return ContentService.createTextOutput(JSON.stringify(rankings))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
    } else {
      sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    }

    var data = JSON.parse(e.postData.contents);

    if (data.action === "delete") {
      var rows = sheet.getDataRange().getValues();
      for (var i = rows.length - 1; i >= 1; i--) {
        if (String(rows[i][0]).trim() === String(data.username).trim()) {
          sheet.deleteRow(i + 1);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ status: "deleted", username: data.username }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "purge_adventurers") {
      var pRows = sheet.getDataRange().getValues();
      for (var j = pRows.length - 1; j >= 1; j--) {
        if (isPlaceholderName(pRows[j][0])) {
          sheet.deleteRow(j + 1);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ status: "purged" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "reset_all") {
      sheet.clearContents();
      sheet.appendRow(HEADERS);
      return ContentService.createTextOutput(JSON.stringify({ status: "reset_all" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var username = String(data.username || "").trim();
    if (!username || isPlaceholderName(username)) {
      return ContentService.createTextOutput(JSON.stringify({ error: "valid username is required" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var deviceId = String(data.deviceId || "").trim();
    var rankTitle = String(data.rankTitle || (data.level ? ("Lv." + data.level) : "Lv.1 見習い単語士"));
    var weeklySec = Number(data.weeklyStudySeconds) || 0;
    var mastered = Number(data.masteredCount) || 0;
    var todaySec = Number(data.todayStudySeconds) || 0;
    var quizScore = Number(data.quizBestScore) || 0;
    var xp = Number(data.xp) || 0;
    var updatedAt = String(data.updatedAt || new Date().toLocaleString("ja-JP"));
    var streakDays = Math.max(0, Number(data.streakDays) || 0);

    var rowValues = [
      username,
      rankTitle,
      weeklySec,
      mastered,
      todaySec,
      quizScore,
      xp,
      updatedAt,
      deviceId,
      streakDays
    ];

    var prevUsername = String(data.previousUsername || "").trim();
    var rows = sheet.getDataRange().getValues();
    var foundRow = -1;
    for (var i = 1; i < rows.length; i++) {
      var rowName = String(rows[i][0]).trim();
      var rowDev = String(rows[i][8] || "").trim();
      if (
        rowName === username ||
        (prevUsername && rowName === prevUsername) ||
        (deviceId && rowDev && rowDev === deviceId)
      ) {
        foundRow = i + 1;
        break;
      }
    }

    if (foundRow > 0) {
      sheet.getRange(foundRow, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }

    return ContentService.createTextOutput(JSON.stringify({ status: "success", username: username }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}`;
}
