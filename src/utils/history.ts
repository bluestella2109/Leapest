import { LearningSessionRecord, UserLearningProfile, ScreenDisplayMode, WordItem, LEAP_PARTS, ExamGoal } from '../types';
import { getDailyNewMasteredMap, syncTodayMasterySnapshot } from './wordbook';

const SESSIONS_STORAGE_KEY = 'vocatimer_sessions_history_v1';
const PROFILE_STORAGE_KEY = 'vocatimer_user_profile_v1';
const DAILY_STUDY_SECONDS_KEY = 'vocatimer_daily_study_seconds_v1';
const DAILY_ACTIVITY_DATES_KEY = 'leapest_daily_activity_dates_v1';
const EXAM_GOAL_STORAGE_KEY = 'leapest_exam_goal_v1';
export const DEVICE_ID_STORAGE_KEY = 'leapest_device_client_id_v1';
const DEVICE_ID_COOKIE_NAME = 'leapest_device_id';

function readCookie(name: string): string {
  try {
    if (typeof document === 'undefined') return '';
    const prefix = `${name}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length));
      }
    }
  } catch {}
  return '';
}

function writeCookie(name: string, value: string, maxAgeSec = 60 * 60 * 24 * 365 * 2): void {
  try {
    if (typeof document === 'undefined') return;
    document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${maxAgeSec}; path=/; SameSite=Lax`;
  } catch {}
}

export function getOrCreatePersistentDeviceId(): string {
  let id = '';
  try {
    id = (localStorage.getItem(DEVICE_ID_STORAGE_KEY) || '').trim();
  } catch {}
  if (!id) {
    id = readCookie(DEVICE_ID_COOKIE_NAME).trim();
  }
  if (!id) {
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.userId === 'string' && parsed.userId.trim()) {
          id = parsed.userId.trim();
        }
      }
    } catch {}
  }
  if (!id) {
    id = 'dev_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36).slice(-4);
  }
  try {
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
  } catch {}
  writeCookie(DEVICE_ID_COOKIE_NAME, id);
  return id;
}

export function formatLocalDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateNice(timestamp: number): string {
  const d = new Date(timestamp);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${m}月${day}日 ${hours}:${mins}`;
}

/** 秒数を "1時間23分45秒" や "12分34秒" に整形 */
export function formatDurationHuman(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hrs > 0) {
    return `${hrs}時間${mins}分${secs}秒`;
  }
  if (mins > 0) {
    return `${mins}分${secs}秒`;
  }
  return `${secs}秒`;
}

/** 秒数をコンパクト "1h 23m" や "14m" に整形 */
export function formatDurationShort(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

export interface LearnerRankInfo {
  level: number;
  title: string;
  nextLevelXp: number;
  currentLevelXp: number;
  progressPct: number;
}

export function getLearnerRankInfo(xp = 0): LearnerRankInfo {
  const tiers = [
    { minXp: 0, title: 'Apprentice (見習い単語士)' },
    { minXp: 500, title: 'Wanderer (言葉の旅人)' },
    { minXp: 1800, title: 'Arcane Ranger (英知の狩人)' },
    { minXp: 4500, title: 'Spellweaver (語彙魔導士)' },
    { minXp: 9500, title: 'Paladin (聖典の騎士)' },
    { minXp: 18000, title: 'Archmage (大賢者)' },
    { minXp: 35000, title: 'Grandmaster (単語王)' },
  ];

  let levelIdx = 0;
  for (let i = tiers.length - 1; i >= 0; i--) {
    if (xp >= tiers[i].minXp) {
      levelIdx = i;
      break;
    }
  }

  const currentTier = tiers[levelIdx];
  const nextTier = tiers[levelIdx + 1];
  const nextLevelXp = nextTier ? nextTier.minXp : currentTier.minXp + 2000;
  const span = Math.max(1, nextLevelXp - currentTier.minXp);
  const progressPct = nextTier
    ? Math.min(100, Math.round(((xp - currentTier.minXp) / span) * 100))
    : 100;

  return {
    level: levelIdx + 1,
    title: currentTier.title,
    nextLevelXp,
    currentLevelXp: currentTier.minXp,
    progressPct,
  };
}

/** ユーザープロファイルの取得 */
export function getUserProfile(): UserLearningProfile {
  const todayKey = getTodayKey();
  const deviceId = getOrCreatePersistentDeviceId();
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const p: UserLearningProfile = JSON.parse(raw);
      const liveStreak = computeLiveStreakDays(p.streakDays || 0);
      if (p.lastStudyDate !== todayKey) {
        return {
          ...p,
          userId: deviceId,
          xp: p.xp ?? 0,
          streakDays: liveStreak,
          dailyGoalWords: p.dailyGoalWords ?? 50,
          todayStudySeconds: 0,
        };
      }
      return {
        ...p,
        userId: deviceId,
        xp: p.xp ?? 0,
        streakDays: liveStreak,
        dailyGoalWords: p.dailyGoalWords ?? 50,
      };
    }
  } catch (e) {
    console.warn('Failed to load user profile:', e);
  }

  const defaultProfile: UserLearningProfile = {
    userId: deviceId,
    totalStudySeconds: 0,
    todayStudySeconds: 0,
    totalWordsLearned: 0,
    streakDays: 0,
    quizBestScore: 0,
    xp: 0,
    dailyGoalWords: 50,
    lastActiveTimestamp: Date.now(),
    lastStudyDate: todayKey,
  };
  saveUserProfile(defaultProfile);
  return defaultProfile;
}

/** ユーザープロファイルの保存 */
export function saveUserProfile(profile: UserLearningProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch (e) {
    console.warn('Failed to save user profile:', e);
  }
}

/** 日別学習秒数マップ（タイマー・クエスト・模試すべての合算）を取得 */
export function getDailyStudySecondsMap(): Record<string, number> {
  const map: Record<string, number> = {};
  try {
    const raw = localStorage.getItem(DAILY_STUDY_SECONDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          const n = Number(v);
          if (Number.isFinite(n) && n > 0) {
            map[k] = Math.round(n);
          }
        }
      }
    }
  } catch {}

  // Backfill from stored sessions so historical timer sessions are always included
  try {
    const sessions = getStoredSessions();
    const sessByDate: Record<string, number> = {};
    for (const s of sessions) {
      if (s.dateKey && s.durationSeconds > 0) {
        sessByDate[s.dateKey] = (sessByDate[s.dateKey] || 0) + Math.round(s.durationSeconds);
      }
    }
    for (const [k, sum] of Object.entries(sessByDate)) {
      if ((map[k] || 0) < sum) {
        map[k] = sum;
      }
    }
  } catch {}

  // Reconcile with profile.todayStudySeconds if it already recorded quiz/exam time today
  try {
    const todayKey = getTodayKey();
    const rawProfile = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (rawProfile) {
      const p: Partial<UserLearningProfile> = JSON.parse(rawProfile);
      if (p.lastStudyDate === todayKey && (p.todayStudySeconds || 0) > (map[todayKey] || 0)) {
        map[todayKey] = Math.round(p.todayStudySeconds || 0);
      }
    }
  } catch {}

  return map;
}

/** 指定日の学習秒数を加算して保存し、更新後の合計秒数を返す */
export function addDailyStudySeconds(dateKey: string, deltaSeconds: number): number {
  const delta = Math.max(0, Math.round(deltaSeconds));
  const map = getDailyStudySecondsMap();
  const nextVal = (map[dateKey] || 0) + delta;
  if (nextVal > 0) {
    map[dateKey] = nextVal;
  }
  try {
    localStorage.setItem(DAILY_STUDY_SECONDS_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save daily study seconds map:', e);
  }
  return nextVal;
}

/** 今週（月曜0:00〜日曜23:59）の日付キー一覧を取得 */
export function getCurrentWeekDateKeys(): string[] {
  const now = new Date();
  const day = now.getDay(); // 0(日) - 6(土)
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  mon.setHours(0, 0, 0, 0);

  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    keys.push(formatLocalDateKey(d));
  }
  return keys;
}

/** 本日の統合学習秒数（タイマー＋クエスト＋模試）を取得 */
export function getTodayStudySeconds(): number {
  const todayKey = getTodayKey();
  const map = getDailyStudySecondsMap();
  const profile = getUserProfile();
  return Math.max(map[todayKey] || 0, profile.todayStudySeconds || 0);
}

/** 今週（月曜〜日曜）の統合学習秒数を取得（必ず本日学習秒数以上） */
export function getCurrentWeekStudySeconds(): number {
  const map = getDailyStudySecondsMap();
  const weekKeys = getCurrentWeekDateKeys();
  const weekSum = weekKeys.reduce((acc, k) => acc + (map[k] || 0), 0);
  const todaySec = getTodayStudySeconds();
  return Math.max(weekSum, todaySec);
}

/** 学習活動日リストの取得 */
function getStoredActivityDates(): string[] {
  try {
    const raw = localStorage.getItem(DAILY_ACTIVITY_DATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
      }
    }
  } catch {}
  return [];
}

/** 本日（または指定日）の学習活動日を記録し、最新の連続学習日数を返す */
export function recordDailyActivity(dateKey = getTodayKey()): number {
  const existing = new Set(getStoredActivityDates());
  const added = !existing.has(dateKey);
  existing.add(dateKey);
  try {
    const sorted = Array.from(existing).sort().slice(-730);
    localStorage.setItem(DAILY_ACTIVITY_DATES_KEY, JSON.stringify(sorted));
  } catch (e) {
    console.warn('Failed to save daily activity dates:', e);
  }

  const streak = computeLiveStreakDays();
  if (added) {
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) {
        const p: UserLearningProfile = JSON.parse(raw);
        saveUserProfile({
          ...p,
          streakDays: Math.max(1, streak),
          lastActiveTimestamp: Date.now(),
          lastStudyDate: dateKey,
        });
      }
    } catch {}
  }
  return Math.max(1, streak);
}

/** 全学習アクティビティ（タイマー・クエスト・模試・暗記チェック・ノート等）の日付セット */
function getAllActiveDateSet(
  sessionsOverride?: LearningSessionRecord[],
  dailyMapOverride?: Record<string, number>
): Set<string> {
  const dateSet = new Set<string>(getStoredActivityDates());
  try {
    const sessions = sessionsOverride ?? getStoredSessions();
    for (const s of sessions) {
      if (s.dateKey) dateSet.add(s.dateKey);
    }
  } catch {}
  try {
    const dailyMap = dailyMapOverride ?? getDailyStudySecondsMap();
    for (const [k, sec] of Object.entries(dailyMap)) {
      if (sec > 0) dateSet.add(k);
    }
  } catch {}
  try {
    const dailyNew = getDailyNewMasteredMap();
    for (const [k, cnt] of Object.entries(dailyNew)) {
      if (cnt > 0) dateSet.add(k);
    }
  } catch {}
  return dateSet;
}

/** 連続日数を日付セットから計算 */
function calculateStreakFromDateSet(dateSet: Set<string>): number {
  if (dateSet.size === 0) return 0;

  const today = getTodayKey();
  const todayIncluded = dateSet.has(today);
  const checkDate = new Date();
  if (!todayIncluded) {
    checkDate.setDate(checkDate.getDate() - 1);
    if (!dateSet.has(formatLocalDateKey(checkDate))) {
      return 0;
    }
  }

  let streak = 0;
  for (let i = 0; i < 730; i++) {
    const cur = new Date();
    cur.setDate(cur.getDate() - (todayIncluded ? i : i + 1));
    if (dateSet.has(formatLocalDateKey(cur))) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

function calculateStreakFromActivity(
  sessions: LearningSessionRecord[],
  dailyMap: Record<string, number>
): number {
  return calculateStreakFromDateSet(getAllActiveDateSet(sessions, dailyMap));
}

function computeLiveStreakDays(fallbackStored = 0): number {
  const dateSet = getAllActiveDateSet();
  if (dateSet.size === 0) return fallbackStored > 0 ? 0 : 0;
  return calculateStreakFromDateSet(dateSet);
}

export interface LiveStreakInfo {
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  studiedToday: boolean;
  last7Days: Array<{ dateKey: string; label: string; active: boolean; isToday: boolean }>;
}

/** 現在の連続学習記録・最長記録・直近7日間の達成スタンプを取得 */
export function getLiveStreakInfo(): LiveStreakInfo {
  const dateSet = getAllActiveDateSet();
  const currentStreak = calculateStreakFromDateSet(dateSet);
  const todayKey = getTodayKey();

  const sorted = Array.from(dateSet).sort();
  let longestStreak = 0;
  let curRun = 0;
  let prevTime: number | null = null;
  for (const dKey of sorted) {
    const [y, m, d] = dKey.split('-').map(Number);
    const t = new Date(y, m - 1, d).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
      curRun++;
    } else {
      curRun = 1;
    }
    if (curRun > longestStreak) longestStreak = curRun;
    prevTime = t;
  }

  const daysOfWeek = ['日', '月', '火', '水', '木', '金', '土'];
  const last7Days: LiveStreakInfo['last7Days'] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = formatLocalDateKey(d);
    last7Days.push({
      dateKey: key,
      label: daysOfWeek[d.getDay()],
      active: dateSet.has(key),
      isToday: key === todayKey,
    });
  }

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    totalActiveDays: dateSet.size,
    studiedToday: dateSet.has(todayKey),
    last7Days,
  };
}

/** 経験値 XP 加算（暗記チェックやフラッシュカード用） */
export function awardLearningXp(amount: number): UserLearningProfile {
  const todayKey = getTodayKey();
  const streak = recordDailyActivity(todayKey);
  const profile = getUserProfile();
  const updated: UserLearningProfile = {
    ...profile,
    xp: Math.max(0, (profile.xp || 0) + Math.round(amount)),
    streakDays: Math.max(1, streak),
    lastActiveTimestamp: Date.now(),
    lastStudyDate: todayKey,
  };
  saveUserProfile(updated);
  return updated;
}

/** クイズ・ゲーム実績を更新 */
export function recordQuizResult(data: {
  score: number;
  wordsPracticed: number;
  durationSeconds: number;
}): UserLearningProfile {
  const profile = getUserProfile();
  const todayKey = getTodayKey();
  const dur = Math.max(1, Math.round(data.durationSeconds));
  const unifiedTodaySec = addDailyStudySeconds(todayKey, dur);
  const streak = Math.max(1, recordDailyActivity(todayKey));
  const earnedXp = Math.max(10, Math.round(data.score / 15) + data.wordsPracticed * 5);

  const updated: UserLearningProfile = {
    ...profile,
    totalStudySeconds: profile.totalStudySeconds + dur,
    todayStudySeconds: unifiedTodaySec,
    totalWordsLearned: profile.totalWordsLearned + Math.max(0, data.wordsPracticed),
    quizBestScore: Math.max(profile.quizBestScore || 0, Math.round(data.score)),
    xp: (profile.xp || 0) + earnedXp,
    streakDays: streak,
    lastActiveTimestamp: Date.now(),
    lastStudyDate: todayKey,
  };
  saveUserProfile(updated);
  return updated;
}

/** 履歴全取得（降順） */
export function getStoredSessions(): LearningSessionRecord[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const list: LearningSessionRecord[] = JSON.parse(raw);
      return list.sort((a, b) => b.timestamp - a.timestamp);
    }
  } catch (e) {
    console.warn('Failed to load sessions:', e);
  }
  return [];
}

/** 学習セッションを記録 */
export function recordLearningSession(data: {
  durationSeconds: number;
  wordsCount: number;
  rangeStart: number;
  rangeEnd: number;
  displayMode: ScreenDisplayMode;
  completed: boolean;
}): { session: LearningSessionRecord; profile: UserLearningProfile } {
  const now = Date.now();
  const todayKey = getTodayKey();
  const duration = Math.max(1, Math.round(data.durationSeconds));

  const session: LearningSessionRecord = {
    id: `sess_${now}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: now,
    dateFormatted: formatDateNice(now),
    dateKey: todayKey,
    durationSeconds: duration,
    wordsCount: data.wordsCount,
    rangeStart: data.rangeStart,
    rangeEnd: data.rangeEnd,
    displayMode: data.displayMode,
    completed: data.completed,
  };

  const existing = getStoredSessions();
  const updatedSessions = [session, ...existing].slice(0, 500);

  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updatedSessions));
  } catch (e) {
    console.warn('Failed to save sessions:', e);
  }

  const profile = getUserProfile();
  const unifiedTodaySec = addDailyStudySeconds(todayKey, duration);
  recordDailyActivity(todayKey);
  const streak = calculateStreakFromActivity(updatedSessions, getDailyStudySecondsMap());
  const earnedXp = Math.max(5, data.wordsCount * 4 + (data.completed ? 30 : 5));

  const updatedProfile: UserLearningProfile = {
    ...profile,
    totalStudySeconds: profile.totalStudySeconds + duration,
    todayStudySeconds: unifiedTodaySec,
    totalWordsLearned: profile.totalWordsLearned + data.wordsCount,
    xp: (profile.xp || 0) + earnedXp,
    streakDays: streak,
    lastActiveTimestamp: now,
    lastStudyDate: todayKey,
  };

  saveUserProfile(updatedProfile);
  return { session, profile: updatedProfile };
}

/** 連続学習日数（ストリーク）を計算 */
export function calculateStreak(sessions: LearningSessionRecord[]): number {
  if (sessions.length === 0) return 0;

  const uniqueDates = Array.from(new Set(sessions.map(s => s.dateKey))).sort().reverse();
  const today = getTodayKey();

  let streak = 0;
  const checkDate = new Date();

  const todayIncluded = uniqueDates.includes(today);
  if (!todayIncluded) {
    checkDate.setDate(checkDate.getDate() - 1);
    const yesterdayStr = `${checkDate.getFullYear()}-${String(checkDate.getMonth() + 1).padStart(2, '0')}-${String(checkDate.getDate()).padStart(2, '0')}`;
    if (!uniqueDates.includes(yesterdayStr)) {
      return 0;
    }
  }

  for (let i = 0; i < 365; i++) {
    const cur = new Date();
    cur.setDate(cur.getDate() - (todayIncluded ? i : i + 1));
    const curKey = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    if (uniqueDates.includes(curKey)) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}

/** 直近7日間の学習データ（グラフ用） */
export interface DailySummary {
  dateKey: string;
  dayLabel: string;
  durationSeconds: number;
  durationMinutes: number;
  wordsCount: number;
  isToday: boolean;
}

export function getLast7DaysSummary(sessions: LearningSessionRecord[]): DailySummary[] {
  const result: DailySummary[] = [];
  const todayKey = getTodayKey();
  const dailyMap = getDailyStudySecondsMap();

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `${year}-${month}-${day}`;

    const daysOfWeek = ['日', '月', '火', '水', '木', '金', '土'];
    const dayOfWeek = daysOfWeek[d.getDay()];
    const label = `${Number(month)}/${Number(day)} (${dayOfWeek})`;

    const daysSessions = sessions.filter(s => s.dateKey === key);
    const sessionDuration = daysSessions.reduce((acc, cur) => acc + cur.durationSeconds, 0);
    const durationSeconds = Math.max(sessionDuration, dailyMap[key] || 0);
    const wordsCount = daysSessions.reduce((acc, cur) => acc + cur.wordsCount, 0);

    result.push({
      dateKey: key,
      dayLabel: label,
      durationSeconds,
      durationMinutes: Math.round((durationSeconds / 60) * 10) / 10,
      wordsCount,
      isToday: key === todayKey,
    });
  }

  return result;
}

/** 単一履歴削除 */
export function deleteStoredSession(id: string): LearningSessionRecord[] {
  const existing = getStoredSessions();
  const updated = existing.filter(s => s.id !== id);
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.warn(e);
  }
  return updated;
}

/** 全履歴クリア */
export function clearAllStoredSessions(): void {
  try {
    localStorage.removeItem(SESSIONS_STORAGE_KEY);
    localStorage.removeItem(DAILY_STUDY_SECONDS_KEY);
    localStorage.removeItem(DAILY_ACTIVITY_DATES_KEY);
    const profile = getUserProfile();
    saveUserProfile({
      ...profile,
      totalStudySeconds: 0,
      todayStudySeconds: 0,
      totalWordsLearned: 0,
      streakDays: 0,
      quizBestScore: 0,
      xp: 0,
    });
  } catch (e) {
    console.warn(e);
  }
}

export interface DashboardDayPoint {
  dateKey: string;
  shortDate: string;
  dayOfWeek: string;
  cumulativeMastered: number;
  newlyMastered: number;
  durationMinutes: number;
  wordsPracticed: number;
  hasActivity: boolean;
  isToday: boolean;
}

export interface StudyDaysStats {
  totalStudyDays: number;
  thisWeekStudyDays: number;
  thisMonthStudyDays: number;
  longestStreakDays: number;
  todayActive: boolean;
}

export function getStudyDaysStats(
  sessions: LearningSessionRecord[],
  dailyNewMastered: Record<string, number>
): StudyDaysStats {
  const activeDatesSet = new Set<string>();
  for (const s of sessions) {
    activeDatesSet.add(s.dateKey);
  }
  for (const [dateKey, count] of Object.entries(dailyNewMastered)) {
    if (count > 0) activeDatesSet.add(dateKey);
  }

  const todayKey = getTodayKey();
  const currentMonthPrefix = todayKey.slice(0, 7);

  let thisMonthStudyDays = 0;
  for (const d of activeDatesSet) {
    if (d.startsWith(currentMonthPrefix)) thisMonthStudyDays++;
  }

  // Last 7 days active count
  let thisWeekStudyDays = 0;
  for (let i = 0; i < 7; i++) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    if (activeDatesSet.has(key)) thisWeekStudyDays++;
  }

  // Longest streak calculation across sorted dates
  const sortedDates = Array.from(activeDatesSet).sort();
  let longestStreakDays = 0;
  let curRun = 0;
  let prevTime: number | null = null;

  for (const dKey of sortedDates) {
    const [y, m, d] = dKey.split('-').map(Number);
    const t = new Date(y, m - 1, d).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
      curRun++;
    } else {
      curRun = 1;
    }
    if (curRun > longestStreakDays) longestStreakDays = curRun;
    prevTime = t;
  }

  return {
    totalStudyDays: activeDatesSet.size,
    thisWeekStudyDays,
    thisMonthStudyDays,
    longestStreakDays,
    todayActive: activeDatesSet.has(todayKey),
  };
}

export function getDashboardProgressionSeries(
  sessions: LearningSessionRecord[],
  daysCount: number,
  currentMasteredTotal: number
): DashboardDayPoint[] {
  const snapshots = syncTodayMasterySnapshot();
  const dailyNew = getDailyNewMasteredMap();
  const todayKey = getTodayKey();
  const daysOfWeek = ['日', '月', '火', '水', '木', '金', '土'];

  const keys: Array<{ dateKey: string; shortDate: string; dayOfWeek: string }> = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${day}`;
    keys.push({
      dateKey: key,
      shortDate: `${Number(m)}/${Number(day)}`,
      dayOfWeek: daysOfWeek[d.getDay()],
    });
  }

  // Forward-fill cumulative mastered from snapshots or estimate back if earlier snapshots don't exist
  const firstKey = keys[0]?.dateKey;
  let carryMastered = 0;
  const earlierKeys = Object.keys(snapshots)
    .filter(k => k < firstKey)
    .sort();
  if (earlierKeys.length > 0) {
    carryMastered = snapshots[earlierKeys[earlierKeys.length - 1]] || 0;
  }

  // Group sessions by date
  const sessionMap = new Map<string, { durationSec: number; words: number }>();
  for (const s of sessions) {
    const prev = sessionMap.get(s.dateKey) || { durationSec: 0, words: 0 };
    sessionMap.set(s.dateKey, {
      durationSec: prev.durationSec + s.durationSeconds,
      words: prev.words + s.wordsCount,
    });
  }

  const dailyMap = getDailyStudySecondsMap();

  return keys.map(k => {
    const snapVal = snapshots[k.dateKey];
    if (snapVal !== undefined) {
      carryMastered = snapVal;
    } else if (k.dateKey === todayKey) {
      carryMastered = currentMasteredTotal;
    }
    const newly = dailyNew[k.dateKey] || 0;
    const sess = sessionMap.get(k.dateKey);
    const totalSec = Math.max(sess ? sess.durationSec : 0, dailyMap[k.dateKey] || 0);
    const durationMinutes = totalSec > 0 ? Math.round((totalSec / 60) * 10) / 10 : 0;
    const wordsPracticed = sess ? sess.words : 0;

    return {
      dateKey: k.dateKey,
      shortDate: k.shortDate,
      dayOfWeek: k.dayOfWeek,
      cumulativeMastered: k.dateKey === todayKey ? currentMasteredTotal : carryMastered,
      newlyMastered: newly,
      durationMinutes,
      wordsPracticed,
      hasActivity: durationMinutes > 0 || wordsPracticed > 0 || newly > 0,
      isToday: k.dateKey === todayKey,
    };
  });
}

export interface PartMasteryStat {
  id: string;
  shortName: string;
  rangeLabel: string;
  total: number;
  mastered: number;
  percent: number;
}

export function getMasteryRateByPart(
  words: WordItem[],
  masteredIds: Set<number>
): PartMasteryStat[] {
  return LEAP_PARTS.map(part => {
    const partWords = words.filter(w => w.id >= part.start && w.id <= part.end);
    const total = partWords.length;
    const mastered = partWords.filter(w => masteredIds.has(w.id)).length;
    const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return {
      id: part.id,
      shortName: part.shortName,
      rangeLabel: `${part.start}〜${part.end}`,
      total,
      mastered,
      percent,
    };
  });
}

export function getExamGoal(): ExamGoal | null {
  try {
    const raw = localStorage.getItem(EXAM_GOAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.title && parsed.targetDate) {
        return parsed as ExamGoal;
      }
    }
  } catch (e) {
    console.warn('Failed to load exam goal:', e);
  }
  return null;
}

export function saveExamGoal(goal: ExamGoal): void {
  try {
    localStorage.setItem(EXAM_GOAL_STORAGE_KEY, JSON.stringify(goal));
  } catch (e) {
    console.warn('Failed to save exam goal:', e);
  }
}

export function clearExamGoal(): void {
  try {
    localStorage.removeItem(EXAM_GOAL_STORAGE_KEY);
  } catch {}
}

export function getDaysUntilExam(targetDate: string): number {
  const [y, m, d] = targetDate.split('-').map(Number);
  if (!y || !m || !d) return 0;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMidnight = new Date(y, m - 1, d).getTime();
  return Math.round((targetMidnight - todayMidnight) / 86400000);
}
