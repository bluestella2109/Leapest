import { LearningSessionRecord, UserLearningProfile, ScreenDisplayMode } from '../types';

const SESSIONS_STORAGE_KEY = 'vocatimer_sessions_history_v1';
const PROFILE_STORAGE_KEY = 'vocatimer_user_profile_v1';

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
    { minXp: 0, title: 'Starter' },
    { minXp: 150, title: 'Explorer' },
    { minXp: 450, title: 'Challenger' },
    { minXp: 1000, title: 'Scholar' },
    { minXp: 2000, title: 'Orator' },
    { minXp: 3500, title: 'Fluent' },
    { minXp: 6000, title: 'Lexicon Master' },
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
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const p: UserLearningProfile = JSON.parse(raw);
      if (p.lastStudyDate !== todayKey) {
        return {
          ...p,
          xp: p.xp ?? 0,
          dailyGoalWords: p.dailyGoalWords ?? 50,
          todayStudySeconds: 0,
        };
      }
      return {
        ...p,
        xp: p.xp ?? 0,
        dailyGoalWords: p.dailyGoalWords ?? 50,
      };
    }
  } catch (e) {
    console.warn('Failed to load user profile:', e);
  }

  const newId = 'user_' + Math.random().toString(36).substring(2, 9);
  const defaultProfile: UserLearningProfile = {
    userId: newId,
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

/** 経験値 XP 加算（暗記チェックやフラッシュカード用） */
export function awardLearningXp(amount: number): UserLearningProfile {
  const profile = getUserProfile();
  const todayKey = getTodayKey();
  const updated: UserLearningProfile = {
    ...profile,
    xp: Math.max(0, (profile.xp || 0) + Math.round(amount)),
    streakDays: Math.max(1, profile.streakDays),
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
  const wasDifferentDay = profile.lastStudyDate !== todayKey;
  const prevToday = wasDifferentDay ? 0 : profile.todayStudySeconds;
  const dur = Math.max(1, Math.round(data.durationSeconds));
  const earnedXp = Math.max(10, Math.round(data.score / 15) + data.wordsPracticed * 5);

  const updated: UserLearningProfile = {
    ...profile,
    totalStudySeconds: profile.totalStudySeconds + dur,
    todayStudySeconds: prevToday + dur,
    totalWordsLearned: profile.totalWordsLearned + Math.max(0, data.wordsPracticed),
    quizBestScore: Math.max(profile.quizBestScore || 0, Math.round(data.score)),
    xp: (profile.xp || 0) + earnedXp,
    streakDays: Math.max(1, profile.streakDays),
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
  const wasDifferentDay = profile.lastStudyDate !== todayKey;
  const prevToday = wasDifferentDay ? 0 : profile.todayStudySeconds;
  const streak = calculateStreak(updatedSessions);
  const earnedXp = Math.max(5, data.wordsCount * 4 + (data.completed ? 30 : 5));

  const updatedProfile: UserLearningProfile = {
    ...profile,
    totalStudySeconds: profile.totalStudySeconds + duration,
    todayStudySeconds: prevToday + duration,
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
    const durationSeconds = daysSessions.reduce((acc, cur) => acc + cur.durationSeconds, 0);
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
