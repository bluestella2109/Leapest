import React from 'react';
import { WordItem } from '../types';

export interface WordMeaningEntry {
  index: number;
  circledNum: string | null;
  posTag: string | null;
  meaningText: string;
  exampleEn: string | null;
  exampleJp: string | null;
}

const CIRCLED_NUM_RE = /[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/;
const LEADING_CIRCLED_RE = /^([①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳])\s*/;
const POS_AND_NUM_RE = /^((?:\[[^\]]+\]\s*)+)?([①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳])?\s*(.*)$/;

function setBoundedCache<K, V>(map: Map<K, V>, key: K, value: V, maxSize = 3500): V {
  if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
  return value;
}

const groupedRunsCache = new Map<string, GroupedRichRun[]>();
const stripMarkupCache = new Map<string, string>();
const parsedEntriesCache = new Map<string, WordMeaningEntry[]>();
const highlightIdiomCache = new Map<string, string>();
const highlightSyntaxCache = new Map<string, string>();

/**
 * Splits a string by half-width backslash `\` and guarantees no backslash remains.
 */
export function splitByBackslash(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split('\\')
    .map(part => part.replace(/\\/g, '').trim())
    .filter(Boolean);
}

export interface RichTextToken {
  text: string;
  bold: boolean;
  italic: boolean;
}

/**
 * Parses `**bold**` and `#italic#` (including nested/overlapping `**#...#**` or `#**...**#`)
 * into flat styled runs while stripping stray backslashes.
 * Unmatched delimiters are preserved as literal text.
 */
export function parseRichMarkupTokens(raw?: string): RichTextToken[] {
  if (!raw) return [];
  const clean = raw.replace(/\\/g, '');
  const tokens: RichTextToken[] = [];
  let bold = false;
  let italic = false;
  let buf = '';

  const flush = () => {
    if (!buf) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.bold === bold && prev.italic === italic) {
      prev.text += buf;
    } else {
      tokens.push({ text: buf, bold, italic });
    }
    buf = '';
  };

  for (let i = 0; i < clean.length; ) {
    if (clean[i] === '*' && clean[i + 1] === '*') {
      if (bold) {
        flush();
        bold = false;
        i += 2;
        continue;
      }
      const closeIdx = clean.indexOf('**', i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flush();
        bold = true;
        i += 2;
        continue;
      }
    }

    if (clean[i] === '#') {
      if (italic) {
        flush();
        italic = false;
        i += 1;
        continue;
      }
      const closeIdx = clean.indexOf('#', i + 1);
      // Pair `#...#` on the same line segment (avoid turning a stray `#1` into italic across lines)
      const newlineIdx = clean.indexOf('\n', i + 1);
      if (closeIdx !== -1 && closeIdx > i + 1 && (newlineIdx === -1 || closeIdx < newlineIdx)) {
        flush();
        italic = true;
        i += 1;
        continue;
      }
    }

    buf += clean[i];
    i += 1;
  }

  flush();
  return tokens;
}

export type GroupedRichRun =
  | { kind: 'bold'; runs: RichTextToken[] }
  | { kind: 'plain'; token: RichTextToken };

/**
 * Groups consecutive `bold: true` tokens (e.g. `**can#not#**`) into a single bold group
 * so marker backgrounds, underlines, and conceal blocks never split mid-word.
 */
export function groupRichMarkupRuns(raw?: string): GroupedRichRun[] {
  if (!raw) return [];
  const cached = groupedRunsCache.get(raw);
  if (cached) return cached;
  const tokens = parseRichMarkupTokens(raw);
  const grouped: GroupedRichRun[] = [];
  for (const tok of tokens) {
    if (tok.bold) {
      const prev = grouped[grouped.length - 1];
      if (prev && prev.kind === 'bold') {
        prev.runs.push(tok);
      } else {
        grouped.push({ kind: 'bold', runs: [tok] });
      }
    } else {
      grouped.push({ kind: 'plain', token: tok });
    }
  }
  return setBoundedCache(groupedRunsCache, raw, grouped);
}

/**
 * Removes `**` bold markers, balanced `#...#` italic markers, and `\` separators for plain-text search, TTS, or quiz options.
 */
export function stripWordMarkup(raw?: string): string {
  if (!raw) return '';
  const cached = stripMarkupCache.get(raw);
  if (cached !== undefined) return cached;
  const joined = parseRichMarkupTokens(raw.replace(/\\/g, ' '))
    .map(t => t.text)
    .join('');
  const result = joined
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return setBoundedCache(stripMarkupCache, raw, result);
}

/**
 * Pairs meaning segments (split by `\`) with matching example & example_jp segments
 * by circled number (①, ②, ③...) or index alignment.
 */
export function parseWordEntries(item: Pick<WordItem, 'meaning' | 'example' | 'exampleJp'>): WordMeaningEntry[] {
  const cacheKey = `${item.meaning}\u0000${item.example || ''}\u0000${item.exampleJp || ''}`;
  const cached = parsedEntriesCache.get(cacheKey);
  if (cached) return cached;
  const meaningParts = splitByBackslash(item.meaning);
  const exampleParts = splitByBackslash(item.example);
  const exampleJpParts = splitByBackslash(item.exampleJp);

  // Map example parts by circled number if available
  const exByNum = new Map<string, string>();
  const exJpByNum = new Map<string, string>();

  exampleParts.forEach(part => {
    const match = part.match(CIRCLED_NUM_RE);
    if (match) {
      exByNum.set(match[0], part.replace(LEADING_CIRCLED_RE, '').trim());
    }
  });

  exampleJpParts.forEach(part => {
    const match = part.match(CIRCLED_NUM_RE);
    if (match) {
      exJpByNum.set(match[0], part.replace(LEADING_CIRCLED_RE, '').trim());
    }
  });

  if (meaningParts.length === 0) {
    const emptyResult = [
      {
        index: 0,
        circledNum: null,
        posTag: null,
        meaningText: stripWordMarkup(item.meaning) || '（意味なし）',
        exampleEn: exampleParts[0] || null,
        exampleJp: exampleJpParts[0] || null,
      },
    ];
    return setBoundedCache(parsedEntriesCache, cacheKey, emptyResult);
  }

  const parsed = meaningParts.map((seg, idx) => {
    const match = seg.match(POS_AND_NUM_RE);
    const posTag = match?.[1]?.trim() || null;
    const circledNum = match?.[2] || null;
    const body = (match?.[3] ?? seg).trim();

    let exEn: string | null = null;
    let exJp: string | null = null;

    if (circledNum && exByNum.has(circledNum)) {
      exEn = exByNum.get(circledNum) || null;
    } else if (exampleParts[idx]) {
      exEn = exampleParts[idx].replace(LEADING_CIRCLED_RE, '').trim();
    }

    if (circledNum && exJpByNum.has(circledNum)) {
      exJp = exJpByNum.get(circledNum) || null;
    } else if (exampleJpParts[idx]) {
      exJp = exampleJpParts[idx].replace(LEADING_CIRCLED_RE, '').trim();
    }

    return {
      index: idx,
      circledNum,
      posTag,
      meaningText: body || seg,
      exampleEn: exEn,
      exampleJp: exJp,
    };
  });
  return setBoundedCache(parsedEntriesCache, cacheKey, parsed);
}

/**
 * Renders `**bold**` and `#italic#` segments cleanly in React while stripping any stray backslashes.
 * Ensures `#italic#` outside `**...**` keeps regular weight (`font-normal italic`) even inside bold containers.
 */
export const RichBoldText: React.FC<{
  text: string;
  boldClassName?: string;
  italicClassName?: string;
  className?: string;
}> = React.memo(({
  text,
  boldClassName = 'font-extrabold text-purple-700 dark:text-purple-300 bg-purple-100/80 dark:bg-purple-500/20 px-0.5 rounded',
  italicClassName = 'italic font-normal',
  className,
}) => {
  const groups = groupRichMarkupRuns(text);

  return (
    <span className={className}>
      {groups.map((grp, i) => {
        if (grp.kind === 'bold') {
          return (
            <strong key={i} className={boldClassName}>
              {grp.runs.map((sub, j) =>
                sub.italic ? (
                  <em key={j} className="italic">
                    {sub.text}
                  </em>
                ) : (
                  <React.Fragment key={j}>{sub.text}</React.Fragment>
                )
              )}
            </strong>
          );
        }
        const tok = grp.token;
        if (tok.italic) {
          return (
            <em key={i} className={italicClassName}>
              {tok.text}
            </em>
          );
        }
        return <React.Fragment key={i}>{tok.text}</React.Fragment>;
      })}
    </span>
  );
});

const IRREGULAR_HEAD_VERBS: Record<string, string[]> = {
  be: ['be', 'am', 'is', 'are', 'was', 'were', 'been', 'being', "'m", "'s", "'re"],
  have: ['have', 'has', 'had', 'having'],
  get: ['get', 'gets', 'got', 'gotten', 'getting'],
  go: ['go', 'goes', 'went', 'gone', 'going'],
  come: ['come', 'comes', 'came', 'coming'],
  make: ['make', 'makes', 'made', 'making'],
  take: ['take', 'takes', 'took', 'taken', 'taking'],
  give: ['give', 'gives', 'gave', 'given', 'giving'],
  put: ['put', 'puts', 'putting'],
  keep: ['keep', 'keeps', 'kept', 'keeping'],
  hold: ['hold', 'holds', 'held', 'holding'],
  lose: ['lose', 'loses', 'lost', 'losing'],
  find: ['find', 'finds', 'found', 'finding'],
  feel: ['feel', 'feels', 'felt', 'feeling'],
  fall: ['fall', 'falls', 'fell', 'fallen', 'falling'],
  run: ['run', 'runs', 'ran', 'running'],
  lead: ['lead', 'leads', 'led', 'leading'],
  leave: ['leave', 'leaves', 'left', 'leaving'],
  pay: ['pay', 'pays', 'paid', 'paying'],
  spend: ['spend', 'spends', 'spent', 'spending'],
  see: ['see', 'sees', 'saw', 'seen', 'seeing'],
  hear: ['hear', 'hears', 'heard', 'hearing'],
  tell: ['tell', 'tells', 'told', 'telling'],
  say: ['say', 'says', 'said', 'saying'],
  speak: ['speak', 'speaks', 'spoke', 'spoken', 'speaking'],
  write: ['write', 'writes', 'wrote', 'written', 'writing'],
  read: ['read', 'reads', 'reading'],
  think: ['think', 'thinks', 'thought', 'thinking'],
  bring: ['bring', 'brings', 'brought', 'bringing'],
  catch: ['catch', 'catches', 'caught', 'catching'],
  break: ['break', 'breaks', 'broke', 'broken', 'breaking'],
  blow: ['blow', 'blows', 'blew', 'blown', 'blowing'],
  set: ['set', 'sets', 'setting'],
  lay: ['lay', 'lays', 'laid', 'laying'],
  lie: ['lie', 'lies', 'lay', 'lain', 'lying'],
  sit: ['sit', 'sits', 'sat', 'sitting'],
  stand: ['stand', 'stands', 'stood', 'standing'],
  send: ['send', 'sends', 'sent', 'sending'],
  wear: ['wear', 'wears', 'wore', 'worn', 'wearing'],
  strike: ['strike', 'strikes', 'struck', 'striking'],
  show: ['show', 'shows', 'showed', 'shown', 'showing'],
  grow: ['grow', 'grows', 'grew', 'grown', 'growing'],
  become: ['become', 'becomes', 'became', 'becoming'],
  burn: ['burn', 'burns', 'burned', 'burnt', 'burning'],
  cling: ['cling', 'clings', 'clung', 'clinging'],
  hang: ['hang', 'hangs', 'hung', 'hanging'],
  stick: ['stick', 'sticks', 'stuck', 'sticking'],
  single: ['single', 'singles', 'singled', 'singling'],
  pick: ['pick', 'picks', 'picked', 'picking'],
  turn: ['turn', 'turns', 'turned', 'turning'],
  call: ['call', 'calls', 'called', 'calling'],
  look: ['look', 'looks', 'looked', 'looking'],
  owe: ['owe', 'owes', 'owed', 'owing'],
  mistake: ['mistake', 'mistakes', 'mistook', 'mistaken', 'mistaking'],
  let: ['let', 'lets', 'letting'],
  wake: ['wake', 'wakes', 'woke', 'woken', 'waking'],
  deal: ['deal', 'deals', 'dealt', 'dealing'],
  draw: ['draw', 'draws', 'drew', 'drawn', 'drawing'],
  drive: ['drive', 'drives', 'drove', 'driven', 'driving'],
  hand: ['hand', 'hands', 'handed', 'handing'],
  pull: ['pull', 'pulls', 'pulled', 'pulling'],
  pass: ['pass', 'passes', 'passed', 'passing'],
  bear: ['bear', 'bears', 'bore', 'borne', 'bearing'],
  cast: ['cast', 'casts', 'casting'],
  win: ['win', 'wins', 'won', 'winning'],
  begin: ['begin', 'begins', 'began', 'begun', 'beginning'],
  mean: ['mean', 'means', 'meant', 'meaning'],
  sell: ['sell', 'sells', 'sold', 'selling'],
  buy: ['buy', 'buys', 'bought', 'buying'],
  sleep: ['sleep', 'sleeps', 'slept', 'sleeping'],
  die: ['die', 'dies', 'died', 'dying'],
  do: ['do', 'does', 'did', 'done', 'doing'],
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenToRegexPart(tok: string): string {
  const low = tok.toLowerCase();
  if (low === "one's" || low === 'ones') {
    return "(?:my|your|his|her|its|our|their|[a-z]+'s)";
  }
  if (low === 'oneself') {
    return '(?:myself|yourself|himself|herself|itself|ourselves|yourselves|themselves)';
  }
  if (IRREGULAR_HEAD_VERBS[low]) {
    return `(?:${IRREGULAR_HEAD_VERBS[low].map(escapeRegExp).join('|')})`;
  }
  // Support contractions like "what is" -> "what's"
  if (low === 'is') {
    return "(?:is|'s)";
  }
  // Words ending in -y (e.g. try -> tried, tries, trying; worthy -> worthier, worthiest)
  if (/^[a-z]+[^aeiou]y$/.test(low) && low.length >= 3) {
    const yStem = escapeRegExp(low.slice(0, -1));
    return `${yStem}(?:y|ys|ies|ied|ying|ier|iest)`;
  }
  // Support "a" / "an" / "no" / "some" determiner flexibility in idioms (e.g. "make no difference", "have a significant effect")
  if (low === 'a' || low === 'an') {
    return '(?:a|an|no|some|any)';
  }
  // Words ending in -e (keep 'e' in the match so "incapable", "because", "spite", "make" match!)
  if (low.length > 3 && low.endsWith('e') && /^[a-z]+$/.test(low)) {
    const eStem = escapeRegExp(low.slice(0, -1));
    return `${eStem}(?:e|es|ed|ing|er|ers)?`;
  }
  // Words ending in single consonant after vowel (bar -> barred, commit -> committed, drop -> dropped)
  if (/^[a-z]+[aeiou]([bdgklmnprtz])$/.test(low) && low.length >= 3) {
    const last = low[low.length - 1];
    return `${escapeRegExp(low)}(?:${last}ed|${last}ing|s|es|ed|d|ing)?`;
  }
  if (/^[a-z]+$/.test(low) && low.length >= 2) {
    return `${escapeRegExp(low)}(?:s|es|ed|d|ing|ies|ied)?`;
  }
  return escapeRegExp(low);
}

/**
 * Builds a clean blanked-out English example sentence for Context Quiz mode.
 * Handles single LEAP words as well as multi-word English idioms (with ~, A/B, one's, oneself, inflected verbs).
 */
export function buildBlankedExample(exampleEn: string, targetWord: string): string {
  const cleanExample = stripWordMarkup(exampleEn);
  const cleanWord = stripWordMarkup(targetWord).toLowerCase();
  if (!cleanExample) return '';

  // Replace bolded section if present in raw example
  if (exampleEn.includes('**')) {
    return stripWordMarkup(exampleEn.replace(/\*\*[^*]+\*\*/g, '______'));
  }

  // Structural syntax & idiom blanking (handles split A...B, parenthesized variants, inflected verbs, etc.)
  if (
    cleanWord.includes(' ') ||
    /[~～…+＋,()（）]/.test(cleanWord) ||
    /(?:過去分詞|比較級|最上級|形容詞|名詞|動詞|金額|時間|人|前置詞句|数詞|wh-)/i.test(cleanWord)
  ) {
    const highlighted = highlightSyntaxInExample(cleanExample, targetWord);
    if (highlighted !== cleanExample && highlighted.includes('**')) {
      return stripWordMarkup(highlighted.replace(/\*\*[^*]+\*\*/g, '______'));
    }
  }

  // Multi-word idiom fallback blanking (contains spaces or placeholders like ~ / …)
  if (cleanWord.includes(' ') || /[~～…・]/.test(cleanWord)) {
    const simplified = cleanWord
      .replace(/\([^)]*\)/g, ' ')
      .replace(/（[^）]*）/g, ' ')
      .replace(/《[^》]*》/g, ' ')
      .replace(/\.\.\./g, ' ~ ')
      .replace(/…ing|\.{3}ing/g, ' ~ ')
      .replace(/〜|～/g, ' ~ ')
      .replace(/[+＋]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const rawTokens = simplified.split(/\s+/).filter(Boolean);
    const isSlot = (t: string) =>
      t === '~' ||
      t === 'a' ||
      t === 'b' ||
      t === 'c' ||
      t === 'do' ||
      t === 'doing' ||
      /^(?:s|v|o|sth|sb|n|adj)$/.test(t);

    // Strip leading/trailing placeholder tokens
    const meaningful = rawTokens.filter(t => !/^([~～…,，.。;；!?！？]+|a|b|do|doing|不可算名詞|複数形|比較級)$/i.test(t) || t === 'a' && rawTokens.indexOf(t) > 0 && rawTokens.length > 2 && rawTokens[rawTokens.indexOf(t) - 1] !== 'see' && rawTokens[rawTokens.indexOf(t) - 1] !== 'view' && rawTokens[rawTokens.indexOf(t) - 1] !== 'take' && rawTokens[rawTokens.indexOf(t) - 1] !== 'mistake' && rawTokens[rawTokens.indexOf(t) - 1] !== 'tell' && rawTokens[rawTokens.indexOf(t) - 1] !== 'distinguish' && rawTokens[rawTokens.indexOf(t) - 1] !== 'prefer' && rawTokens[rawTokens.indexOf(t) - 1] !== 'add' && rawTokens[rawTokens.indexOf(t) - 1] !== 'limit' && rawTokens[rawTokens.indexOf(t) - 1] !== 'adapt' && rawTokens[rawTokens.indexOf(t) - 1] !== 'cure' && rawTokens[rawTokens.indexOf(t) - 1] !== 'owe' && rawTokens[rawTokens.indexOf(t) - 1] !== 'pay' && rawTokens[rawTokens.indexOf(t) - 1] !== 'spend' && rawTokens[rawTokens.indexOf(t) - 1] !== 'turn' && rawTokens[rawTokens.indexOf(t) - 1] !== 'attribute' && rawTokens[rawTokens.indexOf(t) - 1] !== 'remind' && rawTokens[rawTokens.indexOf(t) - 1] !== 'relieve' && rawTokens[rawTokens.indexOf(t) - 1] !== 'inform' && rawTokens[rawTokens.indexOf(t) - 1] !== 'accuse' && rawTokens[rawTokens.indexOf(t) - 1] !== 'confine' && rawTokens[rawTokens.indexOf(t) - 1] !== 'bar' && rawTokens[rawTokens.indexOf(t) - 1] !== 'impose' && rawTokens[rawTokens.indexOf(t) - 1] !== 'present' && rawTokens[rawTokens.indexOf(t) - 1] !== 'show' && rawTokens[rawTokens.indexOf(t) - 1] !== 'strike' && rawTokens[rawTokens.indexOf(t) - 1] !== 'give' && rawTokens[rawTokens.indexOf(t) - 1] !== 'transform' && rawTokens[rawTokens.indexOf(t) - 1] !== 'exposed');

    // Pattern 1: split on A / B / ~ placeholder slots to allow up to a few words in between
    const partsWithGaps: string[] = [];
    for (let i = 0; i < rawTokens.length; i++) {
      const t = rawTokens[i];
      if (t === '~' || t === '…' || t === '...') {
        if (partsWithGaps.length > 0 && i < rawTokens.length - 1) {
          partsWithGaps.push('(?:\\s+\\S+){0,4}');
        }
        continue;
      }
      if ((t === 'a' || t === 'b') && i > 0 && rawTokens.length >= 3) {
        const prev = rawTokens[i - 1];
        if (
          prev !== 'in' &&
          prev !== 'for' &&
          prev !== 'at' &&
          prev !== 'on' &&
          prev !== 'make' &&
          prev !== 'take' &&
          prev !== 'have' &&
          prev !== 'give' &&
          prev !== 'quite' &&
          prev !== 'many' &&
          prev !== 'once' &&
          prev !== 'such' &&
          prev !== 'as' &&
          prev !== 'of' &&
          prev !== 'what' &&
          prev !== 'go' &&
          prev !== 'something'
        ) {
          if (partsWithGaps.length > 0 && i < rawTokens.length - 1) {
            partsWithGaps.push('(?:\\s+\\S+){1,4}');
          }
          continue;
        }
      }
      if (isSlot(t)) continue;
      if (partsWithGaps.length > 0 && !partsWithGaps[partsWithGaps.length - 1].startsWith('(?:\\s+')) {
        partsWithGaps.push('\\s+');
      } else if (partsWithGaps.length > 0) {
        partsWithGaps.push('\\s+');
      }
      partsWithGaps.push(tokenToRegexPart(t));
    }

    if (partsWithGaps.length >= 1) {
      const pattern = partsWithGaps.join('');
      try {
        const rx = new RegExp(`(?<![a-zA-Z])${pattern}(?![a-zA-Z])`, 'i');
        if (rx.test(cleanExample)) {
          return cleanExample.replace(rx, '______');
        }
      } catch {}
    }

    // Pattern 2: Try contiguous meaningful tokens (handles omitted optional slots)
    const coreTokens = meaningful.filter(t => /^[a-z']+$/i.test(t) && !/^(a|b|do|doing)$/i.test(t));
    if (coreTokens.length >= 2) {
      try {
        const flexible = coreTokens.map(tokenToRegexPart).join('(?:\\s+\\S+){0,3}\\s+');
        const rx = new RegExp(`\\b${flexible}\\b`, 'i');
        if (rx.test(cleanExample)) {
          return cleanExample.replace(rx, '______');
        }
      } catch {}
    }

    // Pattern 3: Match leading head phrase (first 2 words or first content verb)
    if (coreTokens.length >= 1) {
      const firstHead = coreTokens[0];
      const rx = new RegExp(`\\b${tokenToRegexPart(firstHead)}\\b`, 'i');
      if (rx.test(cleanExample)) {
        return cleanExample.replace(rx, '______');
      }
    }

    // Pattern 4: Fallback to syntax/idiom structural highlighter when contraction/clause patterns weren't blanked
    const highlighted = highlightSyntaxInExample(cleanExample, targetWord);
    if (highlighted !== cleanExample && highlighted.includes('**')) {
      return stripWordMarkup(highlighted.replace(/\*\*[^*]+\*\*/g, '______'));
    }

    return cleanExample;
  }

  // Single-word fallback: replace stem/word match case-insensitively
  const stem = cleanWord.length > 4 ? cleanWord.slice(0, cleanWord.length - 1) : cleanWord;
  const escaped = escapeRegExp(stem);
  const regex = new RegExp(`\\b${escaped}[a-z]*\\b`, 'gi');
  const replaced = cleanExample.replace(regex, '______');
  return replaced !== cleanExample ? replaced : cleanExample;
}

/**
 * Generates candidate normalized phrase variants from an idiom heading with
 * parenthesized options (e.g. "keep (bear) ~ in mind", "go on (with ~)",
 * "be bored with (of)", "at (one's) ease", "prior to ~").
 */
function expandIdiomVariants(rawPhrase: string): string[] {
  let s = stripWordMarkup(rawPhrase)
    .replace(/《[^》]*》/g, ' ')
    .replace(/（[^）]*）/g, ' ')
    .replace(/［[^］]*］/g, ' ')
    .replace(/\(=[^)]*\)/g, ' ')
    .replace(/~ing|～ing|〜ing|…ing|\.{3}ing|･+ing/gi, ' ~ ')
    .replace(/\.\.\.|…|･+/g, ' ~ ')
    .replace(/〜|～|~/g, ' ~ ')
    .replace(/[+＋]/g, ' ')
    .replace(/\([^)]*不可算名詞[^)]*\)|不可算名詞/g, ' ~ ')
    .replace(/比較級/g, ' ~ ')
    .replace(/[,，;；!?！？]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Keep a small set of expanded forms for common parenthesized alternations
  const variants = new Set<string>();

  // Helper: flatten nested parens to outer choices first
  const addWithParens = (str: string) => {
    const cleaned = str.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    variants.add(cleaned);
  };

  // Match "word1 (word2)" alternation OR optional "(...)"
  const parenRegex = /([a-zA-Z'~-]+)?\s*\(([^()]+)\)/;
  const expandRecursive = (str: string, depth = 0) => {
    if (depth > 3 || variants.size >= 24) {
      addWithParens(str.replace(/[()]/g, ' '));
      return;
    }
    const m = str.match(parenRegex);
    if (!m || m.index === undefined) {
      addWithParens(str.replace(/[()]/g, ' '));
      return;
    }
    const before = str.slice(0, m.index);
    const prevWord = m[1] || '';
    const inner = m[2].trim();
    const after = str.slice(m.index + m[0].length);

    // Semicolon inside parens means alternative tokens, e.g. "(toward(s); in)"
    const alts = inner.split(/[;/／]/).map(a => a.trim()).filter(Boolean);

    // 1. Keep previous word, drop optional parenthesized part
    expandRecursive(`${before} ${prevWord} ${after}`, depth + 1);

    // 2. Replace previous word with alternative (when prevWord exists & alt is a short phrase/preposition)
    if (prevWord) {
      for (const alt of alts) {
        expandRecursive(`${before} ${alt} ${after}`, depth + 1);
      }
      // 3. Also keep prevWord followed by alt (e.g. "go on (with ~)", "watch out (for ~)", "in contrast (to ~)")
      if (alts[0] && /^(?:with|for|to|of|on|in|from|about|by|at|into|as|that|it|a|an|one's|the)\b/i.test(alts[0])) {
        for (const alt of alts) {
          expandRecursive(`${before} ${prevWord} ${alt} ${after}`, depth + 1);
        }
      }
    } else {
      // Optional leading parenthesized group e.g. "(at) first hand", "(just) around the corner"
      for (const alt of alts) {
        expandRecursive(`${before} ${alt} ${after}`, depth + 1);
      }
    }
  };

  // Also split top-level slash alternatives like "do ~ harm / do harm to ~"
  if (s.includes(' / ')) {
    for (const part of s.split(' / ')) {
      expandRecursive(part.trim(), 0);
    }
  } else {
    expandRecursive(s);
  }

  // Also include simple stripped version (removing parens) and dropping optional parens completely
  addWithParens(s.replace(/\([^()]*\)/g, ' '));
  addWithParens(s.replace(/[()]/g, ' '));
  // Explicit variants for tricky patterns like "see little (much; nothing) of~" and "be convinced that~ (of ~)"
  const strippedSimple = s.replace(/\s+/g, ' ');
  if (/\b(?:little|impact|that)\s*~?\s*\(/.test(strippedSimple)) {
    const m2 = strippedSimple.match(/(\S+)\s*\(([^()]+)\)/);
    if (m2) {
      for (const alt of m2[2].split(/[;/／]/).map(a => a.trim()).filter(Boolean)) {
        addWithParens(strippedSimple.replace(m2[0], ` ${alt} `));
      }
    }
  }
  if (/^(?:be\s+)?convinced\b/i.test(strippedSimple)) {
    addWithParens('convinced of ~');
    addWithParens('convinced that ~');
  }
  if (/^see little\b/i.test(strippedSimple)) {
    addWithParens('see much of ~');
    addWithParens('see nothing of ~');
  }

  // Add singular/plural tweaks like "eyes" / "eye"
  return Array.from(variants)
    .map(v => v.replace(/\s+/g, ' ').trim())
    .filter(v => v.length >= 2)
    .sort((a, b) => b.length - a.length);
}

const IDIOM_SLOT_SET = new Set(['~', 'sth', 'sb', 'wh-~', 'wh-', 'ing']);
const FIXED_ARTICLE_PREV = new Set([
  'in', 'for', 'at', 'on', 'of', 'by', 'as', 'from', 'into', 'with',
  'make', 'take', 'have', 'give', 'quite', 'many', 'once', 'such', 'what',
  'go', 'something', 'without', 'after', 'before', 'like', 'worth', 'not',
  'all', 'commit', 'find', 'play', 'keep', 'pay', 'put', 'get', 'set',
]);

/**
 * Automatically wraps matching English idiom segments inside an example sentence with `**...**`
 * so `RichBoldText` renders bold + highlight marker on the exact idiom expression.
 * Handles inflected verbs, one's/oneself, optional parenthesized variants, and A/B slots.
 * If the example already contains `**`, returns it unchanged to respect manual spreadsheet markup.
 */
export function highlightIdiomInExample(exampleEn: string, idiomPhrase: string): string {
  if (!exampleEn || !idiomPhrase) return exampleEn || '';
  if (exampleEn.includes('**')) return exampleEn;

  const cacheKey = `${idiomPhrase}\u0000${exampleEn}`;
  const cached = highlightIdiomCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const computed = computeHighlightIdiomInExample(exampleEn, idiomPhrase);
  return setBoundedCache(highlightIdiomCache, cacheKey, computed);
}

function computeHighlightIdiomInExample(exampleEn: string, idiomPhrase: string): string {
  const cleanExample = exampleEn;
  const variants = expandIdiomVariants(idiomPhrase);

  // Helper: wrap tokens in a match using fixed vs slot positions
  const buildIdiomRegexes = (
    variant: string
  ): Array<{ rx: RegExp; splitBySlot: boolean }> => {
    const tokens = variant.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];

    // Filter out pure trailing/leading placeholders
    const normalized: Array<{ kind: 'word' | 'gap'; value: string; maxGap?: number; minGap?: number }> = [];
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      const low = t.toLowerCase();

      if (IDIOM_SLOT_SET.has(low) || low === 'wh' || low === 'that' && i === tokens.length - 1 && tokens.length >= 3) {
        if (low === 'that' && i === tokens.length - 1) {
          normalized.push({ kind: 'word', value: 'that' });
        } else if (normalized.length > 0 && i < tokens.length - 1) {
          normalized.push({ kind: 'gap', value: '~', minGap: 0, maxGap: 4 });
        }
        continue;
      }

      if ((low === 'a' || low === 'b' || low === 'c') && tokens.length >= 2) {
        const prevLow = i > 0 ? tokens[i - 1].toLowerCase() : '';
        const hasBToken = tokens.some(tok => tok.toLowerCase() === 'b');
        const isPlaceholderAB =
          low === 'b' ||
          low === 'c' ||
          (low === 'a' && i === 0) ||
          (low === 'a' && hasBToken) ||
          (low === 'a' && !FIXED_ARTICLE_PREV.has(prevLow) && prevLow !== '~');

        if (isPlaceholderAB) {
          // If leading "A is exposed to B", drop leading placeholder
          if (normalized.length > 0 && i < tokens.length - 1) {
            normalized.push({ kind: 'gap', value: 'AB', minGap: 1, maxGap: 5 });
          }
          continue;
        }
      }

      if ((low === 'do' || low === 'doing') && i === tokens.length - 1 && tokens.length >= 3) {
        continue;
      }

      // Skip lone punctuation/non-ascii remnants
      if (!/[a-zA-Z]/.test(t)) continue;

      // Special token: "to" right before optional verb/infinitive stays as word
      normalized.push({ kind: 'word', value: t });
    }

    // Trim leading/trailing gaps
    while (normalized.length > 0 && normalized[0].kind === 'gap') normalized.shift();
    while (normalized.length > 0 && normalized[normalized.length - 1].kind === 'gap') normalized.pop();

    const wordTokens = normalized.filter(n => n.kind === 'word');
    if (wordTokens.length === 0) return [];

    // Avoid highlighting a single ultra-common word by itself (e.g. just "be" or "in")
    if (wordTokens.length === 1 && wordTokens[0].value.length <= 3) return [];

    const out: Array<{ rx: RegExp; splitBySlot: boolean }> = [];

    // Build capture-group regex so non-idiom slot words (like A/B in "see A as B") stay unbolded
    // while contiguous fixed idiom segments get bolded cleanly!
    const buildParts = (useCapture: boolean, allowInternalGaps: boolean) => {
      const parts: string[] = [];
      let currentGroup: string[] = [];

      const flushGroup = () => {
        if (currentGroup.length === 0) return;
        const inner = currentGroup.join('\\s+');
        parts.push(useCapture ? `(${inner})` : inner);
        currentGroup = [];
      };

      for (let i = 0; i < normalized.length; i++) {
        const seg = normalized[i];
        if (seg.kind === 'word') {
          const rxWord = tokenToRegexPart(seg.value);
          // For "be" followed by contracted form like "I'm" / "he's" / "we're"
          currentGroup.push(rxWord);
        } else if (seg.kind === 'gap') {
          if (useCapture) {
            flushGroup();
            const minG = seg.minGap ?? 0;
            const maxG = seg.maxGap ?? 4;
            parts.push(`((?:\\s+\\S+){${minG},${maxG}})\\s+`);
          } else if (allowInternalGaps) {
            const minG = seg.minGap ?? 0;
            const maxG = seg.maxGap ?? 4;
            currentGroup.push(`(?:\\S+\\s+){${minG},${maxG}}`);
          }
        }
      }
      flushGroup();

      // Join parts cleanly (avoid double \s+ around gap captures)
      let joined = '';
      for (let i = 0; i < parts.length; i++) {
        joined += parts[i];
      }
      return joined;
    };

    const hasGaps = normalized.some(n => n.kind === 'gap');
    if (hasGaps) {
      const pattern = buildParts(true, true);
      try {
        out.push({
          rx: new RegExp(`(?<![a-zA-Z])(?:${pattern})(?![a-zA-Z])`, 'i'),
          splitBySlot: true,
        });
      } catch {}
    } else {
      const pattern = normalized.map(n => tokenToRegexPart(n.value)).join('\\s+');
      try {
        out.push({
          rx: new RegExp(`(?<![a-zA-Z])(${pattern})(?![a-zA-Z])`, 'i'),
          splitBySlot: false,
        });
      } catch {}

      // Also allow 1-2 inserted modifier/object words (e.g. "be of GREAT use", "make A BIG mistake", "commit A SERIOUS error")
      if (wordTokens.length >= 2) {
        const alignedFlexGroups: string[] = [];
        for (let i = 0; i < wordTokens.length; i++) {
          const valLow = wordTokens[i].value.toLowerCase();
          alignedFlexGroups.push(
            valLow === 'a' || valLow === 'an'
              ? '(a|an|no|some|any)'
              : `(${tokenToRegexPart(wordTokens[i].value)})`
          );
          if (i < wordTokens.length - 1) {
            alignedFlexGroups.push('((?:\\s+\\S+){0,2})\\s+');
          }
        }
        try {
          out.push({
            rx: new RegExp(`(?<![a-zA-Z])${alignedFlexGroups.join('')}(?![a-zA-Z])`, 'i'),
            splitBySlot: true,
          });
        } catch {}
      }
    }

    return out;
  };

  // Pass 1: Strict exact/gap matches across all variants (best match first)
  for (const variant of variants) {
    const regexList = buildIdiomRegexes(variant);
    if (regexList.length === 0) continue;
    const first = regexList[0];
    const m = cleanExample.match(first.rx);
    if (m && m.index !== undefined) {
      if (!first.splitBySlot) {
        return (
          cleanExample.slice(0, m.index) +
          `**${m[0]}**` +
          cleanExample.slice(m.index + m[0].length)
        );
      }
      // Rebuild cleanly from m[0] preserving original whitespace and merging adjacent bold chunks
      let cursor = 0;
      let out = '';
      for (let g = 1; g < m.length; g++) {
        const seg = m[g];
        if (seg === undefined || seg === '') continue;
        const pos = m[0].indexOf(seg, cursor);
        if (pos === -1) {
          return (
            cleanExample.slice(0, m.index) +
            `**${m[0]}**` +
            cleanExample.slice(m.index + m[0].length)
          );
        }
        if (pos > cursor) out += m[0].slice(cursor, pos);
        out += g % 2 === 1 ? `**${seg}**` : seg;
        cursor = pos + seg.length;
      }
      if (cursor < m[0].length) out += m[0].slice(cursor);
      const merged = out.replace(/\*\*(\s+)\*\*/g, '$1');
      return (
        cleanExample.slice(0, m.index) +
        merged +
        cleanExample.slice(m.index + m[0].length)
      );
    }
  }

  // Pass 2: Flexible modifier match (handles "be of great use", "make a big mistake", "hand it down", etc.)
  for (const variant of variants) {
    const regexList = buildIdiomRegexes(variant);
    if (regexList.length < 2) continue;
    const flex = regexList[1];
    const m = cleanExample.match(flex.rx);
    if (m && m.index !== undefined) {
      let cursor = 0;
      let out = '';
      for (let g = 1; g < m.length; g++) {
        const seg = m[g];
        if (seg === undefined || seg === '') continue;
        const pos = m[0].indexOf(seg, cursor);
        if (pos === -1) {
          return (
            cleanExample.slice(0, m.index) +
            `**${m[0]}**` +
            cleanExample.slice(m.index + m[0].length)
          );
        }
        if (pos > cursor) out += m[0].slice(cursor, pos);
        out += g % 2 === 1 ? `**${seg}**` : seg;
        cursor = pos + seg.length;
      }
      if (cursor < m[0].length) out += m[0].slice(cursor);
      // Merge adjacent bold tags separated by a single space (e.g. "**be** **late** **for**" -> "**be late for**")
      const merged = out.replace(/\*\*(\s+)\*\*/g, '$1');
      return (
        cleanExample.slice(0, m.index) +
        merged +
        cleanExample.slice(m.index + m[0].length)
      );
    }
  }

  // Pass 3: Special handling for "by far / on the one hand ... on the other hand / ~ one thing, ... another"
  const lowIdiom = stripWordMarkup(idiomPhrase).toLowerCase();
  if (lowIdiom.includes('one thing') && lowIdiom.includes('another')) {
    return cleanExample.replace(/\b(one thing)\b/i, '**$1**').replace(/\b(another)\b/i, '**$1**');
  }
  if (lowIdiom.includes('on the other hand')) {
    return cleanExample
      .replace(/\b(on (?:the )?one hand)\b/i, '**$1**')
      .replace(/\b(on the other hand)\b/i, '**$1**');
  }
  if (lowIdiom.includes('no more than') || lowIdiom.includes('no less than')) {
    const rx = /\b(no (?:more|less) than)\b/i;
    if (rx.test(cleanExample)) return cleanExample.replace(rx, '**$1**');
  }
  if (lowIdiom.includes('what is more')) {
    const rx = /\b(what(?:\s+is|'s)\s+more)\b/i;
    if (rx.test(cleanExample)) return cleanExample.replace(rx, '**$1**');
  }

  // Pass 4: Drop leading "be " (handles contracted "I'm not", "he's", "we're" and noun-modifier uses)
  if (lowIdiom.startsWith('be ')) {
    const withoutBe = stripWordMarkup(idiomPhrase).replace(/^be\s+/i, '');
    const sub = highlightIdiomInExample(cleanExample, withoutBe);
    if (sub !== cleanExample) return sub;
  }

  // Pass 5: Try stripping trailing/leading preposition or matching core 2-word head
  const fallbackWords = variants[0]
    ?.split(/\s+/)
    .filter(t => /^[a-z']+$/i.test(t) && !IDIOM_SLOT_SET.has(t.toLowerCase()) && !/^(a|b|c|do|doing)$/i.test(t)) || [];
  if (fallbackWords.length >= 2) {
    // Try contiguous 2-word pairs from the idiom
    for (let i = 0; i < fallbackWords.length - 1; i++) {
      const pairRx = new RegExp(
        `(?<![a-zA-Z])(${tokenToRegexPart(fallbackWords[i])}\\s+${tokenToRegexPart(fallbackWords[i + 1])})(?![a-zA-Z])`,
        'i'
      );
      if (pairRx.test(cleanExample)) {
        return cleanExample.replace(pairRx, '**$1**');
      }
    }
  }

  return cleanExample;
}

function wrapRegexGroups(text: string, rx: RegExp): string | null {
  const m = text.match(rx);
  if (!m || m.index === undefined) return null;
  if (m.length <= 2) {
    const seg = m[1] ?? m[0];
    const start = m.index + (m[0].indexOf(seg) >= 0 ? m[0].indexOf(seg) : 0);
    return `${text.slice(0, start)}**${seg}**${text.slice(start + seg.length)}`;
  }
  let cursor = 0;
  let out = '';
  for (let g = 1; g < m.length; g++) {
    const seg = m[g];
    if (seg === undefined || seg === '') continue;
    const pos = m[0].indexOf(seg, cursor);
    if (pos === -1) {
      return `${text.slice(0, m.index)}**${m[0]}**${text.slice(m.index + m[0].length)}`;
    }
    if (pos > cursor) out += m[0].slice(cursor, pos);
    out += `**${seg}**`;
    cursor = pos + seg.length;
  }
  if (cursor < m[0].length) out += m[0].slice(cursor);
  const merged = out.replace(/\*\*(\s+)\*\*/g, '$1');
  return `${text.slice(0, m.index)}${merged}${text.slice(m.index + m[0].length)}`;
}

/**
 * Automatically wraps matching English syntax pattern segments inside an example sentence with `**...**`.
 * Handles structural placeholders (S, O, A, B, C, D, X, 比較級, 過去分詞, 形容詞, 名詞, 動詞, ~ing, to do)
 * as well as contractions and fixed expressions without corrupting word boundaries.
 */
export function highlightSyntaxInExample(exampleEn: string, syntaxPhrase: string): string {
  if (!exampleEn || !syntaxPhrase) return exampleEn || '';
  if (exampleEn.includes('**')) return exampleEn;

  const cacheKey = `${syntaxPhrase}\u0000${exampleEn}`;
  const cached = highlightSyntaxCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const computed = computeHighlightSyntaxInExample(exampleEn, syntaxPhrase);
  return setBoundedCache(highlightSyntaxCache, cacheKey, computed);
}

function computeHighlightSyntaxInExample(exampleEn: string, syntaxPhrase: string): string {
  const s = exampleEn;
  const raw = stripWordMarkup(syntaxPhrase).trim();
  const low = raw.toLowerCase().replace(/\s+/g, ' ');

  // Helper to apply first matching regex from an ordered list
  const tryPatterns = (patterns: RegExp[]): string | null => {
    for (const rx of patterns) {
      const res = wrapRegexGroups(s, rx);
      if (res) return res;
    }
    return null;
  };

  // 1. Specific comma/punctuation clauses
  if (/^~\s*,\s*when\s*~$/i.test(low)) {
    const res = s.replace(/(,\s*when)\b/i, '**$1**');
    if (res !== s) return res;
  }
  if (/^~\s*,\s*where\s*~$/i.test(low)) {
    const res = s.replace(/(,\s*where)\b/i, '**$1**');
    if (res !== s) return res;
  }
  if (/^~\s*where\s*~$/i.test(low)) {
    const res = s.replace(/\b(where)\b/i, '**$1**');
    if (res !== s) return res;
  }
  if (/^~\s*,\s*which\s*~$/i.test(low)) {
    const res = s.replace(/(,\s*which)\b/i, '**$1**');
    if (res !== s) return res;
  }
  if (/^~\s*,\s*so\s+that$/i.test(low)) {
    const res = s.replace(/(,\s*so that)\b/i, '**$1**');
    if (res !== s) return res;
  }

  // 2. Specific structural rules covering Japanese grammar placeholders & S/O/A/B slots
  const structuredMatchers: Array<[RegExp, RegExp[]]> = [
    [/^not possibly$/, [/\b((?:can|could|will|would|may|might|do|does|did|should)(?:not|'t|\s+not)|not)\s+(possibly)\b/i]],
    [/^not ~ in the least$/, [/\b(not)\b(?:\s+\S+){1,3}\s+\b(in the least)\b/i, /\b(in the least)\b/i]],
    [/^not ~ either$/, [/\b(\S+(?:n't|\s+not))\b.+\b(either)\b/i]],
    [/^not all ~$/, [/\b(not all)\b/i]],
    [/^not necessarily$/, [/\b(not necessarily)\b/i]],
    [/^not always$/, [/\b(not always)\b/i]],
    [/^would rather ~ than ~$/, [/\b(would rather)\b.+\b(than)\b/i]],
    [/^might as well ~ as ~$/, [/\b(might as well)\b.+\b(as)\b/i]],
    [/^may as well do$/, [/\b(may as well)\b/i]],
    [/^may well do$/, [/\b(may well)\b/i]],
    [/^had better do$/, [/\b(had better(?:\s+not)?)\b/i, /('d better(?:\s+not)?)\b/i]],
    [/^if s were to do$/, [/\b(if)\b\s+(?:\S+\s+){1,4}?(were to)\b/i]],
    [/^if s should ~$/, [/\b(if)\b\s+(?:\S+\s+){1,4}?(should)\b/i]],
    [/^were it not.*for ~$/, [/\b(were it not for|had it not been for)\b/i]],
    [/^if it were not.*for ~$/, [/\b(if it were not for|if it had not been for)\b/i]],
    [/^if s had 過去分詞,\s*s would have 過去分詞$/, [/\b(if)\b\s+\S+\s+(had\s+[a-z']+)\b.+\b(would have\s+[a-z']+)\b/i]],
    [/^to one's \+ 感情を表す名詞$/, [/\b(to (?:my|your|his|her|its|our|their|[a-z]+'s)\s+(?:great\s+|much\s+)?[a-z]+)\b/i]],
    [/^be s ~ \(or ~\)$/, [/^\s*(be)\b\s+\S+(?:\s+\S+){0,2}\s+\b(or)\b/i]],
    [/^too ~ \(for a\) to do$/, [/\b(too)\b\s+[a-z-]+\s+(?:\bfor\s+\S+\s+)?(to\s+[a-z']+)\b/i]],
    [/^~\s*enough to do$/, [/\b([a-z-]+\s+enough to\s+[a-z']+)\b/i]],
    [/^so ~ that ~$/, [/\b(so)\b\s+[a-z-]+\s+\b(that)\b/i]],
    [/^such.*形容詞 \+ 名詞 \+ that ~$/, [/\b(such)\b\s+(?:an?\s+)?[a-z-]+\s+[a-z-]+\s+\b(that)\b/i]],
    [/^so that s will \(can; may\) ~$/, [/\b(so that)\b\s+\S+\s+\b(will|can|may|would|could|might)\b/i]],
    [/^in order that s may \(can; will\)$/, [/\b(in order that)\b\s+\S+\s+\b(may|might|can|could|will|would)\b/i]],
    [/^lest s \(should\) ~$/, [/\b(lest)\b\s+\S+\s+(should\s+)?/i]],
    [/^no matter how \(s\) may ~$/, [/\b(no matter how)\b.+\b(may)\b/i, /\b(no matter how)\b/i]],
    [/^no matter what \(may\) ~$/, [/\b(no matter what)\b/i]],
    [/^whatever \(may\) ~$/, [/\b(whatever)\b/i]],
    [/^s wish ~$/, [/\b(wish(?:es|ed)?)\b/i]],
    [/^x times as ~ as ~$/, [/\b((?:twice|half|[a-z0-9-]+\s+times)\s+as)\b\s+[a-z-]+\s+\b(as)\b/i]],
    [/^the 比較級 ~,\s*the 比較級 ~$/, [/\b(the\s+(?:more|less|better|worse|[a-z]+er))\b[^,]*,\s*\b(the\s+(?:more|less|better|worse|[a-z]+er))\b/i]],
    [/^比較級 and 比較級$/, [/\b((?:more and more|less and less|better and better|worse and worse|[a-z]+er and [a-z]+er))\b/i]],
    [/^比較級 \+ than any other ~$/, [/\b((?:more\s+[a-z]+|less\s+[a-z]+|better|worse|[a-z]+er)\s+than any other)\b/i]],
    [/^that \(those\) of ~$/, [/\b((?:that|those) of)\b/i]],
    [/^as ~ as one can$/, [/\b(as)\b\s+[a-z-]+\s+\b(as)\b\s+\S+\s+\b(can|could)\b/i]],
    [/^as ~ as possible$/, [/\b(as)\b\s+[a-z-]+(?:\s+[a-z-]+)?\s+\b(as possible)\b/i]],
    [/^as ~as \+ 数詞$/, [/\b(as)\b\s+[a-z-]+\s+\b(as\s+(?:[a-z0-9-]+))\b/i]],
    [/^as ~ as any$/, [/\b(as)\b\s+[a-z-]+\s+\b(as any)\b/i]],
    [/^as ~ as ever$/, [/\b(as)\b\s+[a-z-]+\s+\b(as ever)\b/i]],
    [/^nothing is as \(so\) ~ as a$/, [/\b(nothing (?:is|was)\s+(?:as|so))\b\s+[a-z-]+\s+\b(as)\b/i]],
    [/^a is not any more ~ than b is ~$/, [/\b(is not|are not)\b.+\b(any more)\b.+\b(than)\b.+\b(is|are)\b/i, /\b(not)\b.+\b(any more than)\b/i]],
    [/^a is no less ~ than b is \( ~\)$/, [/\b(is no less|are no less)\b.+\b(than)\b.+\b(is|are)\b/i]],
    [/^a is to b what c is to d$/, [/\b(is to)\b.+\b(what)\b.+\b(is to)\b/i]],
    [/^a as well as b$/, [/\b(as well as)\b/i]],
    [/^both a and b$/, [/\b(both)\b\s+(?:\S+\s+){1,3}?\b(and)\b/i]],
    [/^either a or b$/, [/\b(either)\b\s+(?:\S+\s+){1,3}?\b(or)\b/i]],
    [/^neither a nor b$/, [/\b(neither)\b\s+(?:\S+\s+){1,3}?\b(nor)\b/i]],
    [/^not only a but \(also\) b$/, [/\b(not only)\b.+\b(but(?:\s+also)?)\b/i]],
    [/^not a but b$/, [/\b(not)\b\s+(?:\S+\s+){1,3}?\b(but)\b/i]],
    [/^not so much a as b$/, [/\b(not so much)\b.+\b(as)\b/i]],
    [/^none the 比較級 because ~$/, [/\b(none the (?:more|less|better|worse|[a-z]+er)\s+because)\b/i]],
    [/^it costs s ~ \(金額\) to do$/, [/\b(it costs?)\b.+\b(to\s+[a-z']+)\b/i]],
    [/^it takes 時間 for 人 to do$/, [/\b(it takes?)\b.+\b(for)\b.+\b(to\s+[a-z']+)\b/i]],
    [/^it is \(about\) time \(that\) ~$/, [/\b((?:it is|it's)\s+(?:about\s+|high\s+)?time(?:\s+that)?)\b/i]],
    [/^it occurs \(to 人\) that ~$/, [/\b(it occurs? to|it occurred to)\b.+\b(that)\b/i]],
    [/^it appears \(to ~\) that ~$/, [/\b(it appears?(?:\s+to\s+\S+)?\s+that)\b/i]],
    [/^it doesn't matter whether ~$/, [/\b(it (?:doesn't|does not) matter whether)\b/i]],
    [/^it won't be long before ~$/, [/\b(it (?:won't|will not) be long before)\b/i]],
    [/^it is wh- ~$/, [/\b((?:it is|it's)\s+(?:not\s+)?[a-z-]+)\s+\b(who|what|which|when|where|why|how|whether)\b/i]],
    [/^it is not until ~ that ~$/, [/\b(it (?:is|was) not until)\b.+\b(that)\b/i]],
    [/^it is ~ for o to do$/, [/\b((?:it is|it's)\s+[a-z-]+\s+for)\b\s+\S+\s+\b(to\s+[a-z']+)\b/i]],
    [/^it is ~ that ~$/, [/\b((?:it is|it's)\s+[a-z-]+)\s+\b(that)\b/i]],
    [/^who is it that ~\?$/, [/\b(who (?:is|was) it that)\b/i]],
    [/^that \(this\) is why ~$/, [/\b((?:that|this)(?:\s+is|'s)\s+why)\b/i]],
    [/^intended to have \+ 過去分詞$/, [/\b(intended to have\s+[a-z']+)\b/i]],
    [/^must have \+ 過去分詞$/, [/\b(must have\s+[a-z']+)\b/i]],
    [/^should have \+ 過去分詞$/, [/\b(should have\s+[a-z']+)\b/i]],
    [/^ought to have \+ 過去分詞$/, [/\b(ought to have\s+[a-z']+)\b/i]],
    [/^need not have \+ 過去分詞$/, [/\b(need not have\s+[a-z']+)\b/i]],
    [/^may have \+ 過去分詞$/, [/\b(may have\s+[a-z']+)\b/i]],
    [/^will have \+ 過去分詞$/, [/\b(will have\s+[a-z']+)\b/i]],
    [/^be said to have \+ 過去分詞$/, [/\b((?:is|are|was|were) said to have\s+[a-z']+)\b/i]],
    [/^be being \+ 過去分詞$/, [/\b((?:is|are|was|were) being\s+[a-z']+)\b/i]],
    [/^will be ~ing$/, [/\b(will be\s+[a-z']+ing)\b/i]],
    [/^having \+ 過去分詞$/, [/\b(having\s+[a-z']+)\b/i]],
    [/^not ~ing$/, [/\b(not\s+[a-z']+ing)\b/i]],
    [/^動詞 \+ 過去分詞$/, [/\b(sat|stood|lay|lived|died|came|returned)\s+([a-z']+ed|[a-z']+en|born|surrounded|seated|dressed)\b/i]],
    [/^watch \+ o \+ ~ing$/, [/\b(watch(?:ed|es|ing)?)\b\s+(?:\S+\s+){1,3}?\b([a-z']+ing)\b/i]],
    [/^see o ~ing$/, [/\b((?:see|sees|saw|seen))\b\s+(?:\S+\s+){1,3}?\b([a-z']+ing)\b/i]],
    [/^have \+ o \+ 原形$/, [/\b((?:have|has|had))\b\s+\S+\s+\b([a-z']+)\b/i]],
    [/^get o to do$/, [/\b((?:get|gets|got))\b\s+\S+\s+\b(to\s+[a-z']+)\b/i]],
    [/^let o do$/, [/\b(let)\b\s+\S+\s+\b([a-z']+)\b/i]],
    [/^cause o to do$/, [/\b(cause(?:s|d)?)\b\s+(?:\S+\s+){1,3}?\b(to\s+[a-z']+)\b/i]],
    [/^enable o to do$/, [/\b(enable(?:s|d)?)\b\s+(?:\S+\s+){1,2}?\b(to\s+[a-z']+)\b/i]],
    [/^help o \(to\) do$/, [/\b(help(?:s|ed)?)\b\s+(?:\S+\s+){1,3}?\b((?:to\s+)?[a-z']+)\b/i]],
    [/^what ~ for\?$/, [/\b(what)\b.+\b(for)\?/i]],
    [/^what is s like\?$/, [/\b(what is)\b.+\b(like)\b/i]],
    [/^what \+ 名詞$/, [/\b(what\s+[a-z']+)(?=\s+[a-z']+\s+(?:have|has|had|do|can))/i, /\b(what\s+[a-z']+)\b/i]],
    [/^what is worse$/, [/\b(what (?:is|was) worse)\b/i]],
    [/^what with a and \(what with\) b$/, [/\b(what with)\b\s+\S+\s+\b(and)\b/i]],
    [/^do \+ 動詞$/, [/\b(do|does|did)\s+(be|[a-z']+)\b/i]],
    [/^never without ~ing$/, [/\b(never)\b.+\b(without\s+[a-z']+ing)\b/i]],
    [/^if ~ at all$/, [/\b(if)\b.+\b(at all)\b/i]],
    [/^~ \(名詞\) \+ that ~$/, [/\b((?:news|fact|rumor|idea|hope|belief|thought|possibility|chance)\s+that)\b/i]],
    [/^~ of ~$/, [/\b(hope of)\s+\S+\s+\b([a-z']+ing)\b/i, /\b((?:hope|idea|news|thought|possibility) of)\b/i]],
    [/^need \(want\) ~ing$/, [/\b((?:need|needs|needed|want|wants|wanted)\s+[a-z']+ing)\b/i]],
    [/^no sooner ~ than ~$/, [/\b(no sooner)\b.+\b(than)\b/i]],
    [/^hardly ~ when \(before\) ~$/, [/\b(hardly|scarcely)\b.+\b(when|before)\b/i]],
    [/^the \+ 形容詞$/, [/\b(the\s+(?:sick|old|rich|poor|young|blind|deaf|dead|injured|unemployed))\b/i]],
    [/^live a life$/, [/\b((?:live|lives|lived)\s+a(?:\s+[a-z-]+)?\s+life)\b/i]],
    [/^one ~,\s*another ~$/, [/\b(one)\b.+\b(another)\b/i]],
    [/^one,\s*the other$/, [/\b(one)\b.+\b(the other)\b/i]],
    [/^most \(one ; all ; some\) of wh-$/, [/\b((?:most|one|all|some|many|several|none|each|both|neither)\s+of\s+(?:which|whom|whose))\b/i]],
    [/^形容詞 \+ as s is$/, [/^\s*([a-z-]+\s+as\s+\S+\s+(?:is|am|are|was|were))\b/i]],
    [/^the last \( ~\) to do$/, [/\b(the last)\b(?:\s+\S+)?\s+\b(to\s+[a-z']+)\b/i]],
    [/^with \+ o \+ 前置詞句$/, [/\b(with)\b\s+(?:\S+\s+){1,3}?\b((?:in|on|under|behind|at)\s+(?:his|her|my|your|their|its|the)\s+[a-z']+)\b/i]],
    [/^upon\(on\) \+ 名詞$/, [/\b((?:upon|on)\s+(?:request|arrival|hearing|reflection|second thought|duty|[a-z]+))\b/i]],
    [/^when \(while\) ~$/, [/\b((?:when|while)\s+(?:in|on|at|young|small|tired|asleep|[a-z]+ed|[a-z]+ing)\b)/i]],
    [/^in ~ing$/, [/\b(in\s+[a-z']+ing)\b/i]],
    [/^in ~$/, [/\b(in\s+a\s+few\s+[a-z']+|in\s+\d+\s+[a-z']+|in\s+time)\b/i]],
    [/^on ~$/, [/\b(on\s+(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?:\s+(?:morning|afternoon|evening|night))?)\b/i]],
    [/^hold a by the b$/, [/\b(hold|holds|held)\b\s+\S+\s+\b(by the\s+[a-z']+)\b/i]],
    [/^look in the eye \(face\)$/, [/\b(look|looks|looked|looking)\b\s+\S+\s+\b(in the (?:eye|eyes|face))\b/i]],
    [/^cannot \(can't\) help ~ing$/, [/\b((?:can't|cannot|couldn't|could not)\s+help\s+[a-z']+ing)\b/i]],
    [/^cannot help but do$/, [/\b((?:can't|cannot|couldn't|could not)\s+help but\s+[a-z']+)\b/i]],
    [/^be on the verge \(point\) of ~ing$/, [/\b((?:is|are|was|were)\s+on the (?:verge|point) of\s+[a-z']+ing)\b/i]],
    [/^what do you say to ~ing\?$/, [/\b(what do you say to\s+[a-z']+ing)\b/i]],
    [/^there is no ~ing$/, [/\b(there (?:is|was) no\s+[a-z']+ing)\b/i]],
    [/^feel like ~ing$/, [/\b(feel(?:s)?\s+like\s+[a-z']+ing)\b/i]],
    [/^try ~ing$/, [/\b((?:try|tries|tried|trying)\s+[a-z']+ing)\b/i]],
    [/^regret ~ing$/, [/\b((?:regret|regrets|regretted)\s+[a-z']+ing)\b/i]],
    [/^forget ~ing$/, [/\b((?:forget|forgets|forgot|forgotten)\s+[a-z']+ing)\b/i]],
    [/^on ~ing$/, [/\b(on\s+[a-z']+ing)\b/i]],
    [/^as\(so\)long as ~$/, [/\b((?:as|so)\s*long as)\b/i]],
    [/^it is no use \(good\) ~ing$/, [/\b((?:it is|it's) no (?:use|good)\s+[a-z']+ing)\b/i]],
    [/^be worth ~ing$/, [/\b((?:is|are|was|were)\s+worth\s+[a-z']+ing)\b/i]],
    [/^be busy ~ing\(with ~\)$/, [/\b((?:is|are|was|were)\s+busy\s+(?:[a-z']+ing|with))\b/i]],
    [/^it follows that ~$/, [/\b(it (?:follows|doesn't follow|does not follow) that)\b/i]],
    [/^by ~$/, [/\b(by\s+(?:seven|eight|nine|ten|\d+|next\s+\S+|then|the end|tomorrow|noon|[a-z0-9:]+))\b/i]],
    [/^cannot do too ~$/, [/\b((?:can't|cannot|couldn't|could not)\s+[a-z']+\s+too)\b/i]],
  ];

  for (const [keyRx, patterns] of structuredMatchers) {
    if (keyRx.test(low)) {
      const matched = tryPatterns(patterns);
      if (matched) return matched;
    }
  }

  // 3. Fallback to generic idiom/phrase matcher (with common contraction expansion support)
  const idiomPass = computeHighlightIdiomInExample(s, raw);
  if (idiomPass !== s) return idiomPass;

  // Retry after expanding leading contracted "It's" / "can't" if present in example
  if (/\b(?:it's|that's|this's)\b/i.test(s)) {
    const itRes = s.replace(/\b((?:it|that|this)'s)\b/i, '**$1**');
    if (itRes !== s) return itRes;
  }

  return s;
}


