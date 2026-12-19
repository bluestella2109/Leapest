const WRONG_WORDS_KEY = 'leapest_last_wrong_words_v1';
const WRONG_GRAMMAR_KEY = 'leapest_last_wrong_grammar_v1';

export interface WrongWordsQueueInfo {
  wordIds: number[];
  updatedAt: number;
  sourceLabel: string;
}

export interface WrongGrammarQueueInfo {
  itemIds: number[];
  updatedAt: number;
  sourceLabel: string;
}

function normalizeUniqueIds(ids: number[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const id of ids) {
    const n = Number(id);
    if (Number.isFinite(n) && n > 0 && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}

export function getLastWrongWordsInfo(): WrongWordsQueueInfo | null {
  try {
    const raw = localStorage.getItem(WRONG_WORDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WrongWordsQueueInfo>;
    const ids = Array.isArray(parsed.wordIds) ? normalizeUniqueIds(parsed.wordIds) : [];
    if (ids.length === 0) return null;
    return {
      wordIds: ids,
      updatedAt: Number(parsed.updatedAt) || Date.now(),
      sourceLabel: typeof parsed.sourceLabel === 'string' && parsed.sourceLabel ? parsed.sourceLabel : '前回の演習',
    };
  } catch {
    return null;
  }
}

export function saveLastWrongWords(
  wordIds: number[],
  sourceLabel = '前回の演習'
): WrongWordsQueueInfo | null {
  const uniqueIds = normalizeUniqueIds(wordIds);
  if (uniqueIds.length === 0) return getLastWrongWordsInfo();
  const payload: WrongWordsQueueInfo = {
    wordIds: uniqueIds,
    updatedAt: Date.now(),
    sourceLabel,
  };
  try {
    localStorage.setItem(WRONG_WORDS_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
  return payload;
}

export function clearLastWrongWords(): void {
  try {
    localStorage.removeItem(WRONG_WORDS_KEY);
  } catch {
    // ignore
  }
}

export function getLastWrongGrammarInfo(): WrongGrammarQueueInfo | null {
  try {
    const raw = localStorage.getItem(WRONG_GRAMMAR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WrongGrammarQueueInfo>;
    const ids = Array.isArray(parsed.itemIds) ? normalizeUniqueIds(parsed.itemIds) : [];
    if (ids.length === 0) return null;
    return {
      itemIds: ids,
      updatedAt: Number(parsed.updatedAt) || Date.now(),
      sourceLabel: typeof parsed.sourceLabel === 'string' && parsed.sourceLabel ? parsed.sourceLabel : '前回の文法演習',
    };
  } catch {
    return null;
  }
}

export function saveLastWrongGrammar(
  itemIds: number[],
  sourceLabel = '前回の文法演習'
): WrongGrammarQueueInfo | null {
  const uniqueIds = normalizeUniqueIds(itemIds);
  if (uniqueIds.length === 0) return getLastWrongGrammarInfo();
  const payload: WrongGrammarQueueInfo = {
    itemIds: uniqueIds,
    updatedAt: Date.now(),
    sourceLabel,
  };
  try {
    localStorage.setItem(WRONG_GRAMMAR_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
  return payload;
}

export function clearLastWrongGrammar(): void {
  try {
    localStorage.removeItem(WRONG_GRAMMAR_KEY);
  } catch {
    // ignore
  }
}

const WRONG_IDIOMS_KEY = 'leapest_last_wrong_idioms_v1';

export function getLastWrongIdiomsInfo(): WrongWordsQueueInfo | null {
  try {
    const raw = localStorage.getItem(WRONG_IDIOMS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WrongWordsQueueInfo>;
    const ids = Array.isArray(parsed.wordIds) ? normalizeUniqueIds(parsed.wordIds) : [];
    if (ids.length === 0) return null;
    return {
      wordIds: ids,
      updatedAt: Number(parsed.updatedAt) || Date.now(),
      sourceLabel: typeof parsed.sourceLabel === 'string' && parsed.sourceLabel ? parsed.sourceLabel : '前回の熟語演習',
    };
  } catch {
    return null;
  }
}

export function saveLastWrongIdioms(
  wordIds: number[],
  sourceLabel = '前回の熟語演習'
): WrongWordsQueueInfo | null {
  const uniqueIds = normalizeUniqueIds(wordIds);
  if (uniqueIds.length === 0) return getLastWrongIdiomsInfo();
  const payload: WrongWordsQueueInfo = {
    wordIds: uniqueIds,
    updatedAt: Date.now(),
    sourceLabel,
  };
  try {
    localStorage.setItem(WRONG_IDIOMS_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
  return payload;
}

export function clearLastWrongIdioms(): void {
  try {
    localStorage.removeItem(WRONG_IDIOMS_KEY);
  } catch {
    // ignore
  }
}

const WRONG_SYNTAX_KEY = 'leapest_last_wrong_syntax_v1';

export function getLastWrongSyntaxInfo(): WrongWordsQueueInfo | null {
  try {
    const raw = localStorage.getItem(WRONG_SYNTAX_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WrongWordsQueueInfo>;
    const ids = Array.isArray(parsed.wordIds) ? normalizeUniqueIds(parsed.wordIds) : [];
    if (ids.length === 0) return null;
    return {
      wordIds: ids,
      updatedAt: Number(parsed.updatedAt) || Date.now(),
      sourceLabel: typeof parsed.sourceLabel === 'string' && parsed.sourceLabel ? parsed.sourceLabel : '前回の構文演習',
    };
  } catch {
    return null;
  }
}

export function saveLastWrongSyntax(
  syntaxIds: number[],
  sourceLabel = '前回の構文演習'
): WrongWordsQueueInfo | null {
  const uniqueIds = normalizeUniqueIds(syntaxIds);
  if (uniqueIds.length === 0) return getLastWrongSyntaxInfo();
  const payload: WrongWordsQueueInfo = {
    wordIds: uniqueIds,
    updatedAt: Date.now(),
    sourceLabel,
  };
  try {
    localStorage.setItem(WRONG_SYNTAX_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
  return payload;
}

export function clearLastWrongSyntax(): void {
  try {
    localStorage.removeItem(WRONG_SYNTAX_KEY);
  } catch {
    // ignore
  }
}
