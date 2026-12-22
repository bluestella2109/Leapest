import { WordItem, WordStatus, WordPriority, CustomWordList, StudyDataset } from '../types';

interface DatasetStorageKeys {
  bookmarks: string;
  mastered: string;
  vague: string;
  priority: string;
  missCounts: string;
  correctCounts: string;
  customLists: string;
  masteryHistory: string;
  dailyNewMastered: string;
}

const KEYS_BY_DATASET: Record<StudyDataset, DatasetStorageKeys> = {
  words: {
    bookmarks: 'vocatimer_word_bookmarks_v1',
    mastered: 'vocatimer_word_mastered_v1',
    vague: 'leapest_word_vague_v1',
    priority: 'leapest_word_priorities_v1',
    missCounts: 'leapest_word_miss_counts_v1',
    correctCounts: 'leapest_word_correct_counts_v1',
    customLists: 'leapest_custom_word_lists_v1',
    masteryHistory: 'leapest_mastery_history_v1',
    dailyNewMastered: 'leapest_daily_new_mastered_v1',
  },
  idioms: {
    bookmarks: 'leapest_idiom_bookmarks_v1',
    mastered: 'leapest_idiom_mastered_v1',
    vague: 'leapest_idiom_vague_v1',
    priority: 'leapest_idiom_priorities_v1',
    missCounts: 'leapest_idiom_miss_counts_v1',
    correctCounts: 'leapest_idiom_correct_counts_v1',
    customLists: 'leapest_custom_idiom_lists_v1',
    masteryHistory: 'leapest_idiom_mastery_history_v1',
    dailyNewMastered: 'leapest_idiom_daily_new_mastered_v1',
  },
  syntax: {
    bookmarks: 'leapest_syntax_bookmarks_v1',
    mastered: 'leapest_syntax_mastered_v1',
    vague: 'leapest_syntax_vague_v1',
    priority: 'leapest_syntax_priorities_v1',
    missCounts: 'leapest_syntax_miss_counts_v1',
    correctCounts: 'leapest_syntax_correct_counts_v1',
    customLists: 'leapest_custom_syntax_lists_v1',
    masteryHistory: 'leapest_syntax_mastery_history_v1',
    dailyNewMastered: 'leapest_syntax_daily_new_mastered_v1',
  },
};

function keysFor(dataset: StudyDataset = 'words'): DatasetStorageKeys {
  return KEYS_BY_DATASET[dataset] || KEYS_BY_DATASET.words;
}

function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMasteryHistoryMap(dataset: StudyDataset = 'words'): Record<string, number> {
  try {
    const raw = localStorage.getItem(keysFor(dataset).masteryHistory);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

export function getDailyNewMasteredMap(dataset: StudyDataset = 'words'): Record<string, number> {
  try {
    const raw = localStorage.getItem(keysFor(dataset).dailyNewMastered);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

function recordMasteryProgressSnapshot(
  totalMastered: number,
  delta: number,
  dataset: StudyDataset = 'words'
): void {
  const today = getTodayDateKey();
  const k = keysFor(dataset);
  try {
    const hist = getMasteryHistoryMap(dataset);
    hist[today] = totalMastered;
    localStorage.setItem(k.masteryHistory, JSON.stringify(hist));

    if (delta !== 0) {
      const daily = getDailyNewMasteredMap(dataset);
      daily[today] = Math.max(0, (daily[today] || 0) + delta);
      localStorage.setItem(k.dailyNewMastered, JSON.stringify(daily));
    }
  } catch {}
}

export function syncTodayMasterySnapshot(dataset: StudyDataset = 'words'): Record<string, number> {
  const currentCount = getMasteredWords(dataset).size;
  const today = getTodayDateKey();
  const hist = getMasteryHistoryMap(dataset);
  if (hist[today] !== currentCount) {
    hist[today] = currentCount;
    try {
      localStorage.setItem(keysFor(dataset).masteryHistory, JSON.stringify(hist));
    } catch {}
  }
  return hist;
}

export function getWordBookmarks(dataset: StudyDataset = 'words'): Set<number> {
  try {
    const raw = localStorage.getItem(keysFor(dataset).bookmarks);
    if (raw) {
      return new Set(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('Failed to load bookmarks', e);
  }
  return new Set();
}

export function saveWordBookmarks(set: Set<number>, dataset: StudyDataset = 'words'): void {
  try {
    localStorage.setItem(keysFor(dataset).bookmarks, JSON.stringify(Array.from(set)));
  } catch (e) {
    console.warn('Failed to save bookmarks', e);
  }
}

export function toggleWordBookmark(id: number, dataset: StudyDataset = 'words'): boolean {
  const current = getWordBookmarks(dataset);
  let newState = false;
  if (current.has(id)) {
    current.delete(id);
    newState = false;
  } else {
    current.add(id);
    newState = true;
  }
  saveWordBookmarks(current, dataset);
  return newState;
}

export function getMasteredWords(dataset: StudyDataset = 'words'): Set<number> {
  try {
    const raw = localStorage.getItem(keysFor(dataset).mastered);
    if (raw) {
      return new Set(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('Failed to load mastered words', e);
  }
  return new Set();
}

export function saveMasteredWords(set: Set<number>, dataset: StudyDataset = 'words'): void {
  try {
    localStorage.setItem(keysFor(dataset).mastered, JSON.stringify(Array.from(set)));
  } catch (e) {
    console.warn('Failed to save mastered words', e);
  }
}

export function getVagueWords(dataset: StudyDataset = 'words'): Set<number> {
  try {
    const raw = localStorage.getItem(keysFor(dataset).vague);
    if (raw) {
      return new Set(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('Failed to load vague words', e);
  }
  return new Set();
}

export function saveVagueWords(set: Set<number>, dataset: StudyDataset = 'words'): void {
  try {
    localStorage.setItem(keysFor(dataset).vague, JSON.stringify(Array.from(set)));
  } catch (e) {
    console.warn('Failed to save vague words', e);
  }
}

export function getWordMissCounts(dataset: StudyDataset = 'words'): Record<number, number> {
  try {
    const raw = localStorage.getItem(keysFor(dataset).missCounts);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.warn('Failed to load miss counts', e);
  }
  return {};
}

export function saveWordMissCounts(
  map: Record<number, number>,
  dataset: StudyDataset = 'words'
): void {
  try {
    localStorage.setItem(keysFor(dataset).missCounts, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save miss counts', e);
  }
}

export function getWordMissCount(id: number, dataset: StudyDataset = 'words'): number {
  const counts = getWordMissCounts(dataset);
  return Number(counts[id] || 0);
}

export function incrementWordMissCount(id: number, dataset: StudyDataset = 'words'): number {
  const counts = getWordMissCounts(dataset);
  const next = Number(counts[id] || 0) + 1;
  counts[id] = next;
  saveWordMissCounts(counts, dataset);
  return next;
}

export function getWordCorrectCounts(dataset: StudyDataset = 'words'): Record<number, number> {
  try {
    const raw = localStorage.getItem(keysFor(dataset).correctCounts);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.warn('Failed to load correct counts', e);
  }
  return {};
}

export function saveWordCorrectCounts(
  map: Record<number, number>,
  dataset: StudyDataset = 'words'
): void {
  try {
    localStorage.setItem(keysFor(dataset).correctCounts, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save correct counts', e);
  }
}

export function getWordCorrectCount(id: number, dataset: StudyDataset = 'words'): number {
  const counts = getWordCorrectCounts(dataset);
  return Number(counts[id] || 0);
}

export const AUTO_MASTER_THRESHOLD = 3;

export function incrementWordCorrectWithAutoMaster(
  id: number,
  dataset: StudyDataset = 'words'
): {
  count: number;
  autoMastered: boolean;
} {
  const counts = getWordCorrectCounts(dataset);
  const next = Number(counts[id] || 0) + 1;
  counts[id] = next;
  saveWordCorrectCounts(counts, dataset);

  let autoMastered = false;
  if (next >= AUTO_MASTER_THRESHOLD && !getMasteredWords(dataset).has(id)) {
    setWordStatus(id, 'mastered', undefined, dataset);
    autoMastered = true;
  }

  return { count: next, autoMastered };
}

export function incrementWordCorrectCount(id: number, dataset: StudyDataset = 'words'): number {
  return incrementWordCorrectWithAutoMaster(id, dataset).count;
}

export function isRepeatedlyMissed(
  id: number,
  missCounts?: Record<number, number>,
  threshold = 2,
  dataset: StudyDataset = 'words'
): boolean {
  const mc = missCounts ?? getWordMissCounts(dataset);
  return Number(mc[id] || 0) >= threshold;
}

export function getTotalAnswerStats(dataset: StudyDataset = 'words'): {
  totalCorrect: number;
  totalMiss: number;
  accuracyPct: number | null;
  repeatedlyMissedCount: number;
} {
  const correctMap = getWordCorrectCounts(dataset);
  const missMap = getWordMissCounts(dataset);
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

export function getWordStatus(id: number, dataset: StudyDataset = 'words'): WordStatus {
  const mastered = getMasteredWords(dataset);
  if (mastered.has(id)) return 'mastered';
  const vague = getVagueWords(dataset);
  if (vague.has(id)) return 'vague';
  return 'unmemorized';
}

export function setWordStatus(
  id: number,
  status: WordStatus,
  opts?: { incrementMissIfUnmemorized?: boolean },
  dataset: StudyDataset = 'words'
): { status: WordStatus; missCount: number } {
  const mastered = getMasteredWords(dataset);
  const vague = getVagueWords(dataset);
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

  saveMasteredWords(mastered, dataset);
  saveVagueWords(vague, dataset);

  const isNowMastered = mastered.has(id);
  const delta = isNowMastered && !wasMastered ? 1 : !isNowMastered && wasMastered ? -1 : 0;
  if (delta !== 0) {
    recordMasteryProgressSnapshot(mastered.size, delta, dataset);
  }

  let missCount = getWordMissCount(id, dataset);
  if (status === 'unmemorized' && opts?.incrementMissIfUnmemorized) {
    missCount = incrementWordMissCount(id, dataset);
  }

  return { status, missCount };
}

export function bulkSetWordsStatus(
  ids: number[],
  status: WordStatus,
  dataset: StudyDataset = 'words'
): number {
  if (ids.length === 0) return 0;
  const mastered = getMasteredWords(dataset);
  const vague = getVagueWords(dataset);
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
    saveMasteredWords(mastered, dataset);
    saveVagueWords(vague, dataset);
    if (masteredDelta !== 0) {
      recordMasteryProgressSnapshot(mastered.size, masteredDelta, dataset);
    }
  }
  return changed;
}

/** Reset a single word's unmemorized/miss count and clear its learning status without incrementing misses. */
export function resetWordUnmemorized(
  id: number,
  dataset: StudyDataset = 'words',
  opts?: { keepMastered?: boolean }
): void {
  const missCounts = getWordMissCounts(dataset);
  if (id in missCounts) {
    delete missCounts[id];
    saveWordMissCounts(missCounts, dataset);
  }
  const vague = getVagueWords(dataset);
  let vagueChanged = false;
  if (vague.has(id)) {
    vague.delete(id);
    vagueChanged = true;
  }
  if (vagueChanged) saveVagueWords(vague, dataset);

  if (!opts?.keepMastered) {
    const mastered = getMasteredWords(dataset);
    if (mastered.has(id)) {
      mastered.delete(id);
      saveMasteredWords(mastered, dataset);
      recordMasteryProgressSnapshot(mastered.size, -1, dataset);
    }
  }
}

/** Reset unmemorized/miss counts (and optionally vague/mastered status) for all words or a given scope. */
export function resetAllUnmemorized(
  dataset: StudyDataset = 'words',
  opts?: { resetMastered?: boolean; scopeIds?: number[] }
): number {
  const scopeSet = opts?.scopeIds ? new Set(opts.scopeIds) : null;
  const missCounts = getWordMissCounts(dataset);
  const vague = getVagueWords(dataset);
  const mastered = getMasteredWords(dataset);
  let resetCount = 0;

  if (scopeSet) {
    let missChanged = false;
    let vagueChanged = false;
    let masteredChanged = false;
    let masteredDelta = 0;
    for (const id of scopeSet) {
      let touched = false;
      if (id in missCounts) {
        delete missCounts[id];
        missChanged = true;
        touched = true;
      }
      if (vague.has(id)) {
        vague.delete(id);
        vagueChanged = true;
        touched = true;
      }
      if (opts?.resetMastered && mastered.has(id)) {
        mastered.delete(id);
        masteredChanged = true;
        masteredDelta--;
        touched = true;
      }
      if (touched) resetCount++;
    }
    if (missChanged) saveWordMissCounts(missCounts, dataset);
    if (vagueChanged) saveVagueWords(vague, dataset);
    if (masteredChanged) {
      saveMasteredWords(mastered, dataset);
      if (masteredDelta !== 0) {
        recordMasteryProgressSnapshot(mastered.size, masteredDelta, dataset);
      }
    }
    return resetCount;
  }

  const touchedIds = new Set<number>();
  for (const key of Object.keys(missCounts)) {
    const id = Number(key);
    if (Number(missCounts[id]) > 0) touchedIds.add(id);
  }
  for (const id of vague) touchedIds.add(id);
  if (opts?.resetMastered) {
    for (const id of mastered) touchedIds.add(id);
  }

  saveWordMissCounts({}, dataset);
  saveVagueWords(new Set(), dataset);
  if (opts?.resetMastered && mastered.size > 0) {
    const delta = -mastered.size;
    saveMasteredWords(new Set(), dataset);
    recordMasteryProgressSnapshot(0, delta, dataset);
  }
  return touchedIds.size;
}

export function isWeakWord(
  id: number,
  vagueSet?: Set<number>,
  missCounts?: Record<number, number>,
  masteredSet?: Set<number>,
  dataset: StudyDataset = 'words'
): boolean {
  const m = masteredSet ?? getMasteredWords(dataset);
  const v = vagueSet ?? getVagueWords(dataset);
  const mc = missCounts ?? getWordMissCounts(dataset);
  const misses = Number(mc[id] || 0);
  if (misses >= 1) return !m.has(id) || misses >= 2;
  return v.has(id);
}

export function getWeakWords(
  words: WordItem[],
  limit?: number,
  dataset: StudyDataset = 'words'
): WordItem[] {
  const mastered = getMasteredWords(dataset);
  const vague = getVagueWords(dataset);
  const missCounts = getWordMissCounts(dataset);

  const weak = words
    .filter(w => isWeakWord(w.id, vague, missCounts, mastered, dataset))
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

export function toggleWordMastered(id: number, dataset: StudyDataset = 'words'): boolean {
  const current = getMasteredWords(dataset);
  const vague = getVagueWords(dataset);
  let newState = false;
  if (current.has(id)) {
    current.delete(id);
    newState = false;
  } else {
    current.add(id);
    vague.delete(id);
    newState = true;
  }
  saveMasteredWords(current, dataset);
  saveVagueWords(vague, dataset);
  recordMasteryProgressSnapshot(current.size, newState ? 1 : -1, dataset);
  return newState;
}

export function setWordMastered(
  id: number,
  mastered: boolean,
  dataset: StudyDataset = 'words'
): boolean {
  const result = setWordStatus(id, mastered ? 'mastered' : 'unmemorized', undefined, dataset);
  return result.status === 'mastered';
}

export function bulkSetWordsMastered(
  ids: number[],
  mastered: boolean,
  dataset: StudyDataset = 'words'
): number {
  return bulkSetWordsStatus(ids, mastered ? 'mastered' : 'unmemorized', dataset);
}

export function bulkAddWordBookmarks(ids: number[], dataset: StudyDataset = 'words'): number {
  if (ids.length === 0) return 0;
  const current = getWordBookmarks(dataset);
  let added = 0;
  for (const id of ids) {
    if (!current.has(id)) {
      current.add(id);
      added++;
    }
  }
  if (added > 0) {
    saveWordBookmarks(current, dataset);
  }
  return added;
}

export function getCustomWordLists(dataset: StudyDataset = 'words'): CustomWordList[] {
  try {
    const raw = localStorage.getItem(keysFor(dataset).customLists);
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

export function saveCustomWordLists(lists: CustomWordList[], dataset: StudyDataset = 'words'): void {
  try {
    localStorage.setItem(keysFor(dataset).customLists, JSON.stringify(lists));
  } catch (e) {
    console.warn('Failed to save custom word lists', e);
  }
}

export function createCustomWordList(
  name: string,
  initialWordIds: number[] = [],
  dataset: StudyDataset = 'words'
): CustomWordList {
  const lists = getCustomWordLists(dataset);
  const now = Date.now();
  const cleanName = name.trim() || `マイリスト ${lists.length + 1}`;
  const newList: CustomWordList = {
    id: `list_${now}_${Math.random().toString(36).substring(2, 6)}`,
    name: cleanName,
    wordIds: Array.from(new Set(initialWordIds)),
    createdAt: now,
    updatedAt: now,
  };
  saveCustomWordLists([newList, ...lists], dataset);
  return newList;
}

export function renameCustomWordList(
  listId: string,
  newName: string,
  dataset: StudyDataset = 'words'
): CustomWordList[] {
  const cleanName = newName.trim();
  if (!cleanName) return getCustomWordLists(dataset);
  const updated = getCustomWordLists(dataset).map(l =>
    l.id === listId ? { ...l, name: cleanName, updatedAt: Date.now() } : l
  );
  saveCustomWordLists(updated, dataset);
  return updated;
}

export function deleteCustomWordList(
  listId: string,
  dataset: StudyDataset = 'words'
): CustomWordList[] {
  const updated = getCustomWordLists(dataset).filter(l => l.id !== listId);
  saveCustomWordLists(updated, dataset);
  return updated;
}

export function toggleWordInCustomList(
  listId: string,
  wordId: number,
  dataset: StudyDataset = 'words'
): { lists: CustomWordList[]; added: boolean } {
  let added = false;
  const updated = getCustomWordLists(dataset).map(l => {
    if (l.id !== listId) return l;
    const exists = l.wordIds.includes(wordId);
    added = !exists;
    return {
      ...l,
      wordIds: exists ? l.wordIds.filter(id => id !== wordId) : [...l.wordIds, wordId],
      updatedAt: Date.now(),
    };
  });
  saveCustomWordLists(updated, dataset);
  return { lists: updated, added };
}

export function addWordsToCustomList(
  listId: string,
  wordIds: number[],
  dataset: StudyDataset = 'words'
): { lists: CustomWordList[]; addedCount: number } {
  let addedCount = 0;
  const updated = getCustomWordLists(dataset).map(l => {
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
  saveCustomWordLists(updated, dataset);
  return { lists: updated, addedCount };
}

export function removeWordFromCustomList(
  listId: string,
  wordId: number,
  dataset: StudyDataset = 'words'
): CustomWordList[] {
  const updated = getCustomWordLists(dataset).map(l =>
    l.id === listId
      ? { ...l, wordIds: l.wordIds.filter(id => id !== wordId), updatedAt: Date.now() }
      : l
  );
  saveCustomWordLists(updated, dataset);
  return updated;
}

export function getWordPriorities(dataset: StudyDataset = 'words'): Record<number, WordPriority> {
  try {
    const raw = localStorage.getItem(keysFor(dataset).priority);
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

export function saveWordPriorities(
  map: Record<number, WordPriority>,
  dataset: StudyDataset = 'words'
): void {
  try {
    localStorage.setItem(keysFor(dataset).priority, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save word priorities', e);
  }
}

export function getWordPriority(id: number, dataset: StudyDataset = 'words'): WordPriority {
  const map = getWordPriorities(dataset);
  return map[id] || 'none';
}

export function setWordPriority(
  id: number,
  priority: WordPriority,
  dataset: StudyDataset = 'words'
): Record<number, WordPriority> {
  const map = getWordPriorities(dataset);
  if (priority === 'none') {
    delete map[id];
  } else {
    map[id] = priority;
  }
  saveWordPriorities(map, dataset);
  return map;
}

export function bulkSetWordPriority(
  ids: number[],
  priority: WordPriority,
  dataset: StudyDataset = 'words'
): number {
  if (ids.length === 0) return 0;
  const map = getWordPriorities(dataset);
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
    saveWordPriorities(map, dataset);
  }
  return changed;
}

export function clearWordbookData(dataset?: StudyDataset): void {
  const targets: StudyDataset[] = dataset ? [dataset] : ['words', 'idioms', 'syntax'];
  for (const ds of targets) {
    const k = keysFor(ds);
    localStorage.removeItem(k.bookmarks);
    localStorage.removeItem(k.mastered);
    localStorage.removeItem(k.vague);
    localStorage.removeItem(k.priority);
    localStorage.removeItem(k.missCounts);
    localStorage.removeItem(k.correctCounts);
    localStorage.removeItem(k.customLists);
    localStorage.removeItem(k.masteryHistory);
    localStorage.removeItem(k.dailyNewMastered);
  }
}

