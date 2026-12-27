export type SvocmRole = 'S' | 'V' | 'O' | 'C' | 'M' | 'Conj';

export interface SvocmSegment {
  text: string;
  role: SvocmRole;
  /** Optional custom role label such as S', V₁', O'', etc. */
  roleLabel?: string;
  /** Optional concise Japanese clause/phrase annotation shown under the role tag */
  sub?: string;
  /** Optional nested clause/phrase breakdown when this segment itself contains a clause */
  children?: SvocmSegment[];
}

export interface TextbookSentence {
  id: string;
  en: string;
  jp: string;
  slashEn?: string;
  note?: string;
  svocm?: SvocmSegment[];
  svocmPattern?: string;
  svocmNote?: string;
}

export interface TextbookParagraph {
  id: string;
  heading?: string;
  sentences: TextbookSentence[];
}

export interface TextbookNewWord {
  word: string;
  meaning?: string;
  pos?: string;
  phonetic?: string;
  note?: string;
}

export interface TextbookLesson {
  id: string;
  title: string;
  unit?: string;
  source?: string;
  paragraphs: TextbookParagraph[];
  newWords: TextbookNewWord[];
  customMarkers: string[]; // lowercased words user manually highlighted
  completedSentenceIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface TextbookReaderPrefs {
  showJp: boolean;
  showMarkers: boolean;
  showDeckLinks: boolean;
  showSlash: boolean;
  showSvocm: boolean;
  clozeMode: boolean;
  focusMode: boolean;
  speakJpAfterEn: boolean;
  shadowingMode: boolean;
  repeatOne: boolean;
  fontScale: 'sm' | 'md' | 'lg';
}

export const DEFAULT_TEXTBOOK_PREFS: TextbookReaderPrefs = {
  showJp: true,
  showMarkers: true,
  showDeckLinks: true,
  showSlash: false,
  showSvocm: false,
  clozeMode: false,
  focusMode: false,
  speakJpAfterEn: false,
  shadowingMode: false,
  repeatOne: false,
  fontScale: 'md',
};

const LESSONS_KEY = 'leapest_textbook_lessons_v1';
const BUILTIN_PROGRESS_KEY = 'leapest_textbook_builtin_progress_v1';
const ACTIVE_LESSON_KEY = 'leapest_textbook_active_lesson_v1';
const PREFS_KEY = 'leapest_textbook_prefs_v1';

export interface BuiltInLessonProgress {
  customMarkers: string[];
  completedSentenceIds: string[];
}

export function loadBuiltInProgressMap(): Record<string, BuiltInLessonProgress> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BUILTIN_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveBuiltInProgressMap(map: Record<string, BuiltInLessonProgress>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BUILTIN_PROGRESS_KEY, JSON.stringify(map));
  } catch {}
}

export function loadTextbookLessons(): TextbookLesson[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LESSONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is TextbookLesson =>
        Boolean(l && typeof l.id === 'string' && typeof l.title === 'string' && Array.isArray(l.paragraphs))
    );
  } catch {
    return [];
  }
}

export function saveTextbookLessons(lessons: TextbookLesson[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LESSONS_KEY, JSON.stringify(lessons));
  } catch (e) {
    console.warn('Failed to save textbook lessons:', e);
  }
}

export function loadActiveLessonId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(ACTIVE_LESSON_KEY);
  } catch {
    return null;
  }
}

export function saveActiveLessonId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id) window.localStorage.setItem(ACTIVE_LESSON_KEY, id);
    else window.localStorage.removeItem(ACTIVE_LESSON_KEY);
  } catch {}
}

export function loadTextbookPrefs(): TextbookReaderPrefs {
  if (typeof window === 'undefined') return DEFAULT_TEXTBOOK_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_TEXTBOOK_PREFS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_TEXTBOOK_PREFS,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
    };
  } catch {
    return DEFAULT_TEXTBOOK_PREFS;
  }
}

export function saveTextbookPrefs(prefs: TextbookReaderPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const ABBREVIATIONS = [
  'Mr.',
  'Mrs.',
  'Ms.',
  'Dr.',
  'Prof.',
  'St.',
  'Jr.',
  'Sr.',
  'vs.',
  'etc.',
  'e.g.',
  'i.e.',
  'U.S.',
  'U.K.',
  'a.m.',
  'p.m.',
  'Jan.',
  'Feb.',
  'Mar.',
  'Apr.',
  'Aug.',
  'Sept.',
  'Oct.',
  'Nov.',
  'Dec.',
];

/**
 * Splits a block of English prose into clean sentences while protecting common abbreviations.
 */
export function splitEnglishSentences(rawText: string): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (!normalized) return [];

  // Preserve explicit single-line breaks as sentence boundaries if lines already look like sentences
  const lines = normalized.split('\n').map(l => l.trim()).filter(Boolean);
  const results: string[] = [];

  for (const line of lines) {
    let protectedLine = line;
    const tokens: string[] = [];
    for (const abbr of ABBREVIATIONS) {
      const escaped = abbr.replace(/\./g, '\\.');
      const re = new RegExp(`\\b${escaped}`, 'gi');
      protectedLine = protectedLine.replace(re, match => {
        const idx = tokens.push(match) - 1;
        return `__ABBR_${idx}__`;
      });
    }
    // Protect decimal numbers like 3.14
    protectedLine = protectedLine.replace(/(\d)\.(\d)/g, '$1__DEC__$2');

    const parts = protectedLine
      .split(/(?<=[.!?]["”’')\]]*)\s+(?=[A-Z0-9"“‘'(\[])/)
      .map(p =>
        p
          .replace(/__DEC__/g, '.')
          .replace(/__ABBR_(\d+)__/g, (_, i) => tokens[Number(i)] || '')
          .trim()
      )
      .filter(Boolean);

    for (const part of parts) {
      results.push(part);
    }
  }

  return results;
}

/**
 * Splits Japanese translation text into sentences aligned roughly with English sentences.
 */
export function splitJapaneseSentences(rawText: string): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n').map(l => l.trim()).filter(Boolean);
  const results: string[] = [];

  for (const line of lines) {
    const parts = line
      .split(/(?<=[。！？][」』）)]*)/)
      .map(p => p.trim())
      .filter(Boolean);
    for (const part of parts) {
      results.push(part);
    }
  }

  return results;
}

/**
 * Parses new-word lines in flexible formats:
 * - "discover: 発見する"
 * - "discover\t(v) 発見する"
 * - "discover - 発見する"
 * - "discover"
 */
export function parseNewWordsText(rawText: string): TextbookNewWord[] {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  const out: TextbookNewWord[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    // Strip leading bullet/number markers
    const cleaned = line.replace(/^[-*•・\d.)]+\s*/, '').trim();
    if (!cleaned) continue;

    let word = '';
    let rest = '';

    const tabParts = cleaned.split('\t');
    if (tabParts.length >= 2) {
      word = tabParts[0].trim();
      rest = tabParts.slice(1).join(' ').trim();
    } else {
      const m = cleaned.match(/^([A-Za-z][A-Za-z\s'\-()/~]*?)\s*(?:[:：]|[-–—]\s+)\s*(.+)$/);
      if (m) {
        word = m[1].trim();
        rest = m[2].trim();
      } else {
        word = cleaned.trim();
      }
    }

    if (!word) continue;
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    let pos: string | undefined;
    let meaning = rest || undefined;

    if (meaning) {
      const posMatch = meaning.match(/^[\[（(]([動名形副前接代間熟a-z.]+)[\]）)]\s*(.+)$/);
      if (posMatch) {
        pos = posMatch[1].trim();
        meaning = posMatch[2].trim();
      }
    }

    out.push({ word, meaning, pos });
  }

  return out;
}

/**
 * Automatically inserts gentle slash-reading chunk dividers (`/`) into an English sentence
 * when no custom `slashEn` was provided.
 */
export function autoBuildSlashSentence(en: string): string {
  const trimmed = en.trim();
  if (!trimmed) return '';

  // Avoid over-splitting very short sentences
  const wordCount = trimmed.split(/\s+/).length;
  if (wordCount <= 6) return trimmed;

  return trimmed
    .replace(/,\s+/g, ', / ')
    .replace(/;\s+/g, '; / ')
    .replace(
      /\s+(?=(?:which|who|whom|whose|that|when|where|while|because|although|though|unless|until|before|after|since|if|whether|so that|in order to|however|therefore|moreover|furthermore|for example|and|but|or)\b)/gi,
      ' / '
    )
    .replace(/\s+\/\s+\/\s+/g, ' / ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Builds a structured TextbookLesson from pasted English, optional Japanese, and optional new words.
 * Supports blank-line paragraph separation and Markdown `## Heading` lines.
 */
export function createLessonFromPaste(input: {
  id?: string;
  title: string;
  unit?: string;
  source?: string;
  englishText: string;
  japaneseText?: string;
  newWordsText?: string;
  existing?: TextbookLesson;
}): TextbookLesson {
  const now = Date.now();
  const enBlocks = input.englishText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(b => b.trim())
    .filter(Boolean);

  const jpBlocks = (input.japaneseText || '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(b => b.trim())
    .filter(Boolean);

  const allJpFlat = splitJapaneseSentences(input.japaneseText || '');
  let globalJpIdx = 0;

  // If paragraph block count matches JP block count, align block-by-block; else distribute linearly.
  const useBlockAlign = jpBlocks.length > 0 && jpBlocks.length === enBlocks.length;

  const paragraphs: TextbookParagraph[] = [];

  enBlocks.forEach((block, pIdx) => {
    const rawLines = block.split('\n').map(l => l.trim()).filter(Boolean);
    let heading: string | undefined;
    const bodyLines: string[] = [];

    for (const line of rawLines) {
      if (!heading && /^#{1,3}\s+/.test(line)) {
        heading = line.replace(/^#{1,3}\s+/, '').trim();
      } else {
        bodyLines.push(line);
      }
    }

    const enSentences = splitEnglishSentences(bodyLines.join('\n'));
    const blockJpSentences = useBlockAlign ? splitJapaneseSentences(jpBlocks[pIdx] || '') : [];

    const sentences: TextbookSentence[] = enSentences.map((en, sIdx) => {
      let jp = '';
      if (useBlockAlign) {
        if (sIdx < blockJpSentences.length) {
          jp = blockJpSentences[sIdx];
        } else if (blockJpSentences.length === 1 && sIdx === 0) {
          jp = blockJpSentences[0];
        }
      } else if (globalJpIdx < allJpFlat.length) {
        jp = allJpFlat[globalJpIdx];
        globalJpIdx += 1;
      }

      return {
        id: `p${pIdx + 1}_s${sIdx + 1}`,
        en,
        jp,
      };
    });

    if (sentences.length > 0 || heading) {
      paragraphs.push({
        id: `p${pIdx + 1}`,
        heading,
        sentences,
      });
    }
  });

  const newWords = parseNewWordsText(input.newWordsText || '');

  return {
    id: input.id || input.existing?.id || makeId('lesson'),
    title: input.title.trim() || '無題のレッスン',
    unit: input.unit?.trim() || undefined,
    source: input.source?.trim() || undefined,
    paragraphs,
    newWords,
    customMarkers: input.existing?.customMarkers ?? [],
    completedSentenceIds: input.existing?.completedSentenceIds ?? [],
    createdAt: input.existing?.createdAt ?? now,
    updatedAt: now,
  };
}

/**
 * Converts an existing lesson back into editable text fields for the editor modal.
 */
export function lessonToPasteFields(lesson: TextbookLesson): {
  title: string;
  unit: string;
  source: string;
  englishText: string;
  japaneseText: string;
  newWordsText: string;
} {
  const enBlocks = lesson.paragraphs.map(p => {
    const lines: string[] = [];
    if (p.heading) lines.push(`## ${p.heading}`);
    lines.push(...p.sentences.map(s => s.en));
    return lines.join('\n');
  });

  const jpBlocks = lesson.paragraphs.map(p =>
    p.sentences
      .map(s => s.jp.trim())
      .filter(Boolean)
      .join('\n')
  );

  const newWordsText = lesson.newWords
    .map(w => {
      const posPrefix = w.pos ? `[${w.pos}] ` : '';
      return w.meaning ? `${w.word}: ${posPrefix}${w.meaning}` : w.word;
    })
    .join('\n');

  return {
    title: lesson.title,
    unit: lesson.unit || '',
    source: lesson.source || '',
    englishText: enBlocks.join('\n\n'),
    japaneseText: jpBlocks.filter(Boolean).join('\n\n'),
    newWordsText,
  };
}

/**
 * Parses an uploaded `.json` file into one or more TextbookLesson objects.
 */
export function parseImportedJsonLessons(rawJson: string): TextbookLesson[] {
  const parsed = JSON.parse(rawJson);
  const items = Array.isArray(parsed) ? parsed : [parsed];
  const now = Date.now();
  const out: TextbookLesson[] = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<TextbookLesson> & {
      englishText?: string;
      japaneseText?: string;
      newWordsText?: string;
    };

    if (Array.isArray(obj.paragraphs)) {
      const validParagraphs: TextbookParagraph[] = obj.paragraphs
        .map((p, pIdx) => ({
          id: typeof p.id === 'string' ? p.id : `p${pIdx + 1}`,
          heading: typeof p.heading === 'string' ? p.heading : undefined,
          sentences: Array.isArray(p.sentences)
            ? p.sentences
                .filter(s => s && typeof s.en === 'string' && s.en.trim())
                .map((s, sIdx) => ({
                  id: typeof s.id === 'string' ? s.id : `p${pIdx + 1}_s${sIdx + 1}`,
                  en: s.en.trim(),
                  jp: typeof s.jp === 'string' ? s.jp.trim() : '',
                  slashEn: typeof s.slashEn === 'string' ? s.slashEn.trim() : undefined,
                  note: typeof s.note === 'string' ? s.note.trim() : undefined,
                }))
            : [],
        }))
        .filter(p => p.sentences.length > 0 || p.heading);

      if (validParagraphs.length === 0) continue;

      out.push({
        id: makeId('lesson'),
        title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'インポートしたレッスン',
        unit: typeof obj.unit === 'string' ? obj.unit : undefined,
        source: typeof obj.source === 'string' ? obj.source : undefined,
        paragraphs: validParagraphs,
        newWords: Array.isArray(obj.newWords) ? obj.newWords.filter(w => w && w.word) : [],
        customMarkers: Array.isArray(obj.customMarkers)
          ? obj.customMarkers.filter(m => typeof m === 'string').map(m => m.toLowerCase())
          : [],
        completedSentenceIds: [],
        createdAt: now,
        updatedAt: now,
      });
    } else if (typeof obj.englishText === 'string' && obj.englishText.trim()) {
      out.push(
        createLessonFromPaste({
          title: typeof obj.title === 'string' ? obj.title : 'インポートしたレッスン',
          unit: typeof obj.unit === 'string' ? obj.unit : undefined,
          source: typeof obj.source === 'string' ? obj.source : undefined,
          englishText: obj.englishText,
          japaneseText: obj.japaneseText,
          newWordsText: obj.newWordsText,
        })
      );
    }
  }

  return out;
}

/**
 * Triggers a JSON download of a lesson so learners can back up or share it.
 */
export function exportLessonAsJson(lesson: TextbookLesson): void {
  const payload = JSON.stringify(lesson, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = lesson.title.replace(/[^\w\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF-]+/g, '_');
  a.href = url;
  a.download = `${safeName || 'textbook_lesson'}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
