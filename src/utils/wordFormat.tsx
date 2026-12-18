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

/**
 * Builds a clean blanked-out English example sentence for Context Quiz mode.
 */
export function buildBlankedExample(exampleEn: string, targetWord: string): string {
  const cleanExample = stripWordMarkup(exampleEn);
  const cleanWord = stripWordMarkup(targetWord).toLowerCase();
  if (!cleanExample) return '';

  // Replace bolded section if present in raw example
  if (exampleEn.includes('**')) {
    return stripWordMarkup(exampleEn.replace(/\*\*[^*]+\*\*/g, '______'));
  }

  // Fallback: replace stem/word match case-insensitively
  const stem = cleanWord.length > 4 ? cleanWord.slice(0, cleanWord.length - 1) : cleanWord;
  const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}[a-z]*\\b`, 'gi');
  const replaced = cleanExample.replace(regex, '______');
  return replaced !== cleanExample ? replaced : cleanExample;
}
