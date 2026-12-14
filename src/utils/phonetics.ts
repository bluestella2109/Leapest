import { WordItem } from '../types';
import { LEAP_PHONETICS } from '../data/leapPhonetics';
import { stripWordMarkup } from './wordFormat';

function normalizeLookupKey(raw: string): string {
  return stripWordMarkup(raw)
    .trim()
    .toLowerCase()
    .replace(/[～~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function lookupSingleToken(token: string): string | null {
  const clean = token.toLowerCase().replace(/[^a-z']/g, '');
  if (!clean) return null;
  if (LEAP_PHONETICS[clean]) {
    return LEAP_PHONETICS[clean].replace(/^\/|\/$/g, '');
  }

  // Try basic inflection stems against LEAP_PHONETICS
  const candidates: Array<{ stem: string; suffixIpa: string }> = [];
  if (clean.endsWith('ies') && clean.length > 4) {
    candidates.push({ stem: clean.slice(0, -3) + 'y', suffixIpa: 'z' });
  }
  if (clean.endsWith('es') && clean.length > 3) {
    candidates.push({ stem: clean.slice(0, -2), suffixIpa: 'ɪz' });
    candidates.push({ stem: clean.slice(0, -1), suffixIpa: 'z' });
  }
  if (clean.endsWith('s') && clean.length > 2) {
    candidates.push({ stem: clean.slice(0, -1), suffixIpa: 's' });
  }
  if (clean.endsWith('ed') && clean.length > 3) {
    candidates.push({ stem: clean.slice(0, -2), suffixIpa: 'd' });
    candidates.push({ stem: clean.slice(0, -1), suffixIpa: 'd' });
  }
  if (clean.endsWith('ing') && clean.length > 4) {
    candidates.push({ stem: clean.slice(0, -3), suffixIpa: 'ɪŋ' });
    candidates.push({ stem: clean.slice(0, -3) + 'e', suffixIpa: 'ɪŋ' });
  }
  if (clean.endsWith('ly') && clean.length > 3) {
    candidates.push({ stem: clean.slice(0, -2), suffixIpa: 'li' });
  }

  for (const c of candidates) {
    if (LEAP_PHONETICS[c.stem]) {
      return LEAP_PHONETICS[c.stem].replace(/^\/|\/$/g, '') + c.suffixIpa;
    }
  }
  return null;
}

/**
 * Deterministic orthographic-to-IPA fallback for custom/newly-synced English words
 * not yet present in LEAP_PHONETICS.
 */
function fallbackWordToIpa(token: string): string {
  let w = token.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return '';

  const rules: Array<[RegExp, string]> = [
    [/tion$/g, 'ʃən'],
    [/sion$/g, 'ʒən'],
    [/tious$/g, 'ʃəs'],
    [/cious$/g, 'ʃəs'],
    [/ous$/g, 'əs'],
    [/ment$/g, 'mənt'],
    [/ness$/g, 'nəs'],
    [/able$/g, 'əbəl'],
    [/ible$/g, 'əbəl'],
    [/ough/g, 'oʊ'],
    [/augh/g, 'ɔː'],
    [/eigh/g, 'eɪ'],
    [/igh/g, 'aɪ'],
    [/tch/g, 'tʃ'],
    [/sh/g, 'ʃ'],
    [/ch/g, 'tʃ'],
    [/th/g, 'θ'],
    [/ph/g, 'f'],
    [/wh/g, 'w'],
    [/qu/g, 'kw'],
    [/ng/g, 'ŋ'],
    [/ck/g, 'k'],
    [/ee/g, 'iː'],
    [/ea/g, 'iː'],
    [/oo/g, 'uː'],
    [/ai/g, 'eɪ'],
    [/ay/g, 'eɪ'],
    [/oi/g, 'ɔɪ'],
    [/oy/g, 'ɔɪ'],
    [/ou/g, 'aʊ'],
    [/ow/g, 'aʊ'],
    [/au/g, 'ɔː'],
    [/aw/g, 'ɔː'],
    [/ar/g, 'ɑːr'],
    [/er/g, 'ər'],
    [/ir/g, 'ɜːr'],
    [/or/g, 'ɔːr'],
    [/ur/g, 'ɜːr'],
    [/c(?=[eiy])/g, 's'],
    [/c/g, 'k'],
    [/g(?=[eiy])/g, 'dʒ'],
    [/g/g, 'ɡ'],
    [/j/g, 'dʒ'],
    [/x/g, 'ks'],
    [/y$/g, 'i'],
    [/y/g, 'j'],
    [/a/g, 'æ'],
    [/e/g, 'ɛ'],
    [/i/g, 'ɪ'],
    [/o/g, 'ɑː'],
    [/u/g, 'ʌ'],
  ];

  // Silent final -e (unless very short)
  if (w.length > 3 && w.endsWith('e') && !w.endsWith('ee') && !w.endsWith('le')) {
    w = w.slice(0, -1);
  }

  let out = w;
  for (const [pattern, rep] of rules) {
    out = out.replace(pattern, rep);
  }
  return out;
}

/**
 * Returns authentic IPA phonetic transcription for every WordItem or English word string.
 */
export function getWordPhonetic(
  itemOrWord: Pick<WordItem, 'word' | 'phonetic'> | string | null | undefined
): string {
  if (!itemOrWord) return '';
  if (typeof itemOrWord !== 'string' && itemOrWord.phonetic && itemOrWord.phonetic.trim()) {
    const p = itemOrWord.phonetic.trim();
    return p.startsWith('/') ? p : `/${p}/`;
  }

  const rawWord = typeof itemOrWord === 'string' ? itemOrWord : itemOrWord.word;
  const exactKey = rawWord.trim().toLowerCase();
  if (LEAP_PHONETICS[exactKey]) {
    return LEAP_PHONETICS[exactKey];
  }

  const normalized = normalizeLookupKey(rawWord);
  if (LEAP_PHONETICS[normalized]) {
    return LEAP_PHONETICS[normalized];
  }

  // Handle optional parentheses like afterward(s)
  const noParens = normalized.replace(/\([^)]*\)/g, '');
  if (LEAP_PHONETICS[noParens]) {
    return LEAP_PHONETICS[noParens];
  }

  // Multi-word / hyphenated compound fallback
  const parts = normalized.split(/[\s-]+/).filter(Boolean);
  if (parts.length === 0) return '';

  const converted = parts
    .map(p => lookupSingleToken(p) || fallbackWordToIpa(p))
    .filter(Boolean)
    .join(' ');

  return converted ? `/${converted}/` : '';
}
