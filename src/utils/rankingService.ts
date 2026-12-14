import { getStoredSessions, getUserProfile, getLearnerRankInfo } from './history';
import { getMasteredWords } from './wordbook';

export const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbz7nSt0CbpCbMobHKdftV3LHu9NHhSkAlJCzcXheRdD2q2WHtTkL53gEbL0X4P4y2orZw/exec';

export const DEFAULT_SHEET_PUB_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRe1P2PW7RcxLQtXWV6P0xwbZM9wtoOie9aofIUTCcxQPwZExCWhGzEoKkndUtfvVlveSU6B1bKRfdS/pubhtml';

export const USERNAME_STORAGE_KEY = 'leapest_ranking_username_v1';
export const GAS_URL_STORAGE_KEY = 'leapest_gas_webapp_url_v1';
export const CACHED_RANKINGS_STORAGE_KEY = 'leapest_cached_rankings_v1';
export const LAST_AUTO_SYNC_TIME_KEY = 'leapest_last_auto_sync_time_v1';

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
}

export function getStoredGasUrl(): string {
  try {
    const saved = localStorage.getItem(GAS_URL_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {}
  return DEFAULT_GAS_URL;
}

export function setStoredGasUrl(url: string): void {
  try {
    localStorage.setItem(GAS_URL_STORAGE_KEY, url.trim());
  } catch {}
}

export function getStoredUsername(): string {
  try {
    return localStorage.getItem(USERNAME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredUsername(name: string): void {
  try {
    localStorage.setItem(USERNAME_STORAGE_KEY, name.trim());
  } catch {}
}

export function getCachedRankings(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(CACHED_RANKINGS_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {}
  return [];
}

export function setCachedRankings(list: LeaderboardEntry[]): void {
  try {
    localStorage.setItem(CACHED_RANKINGS_STORAGE_KEY, JSON.stringify(list));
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

/** 自身の学習総合スタッツ（今週の累計秒数・習得語数・ストリーク・称号・本日学習時間など）を算出 */
export function calculateMyWeeklyStats(totalMasterWords = 2300) {
  const history = getStoredSessions();
  const { start, end } = getCurrentWeekRange();
  const weeklySec = history
    .filter(h => h.timestamp >= start && h.timestamp <= end)
    .reduce((acc, h) => acc + (h.durationSeconds || 0), 0);

  const masteredSet = getMasteredWords();
  const masteredCount = Math.min(totalMasterWords, masteredSet.size);

  const profile = getUserProfile();
  const rankInfo = getLearnerRankInfo(profile.xp || 0);

  return {
    weeklyStudySeconds: weeklySec,
    masteredCount,
    streakDays: profile.streakDays || 0,
    todayStudySeconds: profile.todayStudySeconds || 0,
    quizBestScore: profile.quizBestScore || 0,
    level: rankInfo.level,
    rankTitle: rankInfo.title,
    xp: profile.xp || 0,
  };
}

/** GASまたはキャッシュからランキング一覧を取得 */
export async function fetchLeaderboardData(targetGasUrl?: string): Promise<LeaderboardEntry[]> {
  const url = targetGasUrl || getStoredGasUrl();
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    let list: LeaderboardEntry[] = [];
    if (Array.isArray(data)) {
      list = data;
    } else if (data && Array.isArray(data.rankings)) {
      list = data.rankings;
    }

    if (list.length > 0) {
      setCachedRankings(list);
      return list;
    }
  } catch (err) {
    console.warn('GAS fetch failed:', err);
  }

  // Fallback to cached or realistic rankings if network/GAS is offline
  const cached = getCachedRankings();
  if (cached.length > 0) return cached;

  const currentUsername = getStoredUsername() || '冒険者';
  const my = calculateMyWeeklyStats();
  const defaults: LeaderboardEntry[] = [
    {
      username: currentUsername,
      weeklyStudySeconds: my.weeklyStudySeconds,
      masteredCount: my.masteredCount,
      streakDays: my.streakDays,
      todayStudySeconds: my.todayStudySeconds,
      quizBestScore: my.quizBestScore,
      level: my.level,
      rankTitle: my.rankTitle,
      xp: my.xp,
      updatedAt: new Date().toISOString(),
    },
    {
      username: 'アリストテレス',
      rankTitle: 'Grandmaster (単語王)',
      level: 7,
      weeklyStudySeconds: 14400,
      masteredCount: 1850,
      streakDays: 24,
      todayStudySeconds: 2400,
      quizBestScore: 980,
      xp: 6420,
      updatedAt: '2026-12-14 10:00',
    },
    {
      username: 'プラトン',
      rankTitle: 'Archmage (大賢者)',
      level: 6,
      weeklyStudySeconds: 12600,
      masteredCount: 1620,
      streakDays: 18,
      todayStudySeconds: 1800,
      quizBestScore: 950,
      xp: 5200,
      updatedAt: '2026-12-14 09:30',
    },
    {
      username: 'ソクラテス',
      rankTitle: 'Paladin (聖典の騎士)',
      level: 5,
      weeklyStudySeconds: 10800,
      masteredCount: 1400,
      streakDays: 14,
      todayStudySeconds: 1200,
      quizBestScore: 910,
      xp: 3850,
      updatedAt: '2026-12-13 18:20',
    },
    {
      username: 'キケロ',
      rankTitle: 'Spellweaver (語彙魔導士)',
      level: 4,
      weeklyStudySeconds: 7200,
      masteredCount: 980,
      streakDays: 9,
      todayStudySeconds: 900,
      quizBestScore: 860,
      xp: 2240,
      updatedAt: '2026-12-13 15:10',
    },
  ];
  return defaults;
}

/** 自身のスコアをGASスプレッドシートへ送信（拡張パラメータ対応） */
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
      },
  legacyMasteredCount?: number,
  targetGasUrl?: string
): Promise<void> {
  const url =
    typeof statsOrWeeklySec === 'number'
      ? targetGasUrl || getStoredGasUrl()
      : (legacyMasteredCount as unknown as string) || targetGasUrl || getStoredGasUrl();

  if (!url || !username) return;

  let payload: Record<string, unknown>;

  if (typeof statsOrWeeklySec === 'object') {
    payload = {
      username,
      weeklyStudySeconds: statsOrWeeklySec.weeklyStudySeconds,
      masteredCount: statsOrWeeklySec.masteredCount,
      streakDays: statsOrWeeklySec.streakDays ?? 0,
      todayStudySeconds: statsOrWeeklySec.todayStudySeconds ?? 0,
      quizBestScore: statsOrWeeklySec.quizBestScore ?? 0,
      level: statsOrWeeklySec.level ?? 1,
      rankTitle: statsOrWeeklySec.rankTitle ?? '見習い単語士',
      xp: statsOrWeeklySec.xp ?? 0,
      updatedAt: new Date().toLocaleString('ja-JP'),
    };
  } else {
    // Backwards-compatible signature: (username, weeklySec, masteredCount, targetUrl)
    const myStats = calculateMyWeeklyStats();
    payload = {
      username,
      weeklyStudySeconds: statsOrWeeklySec,
      masteredCount: legacyMasteredCount ?? myStats.masteredCount,
      streakDays: myStats.streakDays,
      todayStudySeconds: myStats.todayStudySeconds,
      quizBestScore: myStats.quizBestScore,
      level: myStats.level,
      rankTitle: myStats.rankTitle,
      xp: myStats.xp,
      updatedAt: new Date().toLocaleString('ja-JP'),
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
 */
let autoSyncDebounceTimer: number | null = null;

export function autoSyncLeaderboardToSheet(customName?: string): void {
  if (typeof window === 'undefined') return;

  if (autoSyncDebounceTimer !== null) {
    window.clearTimeout(autoSyncDebounceTimer);
  }

  autoSyncDebounceTimer = window.setTimeout(async () => {
    try {
      let username = (customName || getStoredUsername()).trim();
      if (!username) {
        // Auto-assign default adventurer name if user hasn't set one yet
        const randId = Math.floor(100 + Math.random() * 900);
        username = `冒険者_${randId}`;
        setStoredUsername(username);
      }

      const stats = calculateMyWeeklyStats();
      await postMyLeaderboardScore(username, stats);

      // Local optimistic cache update so UI immediately reflects latest state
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
        rankTitle: stats.rankTitle,
        xp: stats.xp,
        updatedAt: new Date().toLocaleString('ja-JP'),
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
  }, 1200);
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

  // Also remove from local cache immediately
  const cached = getCachedRankings();
  const next = cached.filter(c => c.username.trim() !== username.trim());
  setCachedRankings(next);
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

/** スプレッドシート用 Google Apps Script (GAS) の完全なソースコード（9カラム拡張版） */
export function getGasScriptTemplate(): string {
  return `// === Leapest 拡張週間ランキング用 Google Apps Script (GAS) ===
// 【設定手順】
// 1. Googleスプレッドシートを開き、「拡張機能」 > 「Apps Script」を開きます。
// 2. 既存のコードを消して、このコードをすべて貼り付けて保存（フロッピーアイコン）します。
// 3. 右上の青い「デプロイ」 > 「新しいデプロイ」をクリック。
// 4. 種類の歯車アイコンから「ウェブアプリ」を選択。
// 5. 【超重要】「アクセスできるユーザー」を『全員 (Anyone)』に設定してデプロイしてください！
// 6. 発行された「ウェブアプリのURL」をコピーして本アプリに設定します。

var HEADERS = [
  "ユーザー名",
  "レベル・称号",
  "週間学習秒数",
  "習得語数",
  "連続学習日数",
  "本日学習秒数",
  "クエスト最高点",
  "累計XP",
  "更新日時"
];

function doGet(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var rows = sheet.getDataRange().getValues();
  var rankings = [];
  
  if (rows.length <= 1) {
    return ContentService.createTextOutput(JSON.stringify(rankings))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var isExpanded = rows[0].length >= 8;

  // ヘッダー行をスキップして2行目から読み込み
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var uname = String(r[0] || "").trim();
    if (uname !== "") {
      if (isExpanded) {
        rankings.push({
          username: uname,
          rankTitle: String(r[1] || ""),
          weeklyStudySeconds: Number(r[2]) || 0,
          masteredCount: Number(r[3]) || 0,
          streakDays: Number(r[4]) || 0,
          todayStudySeconds: Number(r[5]) || 0,
          quizBestScore: Number(r[6]) || 0,
          xp: Number(r[7]) || 0,
          updatedAt: String(r[8] || "")
        });
      } else {
        // 旧4カラム互換
        rankings.push({
          username: uname,
          weeklyStudySeconds: Number(r[1]) || 0,
          masteredCount: Number(r[2]) || 0,
          updatedAt: String(r[3] || "")
        });
      }
    }
  }
  
  // 週間学習時間(降順) → 習得語数(降順)で初期ソート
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
      // ヘッダーが旧形式の場合は9カラムに拡張
      var firstRow = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
      if (firstRow.length < HEADERS.length) {
        sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
      }
    }
    
    var data = JSON.parse(e.postData.contents);
    
    // 1. 個別削除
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
    
    // 2. 全リセット
    if (data.action === "reset_all") {
      sheet.clearContents();
      sheet.appendRow(HEADERS);
      return ContentService.createTextOutput(JSON.stringify({ status: "reset_all" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    // 3. スコア登録 / リアルタイム自動更新
    var username = String(data.username || "").trim();
    if (!username) {
      return ContentService.createTextOutput(JSON.stringify({ error: "username is required" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var rankTitle = String(data.rankTitle || (data.level ? ("Lv." + data.level) : "見習い単語士"));
    var weeklySec = Number(data.weeklyStudySeconds) || 0;
    var mastered = Number(data.masteredCount) || 0;
    var streakDays = Number(data.streakDays) || 0;
    var todaySec = Number(data.todayStudySeconds) || 0;
    var quizScore = Number(data.quizBestScore) || 0;
    var xp = Number(data.xp) || 0;
    var updatedAt = String(data.updatedAt || new Date().toLocaleString("ja-JP"));
    
    var rowValues = [
      username,
      rankTitle,
      weeklySec,
      mastered,
      streakDays,
      todaySec,
      quizScore,
      xp,
      updatedAt
    ];

    var rows = sheet.getDataRange().getValues();
    var foundRow = -1;
    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === username) {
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
