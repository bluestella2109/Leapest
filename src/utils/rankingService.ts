import { getStoredSessions } from './history';
import { getMasteredWords } from './wordbook';

export const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbz7nSt0CbpCbMobHKdftV3LHu9NHhSkAlJCzcXheRdD2q2WHtTkL53gEbL0X4P4y2orZw/exec';

export const DEFAULT_SHEET_PUB_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRe1P2PW7RcxLQtXWV6P0xwbZM9wtoOie9aofIUTCcxQPwZExCWhGzEoKkndUtfvVlveSU6B1bKRfdS/pubhtml';

export const USERNAME_STORAGE_KEY = 'leapest_ranking_username_v1';
export const GAS_URL_STORAGE_KEY = 'leapest_gas_webapp_url_v1';
export const CACHED_RANKINGS_STORAGE_KEY = 'leapest_cached_rankings_v1';

export interface LeaderboardEntry {
  username: string;
  weeklyStudySeconds: number;
  masteredCount: number;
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

/** 自身の今週の累計秒数と習得語数を算出 */
export function calculateMyWeeklyStats(totalMasterWords = 2300) {
  const history = getStoredSessions();
  const { start, end } = getCurrentWeekRange();
  const weeklySec = history
    .filter(h => h.timestamp >= start && h.timestamp <= end)
    .reduce((acc, h) => acc + (h.durationSeconds || 0), 0);

  const masteredSet = getMasteredWords();
  const masteredCount = Math.min(totalMasterWords, masteredSet.size);

  return {
    weeklyStudySeconds: weeklySec,
    masteredCount,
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

  // Fallback to cached or mock rankings if network/GAS is offline
  const cached = getCachedRankings();
  if (cached.length > 0) return cached;

  const currentUsername = getStoredUsername() || '冒険者';
  const my = calculateMyWeeklyStats();
  const defaults: LeaderboardEntry[] = [
    { username: currentUsername, weeklyStudySeconds: my.weeklyStudySeconds, masteredCount: my.masteredCount, updatedAt: new Date().toISOString() },
    { username: 'アリストテレス', weeklyStudySeconds: 14400, masteredCount: 1850, updatedAt: '2026-12-14 10:00' },
    { username: 'プラトン', weeklyStudySeconds: 12600, masteredCount: 1620, updatedAt: '2026-12-14 09:30' },
    { username: 'ソクラテス', weeklyStudySeconds: 10800, masteredCount: 1400, updatedAt: '2026-12-13 18:20' },
    { username: 'キケロ', weeklyStudySeconds: 7200, masteredCount: 980, updatedAt: '2026-12-13 15:10' },
  ];
  return defaults;
}

/** 自身のスコアをGASスプレッドシートへ送信 */
export async function postMyLeaderboardScore(
  username: string,
  weeklyStudySeconds: number,
  masteredCount: number,
  targetGasUrl?: string
): Promise<void> {
  const url = targetGasUrl || getStoredGasUrl();
  if (!url || !username) return;

  const payload = {
    username,
    weeklyStudySeconds,
    masteredCount,
    updatedAt: new Date().toLocaleString('ja-JP'),
  };

  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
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
  const next = cached.filter(c => c.username !== username);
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

/** スプレッドシート用 Google Apps Script (GAS) の完全なソースコード */
export function getGasScriptTemplate(): string {
  return `// === Leapest 週間ランキング用 Google Apps Script (GAS) ===
// 【設定手順】
// 1. Googleスプレッドシートを開き、「拡張機能」 > 「Apps Script」を開きます。
// 2. 既存のコードを消して、このコードをすべて貼り付けて保存（フロッピーアイコン）します。
// 3. 右上の青い「デプロイ」 > 「新しいデプロイ」をクリック。
// 4. 種類の歯車アイコンから「ウェブアプリ」を選択。
// 5. 【超重要】「アクセスできるユーザー」を『全員 (Anyone)』に設定してデプロイしてください！
// 6. 発行された「ウェブアプリのURL」をコピーして本アプリに設定します。

function doGet(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var rows = sheet.getDataRange().getValues();
  var rankings = [];
  
  // ヘッダー行をスキップして2行目から読み込み
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (r[0] && String(r[0]).trim() !== "") {
      rankings.push({
        username: String(r[0]),
        weeklyStudySeconds: Number(r[1]) || 0,
        masteredCount: Number(r[2]) || 0,
        updatedAt: String(r[3] || "")
      });
    }
  }
  
  // 週間学習時間(降順) → 習得語数(降順)でソート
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
      sheet.appendRow(["ユーザー名", "週間学習秒数", "習得語数", "更新日時"]);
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
      sheet.appendRow(["ユーザー名", "週間学習秒数", "習得語数", "更新日時"]);
      return ContentService.createTextOutput(JSON.stringify({ status: "reset_all" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    // 3. スコア登録 / 更新
    var username = String(data.username || "").trim();
    if (!username) {
      return ContentService.createTextOutput(JSON.stringify({ error: "username is required" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    var weeklySec = Number(data.weeklyStudySeconds) || 0;
    var mastered = Number(data.masteredCount) || 0;
    var updatedAt = String(data.updatedAt || new Date().toLocaleString("ja-JP"));
    
    var rows = sheet.getDataRange().getValues();
    var foundRow = -1;
    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === username) {
        foundRow = i + 1;
        break;
      }
    }
    
    if (foundRow > 0) {
      sheet.getRange(foundRow, 2, 1, 3).setValues([[weeklySec, mastered, updatedAt]]);
    } else {
      sheet.appendRow([username, weeklySec, mastered, updatedAt]);
    }
    
    return ContentService.createTextOutput(JSON.stringify({ status: "success", username: username }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}`;
}
