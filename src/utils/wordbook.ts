const BOOKMARKS_STORAGE_KEY = 'vocatimer_word_bookmarks_v1';
const MASTERED_STORAGE_KEY = 'vocatimer_word_mastered_v1';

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
  return newState;
}

export function setWordMastered(id: number, mastered: boolean): boolean {
  const current = getMasteredWords();
  if (mastered) {
    current.add(id);
  } else {
    current.delete(id);
  }
  saveMasteredWords(current);
  return mastered;
}

export function clearWordbookData(): void {
  localStorage.removeItem(BOOKMARKS_STORAGE_KEY);
  localStorage.removeItem(MASTERED_STORAGE_KEY);
}
