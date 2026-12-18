import { WordItem, WordStatus, WordPriority, CustomWordList } from '../types';

const BOOKMARKS_STORAGE_KEY = 'vocatimer_word_bookmarks_v1';
const MASTERED_STORAGE_KEY = 'vocatimer_word_mastered_v1';
const VAGUE_STORAGE_KEY = 'leapest_word_vague_v1';
const PRIORITY_STORAGE_KEY = 'leapest_word_priorities_v1';
const MISS_COUNTS_STORAGE_KEY = 'leapest_word_miss_counts_v1';
const CORRECT_COUNTS_STORAGE_KEY = 'leapest_word_correct_counts_v1';
const CUSTOM_LISTS_STORAGE_KEY = 'leapest_custom_word_lists_v1';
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

export function getVagueWords(): Set<number> {
  try {
    const raw = localStorage.getItem(VAGUE_STORAGE_KEY);
    if (raw) {
      return new Set(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('Failed to load vague words', e);
  }
  return new Set();
}

export function saveVagueWords(set: Set<number>): void {
  try {
    localStorage.setItem(VAGUE_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (e) {
    console.warn('Failed to save vague words', e);
  }
}

export function getWordMissCounts(): Record<number, number> {
  try {
    const raw = localStorage.getItem(MISS_COUNTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.warn('Failed to load miss counts', e);
  }
  return {};
}

export function saveWordMissCounts(map: Record<number, number>): void {
  try {
    localStorage.setItem(MISS_COUNTS_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save miss counts', e);
  }
}

export function getWordMissCount(id: number): number {
  const counts = getWordMissCounts();
  return Number(counts[id] || 0);
}

export function incrementWordMissCount(id: number): number {
  const counts = getWordMissCounts();
  const next = Number(counts[id] || 0) + 1;
  counts[id] = next;
  saveWordMissCounts(counts);
  return next;
}

export function getWordCorrectCounts(): Record<number, number> {
  try {
    const raw = localStorage.getItem(CORRECT_COUNTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.warn('Failed to load correct counts', e);
  }
  return {};
}

export function saveWordCorrectCounts(map: Record<number, number>): void {
  try {
    localStorage.setItem(CORRECT_COUNTS_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save correct counts', e);
  }
}

export function getWordCorrectCount(id: number): number {
  const counts = getWordCorrectCounts();
  return Number(counts[id] || 0);
}

export const AUTO_MASTER_THRESHOLD = 3;

export function incrementWordCorrectWithAutoMaster(id: number): {
  count: number;
  autoMastered: boolean;
} {
  const counts = getWordCorrectCounts();
  const next = Number(counts[id] || 0) + 1;
  counts[id] = next;
  saveWordCorrectCounts(counts);

  let autoMastered = false;
  if (next >= AUTO_MASTER_THRESHOLD && !getMasteredWords().has(id)) {
    setWordStatus(id, 'mastered');
    autoMastered = true;
  }

  return { count: next, autoMastered };
}

export function incrementWordCorrectCount(id: number): number {
  return incrementWordCorrectWithAutoMaster(id).count;
}

export function isRepeatedlyMissed(
  id: number,
  missCounts?: Record<number, number>,
  threshold = 2
): boolean {
  const mc = missCounts ?? getWordMissCounts();
  return Number(mc[id] || 0) >= threshold;
}

export function getTotalAnswerStats(): {
  totalCorrect: number;
  totalMiss: number;
  accuracyPct: number | null;
  repeatedlyMissedCount: number;
} {
  const correctMap = getWordCorrectCounts();
  const missMap = getWordMissCounts();
  let totalCorrect = 0;
  let totalMiss = 0;
  let repeatedlyMissedCount = 0;

  for (const val of Object.values(correctMap)) {
    totalCorrect += Number(val) || 0;
  }
  for (const val of Object.values(missMap)) {
    const n = Number(val) || 0;
    totalMiss += n;
    if (n >= 2) repeatedlyMissedCount++;
  }
  const total = totalCorrect + totalMiss;
  return {
    totalCorrect,
    totalMiss,
    accuracyPct: total > 0 ? Math.round((totalCorrect / total) * 100) : null,
    repeatedlyMissedCount,
  };
}

export function getWordStatus(id: number): WordStatus {
  const mastered = getMasteredWords();
  if (mastered.has(id)) return 'mastered';
  const vague = getVagueWords();
  if (vague.has(id)) return 'vague';
  return 'unmemorized';
}

export function setWordStatus(
  id: number,
  status: WordStatus,
  opts?: { incrementMissIfUnmemorized?: boolean }
): { status: WordStatus; missCount: number } {
  const mastered = getMasteredWords();
  const vague = getVagueWords();
  const wasMastered = mastered.has(id);

  if (status === 'mastered') {
    mastered.add(id);
    vague.delete(id);
  } else if (status === 'vague') {
    mastered.delete(id);
    vague.add(id);
  } else {
    mastered.delete(id);
    vague.delete(id);
  }

  saveMasteredWords(mastered);
  saveVagueWords(vague);

  const isNowMastered = mastered.has(id);
  const delta = isNowMastered && !wasMastered ? 1 : !isNowMastered && wasMastered ? -1 : 0;
  if (delta !== 0) {
    recordMasteryProgressSnapshot(mastered.size, delta);
  }

  let missCount = getWordMissCount(id);
  if (status === 'unmemorized' && opts?.incrementMissIfUnmemorized) {
    missCount = incrementWordMissCount(id);
  }

  return { status, missCount };
}

export function bulkSetWordsStatus(ids: number[], status: WordStatus): number {
  if (ids.length === 0) return 0;
  const mastered = getMasteredWords();
  const vague = getVagueWords();
  let masteredDelta = 0;
  let changed = 0;

  for (const id of ids) {
    const wasMastered = mastered.has(id);
    const wasVague = vague.has(id);
    const prevStatus: WordStatus = wasMastered ? 'mastered' : wasVague ? 'vague' : 'unmemorized';
    if (prevStatus === status) continue;
    changed++;
    if (status === 'mastered') {
      mastered.add(id);
      vague.delete(id);
      if (!wasMastered) masteredDelta++;
    } else if (status === 'vague') {
      mastered.delete(id);
      vague.add(id);
      if (wasMastered) masteredDelta--;
    } else {
      mastered.delete(id);
      vague.delete(id);
      if (wasMastered) masteredDelta--;
    }
  }

  if (changed > 0) {
    saveMasteredWords(mastered);
    saveVagueWords(vague);
    if (masteredDelta !== 0) {
      recordMasteryProgressSnapshot(mastered.size, masteredDelta);
    }
  }
  return changed;
}

export function isWeakWord(
  id: number,
  vagueSet?: Set<number>,
  missCounts?: Record<number, number>,
  masteredSet?: Set<number>
): boolean {
  const m = masteredSet ?? getMasteredWords();
  const v = vagueSet ?? getVagueWords();
  const mc = missCounts ?? getWordMissCounts();
  const misses = Number(mc[id] || 0);
  if (misses >= 1) return !m.has(id) || misses >= 2;
  return v.has(id);
}

export function getWeakWords(words: WordItem[], limit?: number): WordItem[] {
  const mastered = getMasteredWords();
  const vague = getVagueWords();
  const missCounts = getWordMissCounts();

  const weak = words
    .filter(w => isWeakWord(w.id, vague, missCounts, mastered))
    .sort((a, b) => {
      const missDiff = Number(missCounts[b.id] || 0) - Number(missCounts[a.id] || 0);
      if (missDiff !== 0) return missDiff;
      const aVague = vague.has(a.id) ? 1 : 0;
      const bVague = vague.has(b.id) ? 1 : 0;
      if (bVague !== aVague) return bVague - aVague;
      return a.id - b.id;
    });

  return limit !== undefined ? weak.slice(0, limit) : weak;
}

export function toggleWordMastered(id: number): boolean {
  const current = getMasteredWords();
  const vague = getVagueWords();
  let newState = false;
  if (current.has(id)) {
    current.delete(id);
    newState = false;
  } else {
    current.add(id);
    vague.delete(id);
    newState = true;
  }
  saveMasteredWords(current);
  saveVagueWords(vague);
  recordMasteryProgressSnapshot(current.size, newState ? 1 : -1);
  return newState;
}

export function setWordMastered(id: number, mastered: boolean): boolean {
  const result = setWordStatus(id, mastered ? 'mastered' : 'unmemorized');
  return result.status === 'mastered';
}

export function bulkSetWordsMastered(ids: number[], mastered: boolean): number {
  return bulkSetWordsStatus(ids, mastered ? 'mastered' : 'unmemorized');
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

export function getCustomWordLists(): CustomWordList[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LISTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map(item => ({
          id: String(item.id || ''),
          name: String(item.name || 'マイリスト'),
          wordIds: Array.isArray(item.wordIds) ? Array.from(new Set(item.wordIds.map(Number).filter(Boolean))) : [],
          createdAt: Number(item.createdAt) || Date.now(),
          updatedAt: Number(item.updatedAt) || Date.now(),
        }));
      }
    }
  } catch (e) {
    console.warn('Failed to load custom word lists', e);
  }
  return [];
}

export function saveCustomWordLists(lists: CustomWordList[]): void {
  try {
    localStorage.setItem(CUSTOM_LISTS_STORAGE_KEY, JSON.stringify(lists));
  } catch (e) {
    console.warn('Failed to save custom word lists', e);
  }
}

export function createCustomWordList(name: string, initialWordIds: number[] = []): CustomWordList {
  const lists = getCustomWordLists();
  const now = Date.now();
  const cleanName = name.trim() || `マイリスト ${lists.length + 1}`;
  const newList: CustomWordList = {
    id: `list_${now}_${Math.random().toString(36).substring(2, 6)}`,
    name: cleanName,
    wordIds: Array.from(new Set(initialWordIds)),
    createdAt: now,
    updatedAt: now,
  };
  saveCustomWordLists([newList, ...lists]);
  return newList;
}

export function renameCustomWordList(listId: string, newName: string): CustomWordList[] {
  const cleanName = newName.trim();
  if (!cleanName) return getCustomWordLists();
  const updated = getCustomWordLists().map(l =>
    l.id === listId ? { ...l, name: cleanName, updatedAt: Date.now() } : l
  );
  saveCustomWordLists(updated);
  return updated;
}

export function deleteCustomWordList(listId: string): CustomWordList[] {
  const updated = getCustomWordLists().filter(l => l.id !== listId);
  saveCustomWordLists(updated);
  return updated;
}

export function toggleWordInCustomList(
  listId: string,
  wordId: number
): { lists: CustomWordList[]; added: boolean } {
  let added = false;
  const updated = getCustomWordLists().map(l => {
    if (l.id !== listId) return l;
    const exists = l.wordIds.includes(wordId);
    added = !exists;
    return {
      ...l,
      wordIds: exists ? l.wordIds.filter(id => id !== wordId) : [...l.wordIds, wordId],
      updatedAt: Date.now(),
    };
  });
  saveCustomWordLists(updated);
  return { lists: updated, added };
}

export function addWordsToCustomList(
  listId: string,
  wordIds: number[]
): { lists: CustomWordList[]; addedCount: number } {
  let addedCount = 0;
  const updated = getCustomWordLists().map(l => {
    if (l.id !== listId) return l;
    const existing = new Set(l.wordIds);
    for (const id of wordIds) {
      if (!existing.has(id)) {
        existing.add(id);
        addedCount++;
      }
    }
    return {
      ...l,
      wordIds: Array.from(existing),
      updatedAt: Date.now(),
    };
  });
  saveCustomWordLists(updated);
  return { lists: updated, addedCount };
}

export function removeWordFromCustomList(listId: string, wordId: number): CustomWordList[] {
  const updated = getCustomWordLists().map(l =>
    l.id === listId
      ? { ...l, wordIds: l.wordIds.filter(id => id !== wordId), updatedAt: Date.now() }
      : l
  );
  saveCustomWordLists(updated);
  return updated;
}

export function getWordPriorities(): Record<number, WordPriority> {
  try {
    const raw = localStorage.getItem(PRIORITY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const clean: Record<number, WordPriority> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (v === 'low' || v === 'medium' || v === 'high') {
            clean[Number(k)] = v;
          }
        }
        return clean;
      }
    }
  } catch (e) {
    console.warn('Failed to load word priorities', e);
  }
  return {};
}

export function saveWordPriorities(map: Record<number, WordPriority>): void {
  try {
    localStorage.setItem(PRIORITY_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save word priorities', e);
  }
}

export function getWordPriority(id: number): WordPriority {
  const map = getWordPriorities();
  return map[id] || 'none';
}

export function setWordPriority(id: number, priority: WordPriority): Record<number, WordPriority> {
  const map = getWordPriorities();
  if (priority === 'none') {
    delete map[id];
  } else {
    map[id] = priority;
  }
  saveWordPriorities(map);
  return map;
}

export function bulkSetWordPriority(ids: number[], priority: WordPriority): number {
  if (ids.length === 0) return 0;
  const map = getWordPriorities();
  let changed = 0;
  for (const id of ids) {
    const prev = map[id] || 'none';
    if (prev !== priority) {
      changed++;
      if (priority === 'none') {
        delete map[id];
      } else {
        map[id] = priority;
      }
    }
  }
  if (changed > 0) {
    saveWordPriorities(map);
  }
  return changed;
}

export function clearWordbookData(): void {
  localStorage.removeItem(BOOKMARKS_STORAGE_KEY);
  localStorage.removeItem(MASTERED_STORAGE_KEY);
  localStorage.removeItem(VAGUE_STORAGE_KEY);
  localStorage.removeItem(PRIORITY_STORAGE_KEY);
  localStorage.removeItem(MISS_COUNTS_STORAGE_KEY);
  localStorage.removeItem(CORRECT_COUNTS_STORAGE_KEY);
  localStorage.removeItem(CUSTOM_LISTS_STORAGE_KEY);
  localStorage.removeItem(MASTERY_SNAPSHOT_KEY);
  localStorage.removeItem(DAILY_NEW_MASTERED_KEY);
}
