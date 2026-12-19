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
  return grouped;
}

/**
 * Removes `**` bold markers, balanced `#...#` italic markers, and `\` separators for plain-text search, TTS, or quiz options.
 */
export function stripWordMarkup(raw?: string): string {
  if (!raw) return '';
  const joined = parseRichMarkupTokens(raw.replace(/\\/g, ' '))
    .map(t => t.text)
    .join('');
  return joined
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pairs meaning segments (split by `\`) with matching example & example_jp segments
 * by circled number (①, ②, ③...) or index alignment.
 */
export function parseWordEntries(item: Pick<WordItem, 'meaning' | 'example' | 'exampleJp'>): WordMeaningEntry[] {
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
    return [
      {
        index: 0,
        circledNum: null,
        posTag: null,
        meaningText: stripWordMarkup(item.meaning) || '（意味なし）',
        exampleEn: exampleParts[0] || null,
        exampleJp: exampleJpParts[0] || null,
      },
    ];
  }

  return meaningParts.map((seg, idx) => {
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
}> = ({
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
};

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
  const stem = low.length > 4 && low.endsWith('e') ? low.slice(0, -1) : low;
  if (/^[a-z]+$/.test(stem) && stem.length >= 2) {
    return `${escapeRegExp(stem)}(?:s|es|ed|d|ing|ies|ied)?`;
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

  // Multi-word idiom blanking (contains spaces or placeholders like ~ / …)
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

    return cleanExample;
  }

  // Single-word fallback: replace stem/word match case-insensitively
  const stem = cleanWord.length > 4 ? cleanWord.slice(0, cleanWord.length - 1) : cleanWord;
  const escaped = escapeRegExp(stem);
  const regex = new RegExp(`\\b${escaped}[a-z]*\\b`, 'gi');
  const replaced = cleanExample.replace(regex, '______');
  return replaced !== cleanExample ? replaced : cleanExample;
}
