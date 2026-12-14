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

/**
 * Removes `**` bold markers and `\` separators for plain-text search, TTS, or quiz options.
 */
export function stripWordMarkup(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/\\/g, ' ')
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
 * Renders `**bold**` segments cleanly in React while stripping any stray backslashes.
 */
export const RichBoldText: React.FC<{
  text: string;
  boldClassName?: string;
  className?: string;
}> = ({
  text,
  boldClassName = 'font-extrabold text-purple-700 dark:text-purple-300 bg-purple-100/80 dark:bg-purple-500/20 px-0.5 rounded',
  className,
}) => {
  const clean = text.replace(/\\/g, '');
  const parts = clean.split(/(\*\*[^*]+\*\*)/g);

  return (
    <span className={className}>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={i} className={boldClassName}>
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={i}>{part}</React.Fragment>;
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
    return exampleEn
      .replace(/\\/g, '')
      .replace(/\*\*[^*]+\*\*/g, '______');
  }

  // Fallback: replace stem/word match case-insensitively
  const stem = cleanWord.length > 4 ? cleanWord.slice(0, cleanWord.length - 1) : cleanWord;
  const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}[a-z]*\\b`, 'gi');
  const replaced = cleanExample.replace(regex, '______');
  return replaced !== cleanExample ? replaced : cleanExample;
}
