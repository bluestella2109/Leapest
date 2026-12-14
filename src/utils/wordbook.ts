const BOOKMARKS_STORAGE_KEY = 'vocatimer_word_bookmarks_v1';
const MASTERED_STORAGE_KEY = 'vocatimer_word_mastered_v1';
const MASTERY_SNAPSHOT_KEY = 'leapest_mastery_history_v1';
const DAILY_NEW_MASTERED_KEY = 'leapest_daily_new_mastered_v1';

function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMasteryHistoryMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(MASTERY_SNAPSHOT_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

export function getDailyNewMasteredMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(DAILY_NEW_MASTERED_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

function recordMasteryProgressSnapshot(totalMastered: number, delta: number): void {
  const today = getTodayDateKey();
  try {
    const hist = getMasteryHistoryMap();
    hist[today] = totalMastered;
    localStorage.setItem(MASTERY_SNAPSHOT_KEY, JSON.stringify(hist));

    if (delta !== 0) {
      const daily = getDailyNewMasteredMap();
      daily[today] = Math.max(0, (daily[today] || 0) + delta);
      localStorage.setItem(DAILY_NEW_MASTERED_KEY, JSON.stringify(daily));
    }
  } catch {}
}

export function syncTodayMasterySnapshot(): Record<string, number> {
  const currentCount = getMasteredWords().size;
  const today = getTodayDateKey();
  const hist = getMasteryHistoryMap();
  if (hist[today] !== currentCount) {
    hist[today] = currentCount;
    try {
      localStorage.setItem(MASTERY_SNAPSHOT_KEY, JSON.stringify(hist));
    } catch {}
  }
  return hist;
}

export function getWordBookmarks(): Set<number> {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (raw) {
      return new Set(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('Failed to load bookmarks', e);
  }
  return new Set();
}

export function saveWordBookmarks(set: Set<number>): void {
  try {
    localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (e) {
    console.warn('Failed to save bookmarks', e);
  }
}

export function toggleWordBookmark(id: number): boolean {
  const current = getWordBookmarks();
  let newState = false;
  if (current.has(id)) {
    current.delete(id);
    newState = false;
  } else {
    current.add(id);
    newState = true;
  }
  saveWordBookmarks(current);
  return newState;
}

export function getMasteredWords(): Set<number> {
  try {
    const raw = localStorage.getItem(MASTERED_STORAGE_KEY);
    if (raw) {
      return new Set(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('Failed to load mastered words', e);
  }
  return new Set();
}

export function saveMasteredWords(set: Set<number>): void {
  try {
    localStorage.setItem(MASTERED_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (e) {
    console.warn('Failed to save mastered words', e);
  }
}

export function toggleWordMastered(id: number): boolean {
  const current = getMasteredWords();
  let newState = false;
  if (current.has(id)) {
    current.delete(id);
    newState = false;
  } else {
    current.add(id);
    newState = true;
  }
  saveMasteredWords(current);
  recordMasteryProgressSnapshot(current.size, newState ? 1 : -1);
  return newState;
}

export function setWordMastered(id: number, mastered: boolean): boolean {
  const current = getMasteredWords();
  const existed = current.has(id);
  if (mastered) {
    current.add(id);
  } else {
    current.delete(id);
  }
  saveMasteredWords(current);
  const delta = mastered && !existed ? 1 : !mastered && existed ? -1 : 0;
  recordMasteryProgressSnapshot(current.size, delta);
  return mastered;
}

export function bulkSetWordsMastered(ids: number[], mastered: boolean): number {
  if (ids.length === 0) return 0;
  const current = getMasteredWords();
  let changed = 0;
  for (const id of ids) {
    if (mastered) {
      if (!current.has(id)) {
        current.add(id);
        changed++;
      }
    } else {
      if (current.delete(id)) {
        changed++;
      }
    }
  }
  if (changed > 0) {
    saveMasteredWords(current);
    recordMasteryProgressSnapshot(current.size, mastered ? changed : -changed);
  }
  return changed;
}

export function bulkAddWordBookmarks(ids: number[]): number {
  if (ids.length === 0) return 0;
  const current = getWordBookmarks();
  let added = 0;
  for (const id of ids) {
    if (!current.has(id)) {
      current.add(id);
      added++;
    }
  }
  if (added > 0) {
    saveWordBookmarks(current);
  }
  return added;
}

export function clearWordbookData(): void {
  localStorage.removeItem(BOOKMARKS_STORAGE_KEY);
  localStorage.removeItem(MASTERED_STORAGE_KEY);
  localStorage.removeItem(MASTERY_SNAPSHOT_KEY);
  localStorage.removeItem(DAILY_NEW_MASTERED_KEY);
}
