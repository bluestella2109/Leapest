/**
 * Lightweight localStorage daily mission tracker (zero Firestore schema changes).
 * Tracks quiet, achievable daily study goals across Quest & Handwriting Notebook
 * and awards real learner XP bonuses when each goal (or all 3) is completed.
 */
import { awardLearningXp } from './history';

export interface DailyMissionState {
  dateKey: string; // YYYY-MM-DD (local time)
  quizCorrect: number;
  handwritingDone: number;
  weakCleared: number;
  sprintBestScore: number;
  handwrittenWordKeys: string[];
  claimedMissionIds: string[];
  allClearBonusClaimed: boolean;
}

export interface DailyMissionProgress {
  id: 'quiz' | 'handwriting' | 'weak';
  label: string;
  current: number;
  target: number;
  done: boolean;
  rewardXp: number;
  claimed: boolean;
}

export interface DailyMissionBonusResult {
  newlyCompleted: DailyMissionProgress[];
  allClearTriggered: boolean;
  totalXpAwarded: number;
  state: DailyMissionState;
}

export const DAILY_MISSION_UPDATED_EVENT = 'leapest:daily-mission-updated';
export const DAILY_MISSION_REWARD_XP = 25;
export const DAILY_ALL_CLEAR_BONUS_XP = 50;

const STORAGE_KEY = 'leapest_daily_missions_v1';

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function emptyState(today: string, preserveSprintBest = 0): DailyMissionState {
  return {
    dateKey: today,
    quizCorrect: 0,
    handwritingDone: 0,
    weakCleared: 0,
    sprintBestScore: preserveSprintBest,
    handwrittenWordKeys: [],
    claimedMissionIds: [],
    allClearBonusClaimed: false,
  };
}

export function loadDailyMissions(): DailyMissionState {
  const today = getLocalDateKey();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState(today);
    const parsed = JSON.parse(raw) as Partial<DailyMissionState>;
    if (parsed.dateKey !== today) {
      return emptyState(
        today,
        typeof parsed.sprintBestScore === 'number' ? Math.max(0, parsed.sprintBestScore) : 0
      );
    }
    return {
      dateKey: today,
      quizCorrect: Math.max(0, Number(parsed.quizCorrect) || 0),
      handwritingDone: Math.max(0, Number(parsed.handwritingDone) || 0),
      weakCleared: Math.max(0, Number(parsed.weakCleared) || 0),
      sprintBestScore: Math.max(0, Number(parsed.sprintBestScore) || 0),
      handwrittenWordKeys: Array.isArray(parsed.handwrittenWordKeys)
        ? parsed.handwrittenWordKeys.filter((x): x is string => typeof x === 'string')
        : [],
      claimedMissionIds: Array.isArray(parsed.claimedMissionIds)
        ? parsed.claimedMissionIds.filter((x): x is string => typeof x === 'string')
        : [],
      allClearBonusClaimed: Boolean(parsed.allClearBonusClaimed),
    };
  } catch {
    return emptyState(today);
  }
}

function saveDailyMissions(next: DailyMissionState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function emitMissionUpdated(detail: DailyMissionBonusResult): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent<DailyMissionBonusResult>(DAILY_MISSION_UPDATED_EVENT, { detail }));
  } catch {
    // ignore event errors
  }
}

export function getDailyMissionList(state = loadDailyMissions()): DailyMissionProgress[] {
  const claimedSet = new Set(state.claimedMissionIds);
  return [
    {
      id: 'quiz',
      label: 'クエスト10問正解',
      current: Math.min(10, state.quizCorrect),
      target: 10,
      done: state.quizCorrect >= 10,
      rewardXp: DAILY_MISSION_REWARD_XP,
      claimed: claimedSet.has('quiz'),
    },
    {
      id: 'handwriting',
      label: '手書きで3語練習',
      current: Math.min(3, state.handwritingDone),
      target: 3,
      done: state.handwritingDone >= 3,
      rewardXp: DAILY_MISSION_REWARD_XP,
      claimed: claimedSet.has('handwriting'),
    },
    {
      id: 'weak',
      label: '苦手語を3語クリア',
      current: Math.min(3, state.weakCleared),
      target: 3,
      done: state.weakCleared >= 3,
      rewardXp: DAILY_MISSION_REWARD_XP,
      claimed: claimedSet.has('weak'),
    },
  ];
}

function settleMissionBonuses(cur: DailyMissionState): DailyMissionBonusResult {
  const list = getDailyMissionList(cur);
  const claimedSet = new Set(cur.claimedMissionIds);
  const newlyCompleted: DailyMissionProgress[] = [];
  let totalXpAwarded = 0;

  for (const m of list) {
    if (m.done && !claimedSet.has(m.id)) {
      claimedSet.add(m.id);
      totalXpAwarded += m.rewardXp;
      newlyCompleted.push({ ...m, claimed: true });
    }
  }

  let allClearTriggered = false;
  const allDone = list.every(m => m.done);
  if (allDone && !cur.allClearBonusClaimed) {
    allClearTriggered = true;
    totalXpAwarded += DAILY_ALL_CLEAR_BONUS_XP;
  }

  const next: DailyMissionState = {
    ...cur,
    claimedMissionIds: Array.from(claimedSet),
    allClearBonusClaimed: cur.allClearBonusClaimed || allClearTriggered,
  };
  saveDailyMissions(next);

  if (totalXpAwarded > 0) {
    try {
      awardLearningXp(totalXpAwarded);
    } catch {
      // ignore XP storage failures
    }
  }

  const result: DailyMissionBonusResult = {
    newlyCompleted,
    allClearTriggered,
    totalXpAwarded,
    state: next,
  };
  emitMissionUpdated(result);
  return result;
}

export function recordDailyQuizCorrect(options?: {
  isHandwriting?: boolean;
  wasWeakWord?: boolean;
  sprintScore?: number;
  wordKey?: string;
}): DailyMissionBonusResult {
  const cur = loadDailyMissions();
  const keys = new Set(cur.handwrittenWordKeys);
  let handwritingDelta = 0;
  if (options?.isHandwriting) {
    if (options.wordKey) {
      if (!keys.has(options.wordKey)) {
        keys.add(options.wordKey);
        handwritingDelta = 1;
      }
    } else {
      handwritingDelta = 1;
    }
  }

  const updated: DailyMissionState = {
    ...cur,
    quizCorrect: cur.quizCorrect + 1,
    handwritingDone: cur.handwritingDone + handwritingDelta,
    weakCleared: cur.weakCleared + (options?.wasWeakWord ? 1 : 0),
    handwrittenWordKeys: Array.from(keys),
    sprintBestScore:
      typeof options?.sprintScore === 'number'
        ? Math.max(cur.sprintBestScore, options.sprintScore)
        : cur.sprintBestScore,
  };
  return settleMissionBonuses(updated);
}

/**
 * Counts a unique word practiced inside the Handwriting Notebook toward the daily goal.
 */
export function recordDailyHandwritingPractice(wordKey: string): DailyMissionBonusResult | null {
  const cur = loadDailyMissions();
  if (cur.handwrittenWordKeys.includes(wordKey)) {
    return null;
  }
  const updated: DailyMissionState = {
    ...cur,
    handwritingDone: cur.handwritingDone + 1,
    handwrittenWordKeys: [...cur.handwrittenWordKeys, wordKey],
  };
  return settleMissionBonuses(updated);
}

export function recordSprintBestScore(score: number): DailyMissionState {
  const cur = loadDailyMissions();
  if (score <= cur.sprintBestScore) return cur;
  const next = { ...cur, sprintBestScore: score };
  saveDailyMissions(next);
  emitMissionUpdated({
    newlyCompleted: [],
    allClearTriggered: false,
    totalXpAwarded: 0,
    state: next,
  });
  return next;
}
