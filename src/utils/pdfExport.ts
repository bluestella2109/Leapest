import { jsPDF } from 'jspdf';
import { WordItem, GrammarSentenceItem, StudyDataset } from '../types';
import {
  buildBlankedExample,
  highlightIdiomInExample,
  highlightSyntaxInExample,
  parseRichMarkupTokens,
  parseWordEntries,
  splitByBackslash,
  stripWordMarkup,
} from './wordFormat';
import { getWordPhonetic } from './phonetics';
import { getWordInsights, getVerbConjugation } from './wordInsights';
import { getIdiomInsights } from './idiomInsights';
import { getSyntaxInsights } from './syntaxInsights';
import { classifyGrammarTopic } from './grammarInsights';
import { generateGrammarQuizQuestions, pickGrammarWordBankExtras, pickPrimaryPair } from './grammarQuiz';
import {
  buildTrickyWordMeaningSelection,
  buildTrickyWordEnglishSelection,
  formatWordMeaningOption,
  pickTrickyWordBankExtras,
} from './trickyDistractors';

export type PdfDensity = 'compact' | 'standard' | 'relaxed';
export type WordbookRedSheetMode = 'off' | 'bold_markers' | 'all_meaning';

export interface WordbookPdfOptions {
  title: string;
  dataset?: StudyDataset;
  layout: 'detailed_1col' | 'compact_2col';
  density: PdfDensity;
  redSheetMode: WordbookRedSheetMode;
  showWordNumber: boolean;
  showCheckboxes: boolean;
  showPhonetics: boolean;
  showPosTag: boolean;
  showMeanings: boolean;
  maxMeanings: number;
  showExampleEn: boolean;
  showExampleJp: boolean;
  showMemoryTip: boolean;
  showGrammarNote: boolean;
  showVerbConjugation: boolean;
  showDerivatives: boolean;
  showIdioms: boolean;
  showSynAnt?: boolean;
}

export type QuizPdfFormat =
  | 'mcq_en_to_jp'
  | 'mcq_jp_to_en'
  | 'example_cloze_write'
  | 'example_cloze_bank'
  | 'written_en_to_jp'
  | 'written_jp_to_en'
  | 'spelling_hint'
  | 'comprehensive';

export type ComprehensiveSectionType = Exclude<QuizPdfFormat, 'comprehensive'>;

export interface QuizPdfOptions {
  title: string;
  dataset?: StudyDataset;
  format: QuizPdfFormat;
  questionCount: number;
  shuffleQuestions: boolean;
  density: PdfDensity;
  showNameHeader: boolean;
  showWordNumbers: boolean;
  clozeShowJpHint: boolean;
  clozeShowInitialHint: boolean;
  clozeShowWordBank: boolean;
  comprehensiveSections: ComprehensiveSectionType[];
  includeAnswerPage: boolean;
  answerRedSheet: boolean;
  answerIncludeExamples: boolean;
}

export interface PdfGenerationCallbacks {
  onProgress?: (current: number, total: number, stageLabel?: string) => void;
  isCancelled?: () => boolean;
}

export type PdfFontRole = 'en' | 'jp' | 'ipa';

export type PdfDrawOp =
  | {
      kind: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      r: number;
      fill?: string;
      stroke?: string;
      lineWidth: number;
    }
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      lineWidth: number;
    }
  | {
      kind: 'text';
      text: string;
      x: number;
      baselineY: number;
      fontSizePt: number;
      bold: boolean;
      italic?: boolean;
      fontRole: PdfFontRole;
      color: string;
    };

export interface PdfBuiltPage {
  pageIndex: number;
  sectionKind: 'wordbook' | 'quiz_questions' | 'quiz_answers';
  ops: PdfDrawOp[];
}

// ============================================================================
// VECTOR PAGE CONSTANTS (A4 in millimeters: 210 x 297 mm)
// ============================================================================

export const PDF_PAGE_W = 210;
export const PDF_PAGE_H = 297;
export const PDF_MM_PER_PT = 25.4 / 72; // ~0.352778

const MARGIN_X = 10.5;
const MARGIN_TOP = 10.5;
const MARGIN_BOTTOM = 10;
const CONTENT_W = PDF_PAGE_W - MARGIN_X * 2; // 189 mm

interface PaletteEntry {
  hex: string;
  rgb: readonly [number, number, number];
}

const C_WHITE: PaletteEntry = { hex: '#ffffff', rgb: [255, 255, 255] };
const C_RED: PaletteEntry = { hex: '#e11d48', rgb: [225, 29, 72] };
const C_CRIMSON: PaletteEntry = { hex: '#be123c', rgb: [190, 18, 60] };
const C_DARK: PaletteEntry = { hex: '#111827', rgb: [17, 24, 39] };
const C_BODY: PaletteEntry = { hex: '#1f2937', rgb: [31, 41, 55] };
const C_MUTED: PaletteEntry = { hex: '#4b5563', rgb: [75, 85, 99] };
const C_LIGHT: PaletteEntry = { hex: '#6b7280', rgb: [107, 114, 128] };
const C_ACCENT: PaletteEntry = { hex: '#5b21b6', rgb: [91, 33, 182] };
const C_AMBER: PaletteEntry = { hex: '#b45309', rgb: [180, 83, 9] };
const C_BORDER_GRAY: PaletteEntry = { hex: '#d1d5db', rgb: [209, 213, 219] };
const C_BORDER_SOFT: PaletteEntry = { hex: '#e5e7eb', rgb: [229, 231, 235] };
const C_BOX_BORDER: PaletteEntry = { hex: '#9ca3af', rgb: [156, 163, 175] };
const C_BG_SOFT: PaletteEntry = { hex: '#f9fafb', rgb: [249, 250, 251] };
const C_BG_ANSWER_BOX: PaletteEntry = { hex: '#fcfcfd', rgb: [252, 252, 253] };
const C_SEC_BG: PaletteEntry = { hex: '#f3f0ff', rgb: [243, 240, 255] };
const C_SEC_BORDER: PaletteEntry = { hex: '#c4b5fd', rgb: [196, 181, 253] };

const HEX_TO_RGB = new Map<string, readonly [number, number, number]>(
  [
    C_WHITE,
    C_RED,
    C_CRIMSON,
    C_DARK,
    C_BODY,
    C_MUTED,
    C_LIGHT,
    C_ACCENT,
    C_AMBER,
    C_BORDER_GRAY,
    C_BORDER_SOFT,
    C_BOX_BORDER,
    C_BG_SOFT,
    C_BG_ANSWER_BOX,
    C_SEC_BG,
    C_SEC_BORDER,
  ].map(c => [c.hex, c.rgb])
);

// ============================================================================
// TRUE-TYPE VECTOR FONT LOADER & CACHING
// - English: Inter (unified English font across app & PDF)
// - Japanese: Noto Sans JP (unified Japanese font across app & PDF)
// - IPA / Fallback: DejaVu Sans (complete IPA symbols & special glyphs)
// ============================================================================

const FONT_URLS = {
  enReg: '/fonts/Inter-Regular.ttf',
  enBold: '/fonts/Inter-Bold.ttf',
  jpReg: '/fonts/NotoSansJP-Regular.ttf',
  jpBold: '/fonts/NotoSansJP-Bold.ttf',
  ipaReg: '/fonts/DejaVuSans.ttf',
} as const;

const FONT_CACHE_NAME = 'leapest-pdf-fonts-v3';

interface CachedFontPayload {
  enRegBuf: ArrayBuffer;
  enBoldBuf: ArrayBuffer;
  jpRegBuf: ArrayBuffer;
  jpBoldBuf: ArrayBuffer;
  ipaRegBuf: ArrayBuffer;
  enRegB64: string;
  enBoldB64: string;
  jpRegB64: string;
  jpBoldB64: string;
  ipaRegB64: string;
}

let cachedFontPayload: CachedFontPayload | null = null;
let fontLoadPromise: Promise<CachedFontPayload> | null = null;
let browserFontsRegistered = false;
let browserFontsPromise: Promise<void> | null = null;
let sharedMeasurePdf: jsPDF | null = null;
const sharedWidthCache = new Map<string, number>();

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode.apply(null, sub as unknown as number[]));
  }
  return btoa(parts.join(''));
}

async function fetchFontBuffer(url: string): Promise<ArrayBuffer> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(FONT_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        return await cached.arrayBuffer();
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Font fetch failed: ${url} (${res.status})`);
      await cache.put(url, res.clone());
      return await res.arrayBuffer();
    } catch {
      // Fallback to direct fetch
    }
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font fetch failed: ${url} (${res.status})`);
  return await res.arrayBuffer();
}

async function loadFontPayload(): Promise<CachedFontPayload> {
  if (cachedFontPayload) return cachedFontPayload;
  if (!fontLoadPromise) {
    fontLoadPromise = Promise.all([
      fetchFontBuffer(FONT_URLS.enReg),
      fetchFontBuffer(FONT_URLS.enBold),
      fetchFontBuffer(FONT_URLS.jpReg),
      fetchFontBuffer(FONT_URLS.jpBold),
      fetchFontBuffer(FONT_URLS.ipaReg),
    ])
      .then(([enRegBuf, enBoldBuf, jpRegBuf, jpBoldBuf, ipaRegBuf]) => {
        const payload: CachedFontPayload = {
          enRegBuf,
          enBoldBuf,
          jpRegBuf,
          jpBoldBuf,
          ipaRegBuf,
          enRegB64: arrayBufferToBase64(enRegBuf),
          enBoldB64: arrayBufferToBase64(enBoldBuf),
          jpRegB64: arrayBufferToBase64(jpRegBuf),
          jpBoldB64: arrayBufferToBase64(jpBoldBuf),
          ipaRegB64: arrayBufferToBase64(ipaRegBuf),
        };
        cachedFontPayload = payload;
        return payload;
      })
      .catch(err => {
        fontLoadPromise = null;
        throw err;
      });
  }
  return fontLoadPromise;
}

/** Pre-warm font cache when user opens PDF settings/preview modal */
export function prefetchPdfFonts(): void {
  if (cachedFontPayload || typeof window === 'undefined') return;
  void loadFontPayload().catch(() => {
    // Retry on action
  });
}

/** Register exact same TTF files into document.fonts so browser SVG preview is 1:1 with exported PDF */
export async function ensureBrowserPreviewFonts(): Promise<void> {
  if (browserFontsRegistered || typeof document === 'undefined' || typeof FontFace === 'undefined') {
    return;
  }
  if (!browserFontsPromise) {
    browserFontsPromise = (async () => {
      const fonts = await loadFontPayload();
      const faces = [
        new FontFace('LeapestPdfEn', fonts.enRegBuf, { weight: '400', style: 'normal' }),
        new FontFace('LeapestPdfEn', fonts.enBoldBuf, { weight: '700', style: 'normal' }),
        new FontFace('LeapestPdfJp', fonts.jpRegBuf, { weight: '400', style: 'normal' }),
        new FontFace('LeapestPdfJp', fonts.jpBoldBuf, { weight: '700', style: 'normal' }),
        new FontFace('LeapestPdfIpa', fonts.ipaRegBuf, { weight: '400', style: 'normal' }),
      ];
      const loaded = await Promise.all(faces.map(f => f.load()));
      loaded.forEach(f => document.fonts.add(f));
      browserFontsRegistered = true;
    })().catch(err => {
      browserFontsPromise = null;
      throw err;
    });
  }
  return browserFontsPromise;
}

function registerFontsOnPdf(pdf: jsPDF, fonts: CachedFontPayload): void {
  pdf.addFileToVFS('Inter-Regular.ttf', fonts.enRegB64);
  pdf.addFont('Inter-Regular.ttf', 'PdfEn', 'normal');
  pdf.addFileToVFS('Inter-Bold.ttf', fonts.enBoldB64);
  pdf.addFont('Inter-Bold.ttf', 'PdfEn', 'bold');

  pdf.addFileToVFS('NotoSansJP-Regular.ttf', fonts.jpRegB64);
  pdf.addFont('NotoSansJP-Regular.ttf', 'PdfJp', 'normal');
  pdf.addFileToVFS('NotoSansJP-Bold.ttf', fonts.jpBoldB64);
  pdf.addFont('NotoSansJP-Bold.ttf', 'PdfJp', 'bold');

  pdf.addFileToVFS('DejaVuSans.ttf', fonts.ipaRegB64);
  pdf.addFont('DejaVuSans.ttf', 'PdfIpa', 'normal');
}

async function getMeasureContext(): Promise<PdfMeasurer> {
  const fonts = await loadFontPayload();
  if (!sharedMeasurePdf) {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    registerFontsOnPdf(pdf, fonts);
    sharedMeasurePdf = pdf;
  }
  return new PdfMeasurer(sharedMeasurePdf);
}

// ============================================================================
// PER-CHARACTER FONT SPLITTER (Inter EN / Noto Sans JP / DejaVu IPA)
// ============================================================================

const DEJAVU_ONLY_CODEPOINTS = new Set([
  0x2082, // ₂
  0x014d, // ō
  0x014b, // ŋ
  0x2194, // ↔
  0x00e6, // æ
  0x00f0, // ð
  0x03b8, // θ
]);

const INTER_EXTRA_PUNCT = new Set([
  0x2018, // ‘
  0x2019, // ’
  0x201c, // “
  0x201d, // ”
  0x2013, // –
  0x2014, // —
  0x00b7, // ·
  0x2026, // …
]);

function classifyCharFont(cp: number): PdfFontRole {
  if (
    DEJAVU_ONLY_CODEPOINTS.has(cp) ||
    (cp >= 0x0250 && cp <= 0x02ff) // IPA extensions & modifier letters (əˈɡːʊɪʌɑɔʒɛˌʃɜ)
  ) {
    return 'ipa';
  }
  if (
    (cp >= 0x21 && cp <= 0x7e) ||
    INTER_EXTRA_PUNCT.has(cp)
  ) {
    return 'en';
  }
  return 'jp';
}

interface FontSplitSegment {
  text: string;
  fontRole: PdfFontRole;
}

function splitTextByFontRole(
  text: string,
  forceRole?: PdfFontRole
): FontSplitSegment[] {
  if (!text) return [];
  if (forceRole === 'ipa') {
    return [{ text, fontRole: 'ipa' }];
  }

  const segs: FontSplitSegment[] = [];
  let curRole: PdfFontRole | null = null;
  let buf = '';

  // Pre-scan first non-space character so leading spaces attach cleanly
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const cp = ch.codePointAt(0) ?? 0x20;
    if (ch === ' ' || ch === '\t') {
      if (curRole === null) {
        // Peek next non-space
        let peekRole: PdfFontRole = 'en';
        for (let j = i + 1; j < text.length; j++) {
          if (text[j] !== ' ' && text[j] !== '\t') {
            peekRole = classifyCharFont(text[j].codePointAt(0) ?? 0x20);
            break;
          }
        }
        curRole = peekRole;
      }
      buf += ch;
      continue;
    }

    const role = classifyCharFont(cp);
    if (curRole === null) {
      curRole = role;
      buf = ch;
    } else if (role === curRole) {
      buf += ch;
    } else {
      segs.push({ text: buf, fontRole: curRole });
      curRole = role;
      buf = ch;
    }
  }

  if (buf && curRole) {
    segs.push({ text: buf, fontRole: curRole });
  }
  return segs;
}

function jsPdfFamilyName(role: PdfFontRole): string {
  if (role === 'en') return 'PdfEn';
  if (role === 'ipa') return 'PdfIpa';
  return 'PdfJp';
}

class PdfMeasurer {
  private readonly pdf: jsPDF;
  private curFamily: string | null = null;
  private curBold: boolean | null = null;
  private curSizePt: number | null = null;

  constructor(pdf: jsPDF) {
    this.pdf = pdf;
  }

  measureRaw(
    text: string,
    fontSizePt: number,
    bold: boolean,
    fontRole: PdfFontRole
  ): number {
    if (!text) return 0;
    const effectiveBold = fontRole === 'ipa' ? false : bold;
    const key = `${fontRole}:${effectiveBold ? 1 : 0}:${fontSizePt}:${text}`;
    const cached = sharedWidthCache.get(key);
    if (cached !== undefined) return cached;

    const fam = jsPdfFamilyName(fontRole);
    if (this.curFamily !== fam || this.curBold !== effectiveBold) {
      this.pdf.setFont(fam, effectiveBold ? 'bold' : 'normal');
      this.curFamily = fam;
      this.curBold = effectiveBold;
    }
    if (this.curSizePt !== fontSizePt) {
      this.pdf.setFontSize(fontSizePt);
      this.curSizePt = fontSizePt;
    }

    const w = this.pdf.getTextWidth(text);
    if (sharedWidthCache.size < 35000) {
      sharedWidthCache.set(key, w);
    }
    return w;
  }

  measureMixed(
    text: string,
    fontSizePt: number,
    bold: boolean,
    forceRole?: PdfFontRole
  ): number {
    const segs = splitTextByFontRole(text, forceRole);
    let total = 0;
    for (const seg of segs) {
      total += this.measureRaw(seg.text, fontSizePt, bold, seg.fontRole);
    }
    return total;
  }
}

class OpRecorder {
  readonly ops: PdfDrawOp[] = [];
  readonly measurer: PdfMeasurer;

  constructor(measurer: PdfMeasurer) {
    this.measurer = measurer;
  }

  drawRoundRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill?: PaletteEntry,
    stroke?: PaletteEntry,
    lineWidthMm = 0.25
  ): void {
    this.ops.push({
      kind: 'rect',
      x,
      y,
      w,
      h,
      r: Math.min(r, w / 2, h / 2),
      fill: fill?.hex,
      stroke: stroke?.hex,
      lineWidth: lineWidthMm,
    });
  }

  drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: PaletteEntry,
    lineWidthMm = 0.22
  ): void {
    this.ops.push({
      kind: 'line',
      x1,
      y1,
      x2,
      y2,
      stroke: stroke.hex,
      lineWidth: lineWidthMm,
    });
  }

  drawText(
    text: string,
    x: number,
    baselineY: number,
    fontSizePt: number,
    bold: boolean,
    color: PaletteEntry,
    forceRole?: PdfFontRole,
    italic = false
  ): void {
    if (!text) return;
    const segs = splitTextByFontRole(text, forceRole);
    let cx = x;
    for (const seg of segs) {
      const effectiveBold = seg.fontRole === 'ipa' ? false : bold;
      this.ops.push({
        kind: 'text',
        text: seg.text,
        x: cx,
        baselineY,
        fontSizePt,
        bold: effectiveBold,
        italic,
        fontRole: seg.fontRole,
        color: color.hex,
      });
      if (segs.length > 1) {
        cx += this.measurer.measureRaw(seg.text, fontSizePt, effectiveBold, seg.fontRole);
      }
    }
  }
}

interface DensityMetrics {
  scale: number;
  lineHeightRatio: number;
  cardPadX: number;
  cardPadY: number;
  cardGap: number;
  colGap: number;
  qGap: number;
  answerBoxH: number;
  mcqBoxW: number;
  mcqBoxH: number;
}

function getDensityMetrics(density: PdfDensity): DensityMetrics {
  if (density === 'compact') {
    return {
      scale: 0.88,
      lineHeightRatio: 1.38,
      cardPadX: 2.8,
      cardPadY: 2.2,
      cardGap: 1.8,
      colGap: 2.6,
      qGap: 2.0,
      answerBoxH: 11.5,
      mcqBoxW: 21,
      mcqBoxH: 12.5,
    };
  }
  if (density === 'relaxed') {
    return {
      scale: 1.13,
      lineHeightRatio: 1.56,
      cardPadX: 4.0,
      cardPadY: 3.4,
      cardGap: 3.2,
      colGap: 3.8,
      qGap: 3.6,
      answerBoxH: 19.0,
      mcqBoxW: 25,
      mcqBoxH: 17.0,
    };
  }
  return {
    scale: 1.0,
    lineHeightRatio: 1.45,
    cardPadX: 3.4,
    cardPadY: 2.7,
    cardGap: 2.4,
    colGap: 3.2,
    qGap: 2.7,
    answerBoxH: 14.5,
    mcqBoxW: 23,
    mcqBoxH: 14.5,
  };
}

export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: PaletteEntry;
  fontSizePt?: number;
  fontRoleHint?: PdfFontRole;
}

interface PositionedRun {
  text: string;
  bold: boolean;
  italic: boolean;
  color: PaletteEntry;
  fontSizePt: number;
  fontRoleHint?: PdfFontRole;
  width: number;
}

interface WrappedLine {
  runs: PositionedRun[];
  height: number;
  maxFontSizePt: number;
}

function sanitizePdfText(raw: string): string {
  return raw.replace(/[\u200B-\u200D\uFEFF]/g, '');
}

export function tokenizeRichText(raw: string): Array<{ text: string; bold: boolean; italic: boolean }> {
  if (!raw) return [];
  const clean = sanitizePdfText(raw);
  return parseRichMarkupTokens(clean);
}

const KINSOKU_HEAD = new Set([
  '、',
  '。',
  '，',
  '．',
  '）',
  '］',
  '」',
  '』',
  '】',
  '〕',
  '！',
  '？',
  '：',
  '；',
  '.',
  ',',
  '!',
  '?',
  ')',
  ']',
  '…',
]);

function splitIntoAtomicChunks(text: string): string[] {
  const chunks: string[] = [];
  const re = /([A-Za-z0-9'’_-]+|[ \t]+|.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    chunks.push(m[0]);
  }
  return chunks;
}

function layoutRuns(
  measurer: PdfMeasurer,
  runs: TextRun[],
  maxWidth: number,
  defaultFontSizePt: number,
  lineHeightRatio: number,
  defaultColor: PaletteEntry = C_BODY
): WrappedLine[] {
  const lines: WrappedLine[] = [];
  let currentLine: PositionedRun[] = [];
  let currentWidth = 0;

  const pushLine = () => {
    const maxPt = currentLine.reduce((mx, r) => Math.max(mx, r.fontSizePt), defaultFontSizePt);
    const lh = maxPt * PDF_MM_PER_PT * lineHeightRatio;
    lines.push({ runs: currentLine, height: lh, maxFontSizePt: maxPt });
    currentLine = [];
    currentWidth = 0;
  };

  for (const run of runs) {
    if (!run.text) continue;
    const text = sanitizePdfText(run.text);
    const bold = Boolean(run.bold);
    const italic = Boolean(run.italic);
    const color = run.color || defaultColor;
    const fPt = run.fontSizePt ?? defaultFontSizePt;
    const hint = run.fontRoleHint;

    const paragraphs = text.split(/\r?\n/);
    for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
      if (pIdx > 0) {
        pushLine();
      }
      const chunks = splitIntoAtomicChunks(paragraphs[pIdx]);
      for (const chunk of chunks) {
        if (currentWidth === 0 && /^[ \t]+$/.test(chunk)) {
          continue;
        }
        const w = measurer.measureMixed(chunk, fPt, bold, hint);

        if (currentWidth + w > maxWidth && currentLine.length > 0 && !KINSOKU_HEAD.has(chunk)) {
          pushLine();
          if (/^[ \t]+$/.test(chunk)) {
            continue;
          }
        }

        if (currentWidth === 0 && w > maxWidth && chunk.length > 1) {
          for (const ch of chunk) {
            const cw = measurer.measureMixed(ch, fPt, bold, hint);
            if (currentWidth + cw > maxWidth && currentLine.length > 0) {
              pushLine();
            }
            const last = currentLine[currentLine.length - 1];
            if (
              last &&
              last.bold === bold &&
              last.italic === italic &&
              last.fontSizePt === fPt &&
              last.color === color &&
              last.fontRoleHint === hint
            ) {
              last.text += ch;
              last.width += cw;
            } else {
              currentLine.push({
                text: ch,
                bold,
                italic,
                color,
                fontSizePt: fPt,
                fontRoleHint: hint,
                width: cw,
              });
            }
            currentWidth += cw;
          }
          continue;
        }

        const last = currentLine[currentLine.length - 1];
        if (
          last &&
          last.bold === bold &&
          last.italic === italic &&
          last.fontSizePt === fPt &&
          last.color === color &&
          last.fontRoleHint === hint
        ) {
          last.text += chunk;
          last.width += w;
        } else {
          currentLine.push({
            text: chunk,
            bold,
            italic,
            color,
            fontSizePt: fPt,
            fontRoleHint: hint,
            width: w,
          });
        }
        currentWidth += w;
      }
    }
  }

  if (currentLine.length > 0 || lines.length === 0) {
    pushLine();
  }
  return lines;
}

function drawWrappedLines(
  rec: OpRecorder,
  lines: WrappedLine[],
  startX: number,
  startY: number
): number {
  let y = startY;
  for (const line of lines) {
    let x = startX;
    const baseY = y + line.maxFontSizePt * PDF_MM_PER_PT * 0.85;
    for (const seg of line.runs) {
      rec.drawText(seg.text, x, baseY, seg.fontSizePt, seg.bold, seg.color, seg.fontRoleHint, seg.italic);
      x += seg.width;
    }
    y += line.height;
  }
  return y;
}

function sumLinesHeight(lines: WrappedLine[]): number {
  let total = 0;
  for (const l of lines) total += l.height;
  return total;
}

function drawPageChrome(
  rec: OpRecorder,
  opts: {
    pageIndex: number;
    totalPages: number;
    eyebrow: string;
    title: string;
    rightMeta: string;
    footerLeft: string;
    isFirstSectionPage: boolean;
    nameHeaderBox?: boolean;
  }
): number {
  const {
    pageIndex,
    totalPages,
    eyebrow,
    title,
    rightMeta,
    footerLeft,
    isFirstSectionPage,
    nameHeaderBox,
  } = opts;

  let cursorY = MARGIN_TOP;

  if (isFirstSectionPage) {
    rec.drawText(eyebrow, MARGIN_X, cursorY + 2.4, 7.5, true, C_LIGHT);
    rec.drawText(title, MARGIN_X, cursorY + 8.6, 15, true, C_DARK);

    const metaW = rec.measurer.measureMixed(rightMeta, 8.2, false);
    rec.drawText(rightMeta, PDF_PAGE_W - MARGIN_X - metaW, cursorY + 8.6, 8.2, false, C_MUTED);

    cursorY += 11.2;

    if (nameHeaderBox) {
      const boxH = 12.5;
      rec.drawRoundRect(MARGIN_X, cursorY, CONTENT_W, boxH, 1.8, C_BG_SOFT, C_BORDER_GRAY, 0.3);
      const labelY = cursorY + 7.6;
      rec.drawText('クラス・組:', MARGIN_X + 3.2, labelY, 8.5, true, C_MUTED);
      rec.drawLine(MARGIN_X + 46, cursorY + 2, MARGIN_X + 46, cursorY + boxH - 2, C_BORDER_GRAY, 0.25);
      rec.drawText('氏名:', MARGIN_X + 50, labelY, 8.5, true, C_MUTED);
      rec.drawLine(MARGIN_X + 132, cursorY + 2, MARGIN_X + 132, cursorY + boxH - 2, C_BORDER_GRAY, 0.25);
      rec.drawText('得点:', MARGIN_X + 136, labelY, 8.5, true, C_MUTED);
      rec.drawText('/        点', PDF_PAGE_W - MARGIN_X - 18, labelY, 8.5, false, C_MUTED);
      cursorY += boxH + 2.5;
    }

    rec.drawLine(MARGIN_X, cursorY, PDF_PAGE_W - MARGIN_X, cursorY, C_BODY, 0.45);
    cursorY += 3.0;
  } else {
    rec.drawText(`${eyebrow} · ${title}`, MARGIN_X, cursorY + 3.0, 8.2, true, C_DARK);
    const metaW = rec.measurer.measureMixed(rightMeta, 7.6, false);
    rec.drawText(rightMeta, PDF_PAGE_W - MARGIN_X - metaW, cursorY + 3.0, 7.6, false, C_LIGHT);

    cursorY += 4.8;
    rec.drawLine(MARGIN_X, cursorY, PDF_PAGE_W - MARGIN_X, cursorY, C_BORDER_GRAY, 0.28);
    cursorY += 2.8;
  }

  // Footer
  const footerLineY = PDF_PAGE_H - MARGIN_BOTTOM - 4.6;
  rec.drawLine(MARGIN_X, footerLineY, PDF_PAGE_W - MARGIN_X, footerLineY, C_BORDER_SOFT, 0.25);

  rec.drawText(footerLeft, MARGIN_X, footerLineY + 3.4, 7.5, false, C_LIGHT);
  const pageLabel = `Page ${pageIndex + 1} / ${totalPages}`;
  const pageW = rec.measurer.measureMixed(pageLabel, 7.5, false);
  rec.drawText(pageLabel, PDF_PAGE_W - MARGIN_X - pageW, footerLineY + 3.4, 7.5, false, C_LIGHT);

  return cursorY;
}

function getBodyBounds(isFirstSectionPage: boolean, nameHeaderBox?: boolean): {
  topY: number;
  bottomY: number;
} {
  let topY = MARGIN_TOP;
  if (isFirstSectionPage) {
    topY += 11.2 + (nameHeaderBox ? 15.0 : 0) + 3.0;
  } else {
    topY += 4.8 + 2.8;
  }
  const bottomY = PDF_PAGE_H - MARGIN_BOTTOM - 6.2;
  return { topY, bottomY };
}

// ============================================================================
// WORDBOOK DISPLAY-LIST BUILDER
// ============================================================================

interface MeasuredWordCard {
  word: WordItem;
  height: number;
  draw: (rec: OpRecorder, x: number, y: number, w: number, h: number) => void;
}

function buildMeasuredWordCard(
  measurer: PdfMeasurer,
  word: WordItem,
  colWidth: number,
  options: WordbookPdfOptions,
  metrics: DensityMetrics
): MeasuredWordCard {
  const s = metrics.scale;
  const padX = metrics.cardPadX;
  const padY = metrics.cardPadY;
  const innerW = colWidth - padX * 2;
  const entries = parseWordEntries(word);
  const isIdiom = options.dataset === 'idioms';
  const isSyntax = options.dataset === 'syntax';
  const phonetic = !isIdiom && !isSyntax && options.showPhonetics ? getWordPhonetic(word) : '';
  const insights = !isIdiom && !isSyntax ? getWordInsights(word) : null;
  const idiomInsights = isIdiom ? getIdiomInsights(word) : null;
  const syntaxInsights = isSyntax ? getSyntaxInsights(word) : null;
  const verbConj = !isIdiom && !isSyntax && options.showVerbConjugation ? getVerbConjugation(word) : null;

  const numFont = 8.0 * s;
  const wordFont = (options.layout === 'compact_2col' ? 11.2 : 12.6) * s;
  const ipaFont = 8.2 * s;
  const bodyFont = (options.layout === 'compact_2col' ? 8.3 : 9.2) * s;
  const subFont = (options.layout === 'compact_2col' ? 7.6 : 8.4) * s;
  const metaFont = 7.5 * s;

  const checkboxReserve = options.showCheckboxes ? 12.5 : 0;
  const headerRuns: TextRun[] = [];
  if (options.showWordNumber) {
    headerRuns.push({ text: `No.${word.id}  `, bold: true, color: C_LIGHT, fontSizePt: numFont });
  }
  headerRuns.push({
    text: stripWordMarkup(word.word),
    bold: true,
    color: C_DARK,
    fontSizePt: wordFont,
  });
  if (phonetic) {
    headerRuns.push({
      text: `  ${phonetic}`,
      bold: false,
      color: C_MUTED,
      fontSizePt: ipaFont,
      fontRoleHint: 'ipa',
    });
  }

  const headerLines = layoutRuns(
    measurer,
    headerRuns,
    Math.max(20, innerW - checkboxReserve),
    wordFont,
    1.28,
    C_DARK
  );

  // Meanings
  const meaningBlocks: WrappedLine[][] = [];
  if (options.showMeanings) {
    const shownEntries = entries.slice(0, Math.max(1, options.maxMeanings));
    for (const entry of shownEntries) {
      const runs: TextRun[] = [];
      const baseColor = options.redSheetMode === 'all_meaning' ? C_RED : C_BODY;
      if (entry.circledNum) {
        runs.push({ text: `${entry.circledNum} `, bold: true, color: baseColor });
      }
      if (options.showPosTag && entry.posTag) {
        runs.push({ text: `${entry.posTag} `, bold: true, color: baseColor });
      }
      const tokens = tokenizeRichText(entry.meaningText);
      for (const tok of tokens) {
        let col: PaletteEntry = baseColor;
        if (options.redSheetMode === 'all_meaning') {
          col = C_RED;
        } else if (options.redSheetMode === 'bold_markers' && tok.bold) {
          col = C_RED;
        }
        runs.push({ text: tok.text, bold: tok.bold, italic: tok.italic, color: col });
      }
      meaningBlocks.push(layoutRuns(measurer, runs, innerW, bodyFont, metrics.lineHeightRatio, baseColor));
    }
  }

  // Examples
  const exampleBlocks: Array<{ enLines: WrappedLine[] | null; jpLines: WrappedLine[] | null }> = [];
  if (options.showExampleEn || options.showExampleJp) {
    const exSource =
      options.layout === 'compact_2col'
        ? entries.filter(e => e.exampleEn || e.exampleJp).slice(0, 1)
        : entries.filter(e => e.exampleEn || e.exampleJp).slice(0, 2);

    for (const ex of exSource) {
      let enLines: WrappedLine[] | null = null;
      let jpLines: WrappedLine[] | null = null;

      if (options.showExampleEn && ex.exampleEn) {
        const prefix = ex.circledNum ? `${ex.circledNum} ` : '';
        const runs: TextRun[] = prefix ? [{ text: prefix, bold: true, color: C_ACCENT }] : [];
        const enText = isSyntax
          ? highlightSyntaxInExample(ex.exampleEn, word.word)
          : isIdiom
          ? highlightIdiomInExample(ex.exampleEn, word.word)
          : ex.exampleEn;
        for (const tok of tokenizeRichText(enText)) {
          runs.push({
            text: tok.text,
            bold: tok.bold,
            italic: tok.italic,
            color: tok.bold && (isIdiom || isSyntax) ? C_ACCENT : C_BODY,
          });
        }
        enLines = layoutRuns(measurer, runs, innerW, subFont, metrics.lineHeightRatio, C_BODY);
      }

      if (options.showExampleJp && ex.exampleJp) {
        const prefix = ex.circledNum ? `${ex.circledNum} ` : '';
        const jpBase = options.redSheetMode === 'all_meaning' ? C_RED : C_MUTED;
        const runs: TextRun[] = prefix ? [{ text: prefix, bold: true, color: jpBase }] : [];
        for (const tok of tokenizeRichText(ex.exampleJp)) {
          const col: PaletteEntry =
            options.redSheetMode === 'all_meaning'
              ? C_RED
              : options.redSheetMode === 'bold_markers' && tok.bold
              ? C_RED
              : jpBase;
          runs.push({ text: tok.text, bold: tok.bold, italic: tok.italic, color: col });
        }
        jpLines = layoutRuns(measurer, runs, innerW, subFont, metrics.lineHeightRatio, jpBase);
      }

      if (enLines || jpLines) {
        exampleBlocks.push({ enLines, jpLines });
      }
    }
  }

  // Extra metadata
  const extraBlocks: WrappedLine[][] = [];
  if (verbConj) {
    const isIrr = Boolean(verbConj.pattern && verbConj.pattern !== '規則変化 (Regular)');
    const runs: TextRun[] = [
      {
        text: isIrr ? `[不規則 ${verbConj.pattern}型] ` : '[活用] ',
        bold: true,
        color: isIrr ? C_AMBER : C_ACCENT,
      },
      {
        text: `${verbConj.base} - ${verbConj.past} - ${verbConj.pp} - ${verbConj.ing}`,
        bold: isIrr,
        color: C_BODY,
      },
    ];
    extraBlocks.push(layoutRuns(measurer, runs, innerW, metaFont, metrics.lineHeightRatio, C_BODY));
  }

  if (isIdiom && idiomInsights) {
    if (options.showSynAnt !== false && idiomInsights.synonyms.length > 0) {
      const synStr = idiomInsights.synonyms
        .slice(0, 4)
        .map(s => (s.meaning ? `${s.phrase} (${s.meaning})` : s.phrase))
        .join(' / ');
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '言い換え・類義: ', bold: true, color: C_ACCENT },
            { text: synStr, bold: false, color: C_MUTED },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
    if (options.showSynAnt !== false && idiomInsights.antonyms.length > 0) {
      const antStr = idiomInsights.antonyms
        .slice(0, 4)
        .map(a => (a.meaning ? `${a.phrase} (${a.meaning})` : a.phrase))
        .join(' / ');
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '対義・対比: ', bold: true, color: C_CRIMSON },
            { text: antStr, bold: false, color: C_MUTED },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
    if (options.showMemoryTip && idiomInsights.memoryTip) {
      const tipCol = options.redSheetMode === 'all_meaning' ? C_RED : C_MUTED;
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: 'イメージ・覚え方: ', bold: true, color: C_ACCENT },
            { text: idiomInsights.memoryTip, bold: false, color: tipCol },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          tipCol
        )
      );
    }
    if (options.showGrammarNote && idiomInsights.patternLabel) {
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '語法・形: ', bold: true, color: C_ACCENT },
            {
              text: `${idiomInsights.patternLabel}${idiomInsights.examTip ? ` — ${idiomInsights.examTip}` : ''}`,
              bold: false,
              color: C_MUTED,
            },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
  } else if (isSyntax && syntaxInsights) {
    if (options.showSynAnt !== false && syntaxInsights.synonyms.length > 0) {
      const synStr = syntaxInsights.synonyms
        .slice(0, 4)
        .map(s => (s.meaning ? `${s.phrase} (${s.meaning})` : s.phrase))
        .join(' / ');
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '似た構文・言い換え: ', bold: true, color: C_ACCENT },
            { text: synStr, bold: false, color: C_MUTED },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
    if (options.showSynAnt !== false && syntaxInsights.antonyms.length > 0) {
      const antStr = syntaxInsights.antonyms
        .slice(0, 4)
        .map(a => (a.meaning ? `${a.phrase} (${a.meaning})` : a.phrase))
        .join(' / ');
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '対義・対比構文: ', bold: true, color: C_CRIMSON },
            { text: antStr, bold: false, color: C_MUTED },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
    if (options.showMemoryTip && syntaxInsights.memoryTip) {
      const tipCol = options.redSheetMode === 'all_meaning' ? C_RED : C_MUTED;
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '構造・覚え方: ', bold: true, color: C_ACCENT },
            { text: syntaxInsights.memoryTip, bold: false, color: tipCol },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          tipCol
        )
      );
    }
    if (options.showGrammarNote && syntaxInsights.patternLabel) {
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '分類・ポイント: ', bold: true, color: C_ACCENT },
            {
              text: `${syntaxInsights.patternLabel}${syntaxInsights.examTip ? ` — ${syntaxInsights.examTip}` : ''}`,
              bold: false,
              color: C_MUTED,
            },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
  } else if (insights) {
    if (options.showMemoryTip && insights.memoryTip) {
      const tipCol = options.redSheetMode === 'all_meaning' ? C_RED : C_MUTED;
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '覚え方: ', bold: true, color: C_ACCENT },
            { text: insights.memoryTip, bold: false, color: tipCol },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          tipCol
        )
      );
    }

    if (options.showGrammarNote && insights.grammarNote) {
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '語法: ', bold: true, color: C_ACCENT },
            { text: insights.grammarNote, bold: false, color: C_MUTED },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }

    if (options.showDerivatives && insights.derivatives.length > 0) {
      const derivStr = insights.derivatives
        .slice(0, 3)
        .map(d => `${d.pos} ${d.word} (${d.meaning})`)
        .join(' / ');
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '派生語: ', bold: true, color: C_ACCENT },
            { text: derivStr, bold: false, color: C_MUTED },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }

    if (options.showIdioms && insights.idioms.length > 0) {
      const idiomStr = insights.idioms
        .slice(0, 2)
        .map(id => `${id.phrase}: ${id.meaning}`)
        .join(' / ');
      extraBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '熟語: ', bold: true, color: C_ACCENT },
            { text: idiomStr, bold: false, color: C_MUTED },
          ],
          innerW,
          metaFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
  }

  let totalH = padY * 2 + sumLinesHeight(headerLines);
  if (meaningBlocks.length > 0) {
    totalH += 1.0;
    for (const blk of meaningBlocks) {
      totalH += sumLinesHeight(blk) + 0.5;
    }
  }
  if (exampleBlocks.length > 0) {
    totalH += 1.8;
    for (const ex of exampleBlocks) {
      if (ex.enLines) totalH += sumLinesHeight(ex.enLines);
      if (ex.jpLines) totalH += sumLinesHeight(ex.jpLines) + 0.35;
      totalH += 0.7;
    }
  }
  if (extraBlocks.length > 0) {
    totalH += 1.5;
    for (const blk of extraBlocks) {
      totalH += sumLinesHeight(blk) + 0.6;
    }
  }

  return {
    word,
    height: totalH,
    draw: (rec, x, y, w, h) => {
      rec.drawRoundRect(x, y, w, h, 2.0, C_WHITE, C_BORDER_GRAY, 0.26);
      let curY = y + padY;

      if (options.showCheckboxes) {
        const boxSize = 2.7 * Math.min(1.1, Math.max(0.85, s));
        const gap = 1.0;
        const startBx = x + w - padX - (boxSize * 3 + gap * 2);
        const by = curY + 0.7;
        for (let b = 0; b < 3; b++) {
          rec.drawRoundRect(
            startBx + b * (boxSize + gap),
            by,
            boxSize,
            boxSize,
            0.5,
            C_WHITE,
            C_BOX_BORDER,
            0.24
          );
        }
      }

      curY = drawWrappedLines(rec, headerLines, x + padX, curY);

      if (meaningBlocks.length > 0) {
        curY += 1.0;
        for (const blk of meaningBlocks) {
          curY = drawWrappedLines(rec, blk, x + padX, curY);
          curY += 0.5;
        }
      }

      if (exampleBlocks.length > 0) {
        curY += 0.85;
        rec.drawLine(x + padX, curY, x + w - padX, curY, C_BORDER_SOFT, 0.2);
        curY += 0.95;

        for (const ex of exampleBlocks) {
          if (ex.enLines) {
            curY = drawWrappedLines(rec, ex.enLines, x + padX, curY);
          }
          if (ex.jpLines) {
            curY += 0.35;
            curY = drawWrappedLines(rec, ex.jpLines, x + padX, curY);
          }
          curY += 0.7;
        }
      }

      if (extraBlocks.length > 0) {
        curY += 0.7;
        rec.drawLine(x + padX, curY, x + w - padX, curY, C_BORDER_SOFT, 0.18);
        curY += 0.8;

        for (const blk of extraBlocks) {
          curY = drawWrappedLines(rec, blk, x + padX, curY);
          curY += 0.6;
        }
      }
    },
  };
}

export async function buildWordbookPreviewPages(
  words: WordItem[],
  options: WordbookPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<{ pages: PdfBuiltPage[]; totalWords: number }> {
  if (words.length === 0) return { pages: [], totalWords: 0 };
  const measurer = await getMeasureContext();
  if (callbacks.isCancelled?.()) return { pages: [], totalWords: 0 };

  const metrics = getDensityMetrics(options.density);

  type RowUnit = {
    height: number;
    draw: (rec: OpRecorder, y: number) => void;
  };
  const rows: RowUnit[] = [];

  if (options.layout === 'detailed_1col') {
    for (const w of words) {
      const card = buildMeasuredWordCard(measurer, w, CONTENT_W, options, metrics);
      rows.push({
        height: card.height,
        draw: (rec, y) => card.draw(rec, MARGIN_X, y, CONTENT_W, card.height),
      });
    }
  } else {
    const colW = (CONTENT_W - metrics.colGap) / 2;
    for (let i = 0; i < words.length; i += 2) {
      const left = buildMeasuredWordCard(measurer, words[i], colW, options, metrics);
      const right = words[i + 1]
        ? buildMeasuredWordCard(measurer, words[i + 1], colW, options, metrics)
        : null;
      const rowH = Math.max(left.height, right?.height || 0);
      rows.push({
        height: rowH,
        draw: (rec, y) => {
          left.draw(rec, MARGIN_X, y, colW, rowH);
          if (right) {
            right.draw(rec, MARGIN_X + colW + metrics.colGap, y, colW, rowH);
          }
        },
      });
    }
  }

  const pageRows: RowUnit[][] = [];
  let currentPage: RowUnit[] = [];
  let usedH = 0;

  for (const row of rows) {
    const bounds = getBodyBounds(pageRows.length === 0);
    const maxH = bounds.bottomY - bounds.topY;
    const addH = currentPage.length === 0 ? row.height : row.height + metrics.cardGap;

    if (currentPage.length > 0 && usedH + addH > maxH) {
      pageRows.push(currentPage);
      currentPage = [row];
      usedH = row.height;
    } else {
      currentPage.push(row);
      usedH += addH;
    }
  }
  if (currentPage.length > 0) {
    pageRows.push(currentPage);
  }

  const totalPages = pageRows.length;
  const dateStr = new Date().toLocaleDateString('ja-JP');
  const pages: PdfBuiltPage[] = [];

  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    if (callbacks.isCancelled?.()) return { pages: [], totalWords: words.length };
    const rec = new OpRecorder(measurer);
    const isIdiomDoc = options.dataset === 'idioms';
    const isSyntaxDoc = options.dataset === 'syntax';
    let y = drawPageChrome(rec, {
      pageIndex: pIdx,
      totalPages,
      eyebrow: isSyntaxDoc
        ? 'LEAPEST SYNTAX WORKSHEET'
        : isIdiomDoc
        ? 'LEAPEST IDIOM WORKSHEET'
        : 'LEAPEST VOCABULARY WORKSHEET',
      title: options.title,
      rightMeta: `全 ${words.length} ${isSyntaxDoc ? '構文' : isIdiomDoc ? '熟語' : '語'} / ${dateStr}`,
      footerLeft: `Leapest ${isSyntaxDoc ? '英語構文帳' : isIdiomDoc ? '英熟語帳' : '単語帳'} · ${options.title}`,
      isFirstSectionPage: pIdx === 0,
    });

    for (const row of pageRows[pIdx]) {
      row.draw(rec, y);
      y += row.height + metrics.cardGap;
    }

    pages.push({ pageIndex: pIdx, sectionKind: 'wordbook', ops: rec.ops });
  }

  return { pages, totalWords: words.length };
}

// ============================================================================
// MINI-QUIZ DISPLAY-LIST BUILDER (8 FORMATS + LARGE ANSWER BOXES + ANSWER KEY)
// ============================================================================

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getCleanConciseMeaning(word: WordItem): string {
  const entries = parseWordEntries(word);
  if (entries.length === 0) return stripWordMarkup(word.meaning);
  return entries
    .slice(0, 2)
    .map(e => stripWordMarkup(`${e.posTag ? `${e.posTag} ` : ''}${e.meaningText}`))
    .join(' ／ ');
}

function getFirstPosTag(word: WordItem): string {
  const entries = parseWordEntries(word);
  return entries[0]?.posTag || '';
}

function buildSpellingHintPattern(target: string): string {
  const clean = stripWordMarkup(target).trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const maskedParts = words.map(w => {
    const letters = w.replace(/[^a-zA-Z0-9-]/g, '');
    if (letters.length <= 1) return w;
    const first = w[0];
    const underscores = Array.from({ length: Math.max(1, letters.length - 1) }, () => '_').join(' ');
    return `${first} ${underscores}`;
  });
  const totalLetters = clean.replace(/[^a-zA-Z]/g, '').length;
  return `${maskedParts.join('   ')}  (${totalLetters}文字)`;
}

function buildInitialClozeBlank(answerWord: string, showInitialHint: boolean): string {
  const clean = answerWord.trim();
  if (!showInitialHint || clean.length === 0) {
    return '(              )';
  }
  const lettersCount = clean.replace(/[^a-zA-Z]/g, '').length;
  const first = clean[0];
  return `( ${first}________ / ${lettersCount}文字 )`;
}

function extractExampleCloze(
  word: WordItem,
  showInitialHint: boolean,
  dataset?: StudyDataset
): {
  hasRealExample: boolean;
  blankedSentence: string;
  fullExampleEn: string | null;
  exampleJp: string | null;
  answerToken: string;
} {
  const entries = parseWordEntries(word);
  const baseWordClean = stripWordMarkup(word.word).trim();
  const exEntry = entries.find(e => e.exampleEn && e.exampleEn.trim().length > 4);

  if (exEntry && exEntry.exampleEn) {
    const highlightedRaw = exEntry.exampleEn.includes('**')
      ? exEntry.exampleEn
      : dataset === 'syntax'
      ? highlightSyntaxInExample(exEntry.exampleEn, word.word)
      : dataset === 'idioms'
      ? highlightIdiomInExample(exEntry.exampleEn, word.word)
      : exEntry.exampleEn;
    const rawEx = highlightedRaw.replace(/\\/g, '').trim();
    const fullClean = stripWordMarkup(rawEx);
    const jpClean = exEntry.exampleJp ? stripWordMarkup(exEntry.exampleJp) : getCleanConciseMeaning(word);

    const boldMatches = Array.from(rawEx.matchAll(/\*\*([^*]+)\*\*/g))
      .map(m => m[1].trim())
      .filter(Boolean);
    if (boldMatches.length > 0) {
      const answerToken = boldMatches.join(' ... ');
      const blankedSentence = rawEx.replace(/\*\*([^*]+)\*\*/g, (_, inner) =>
        buildInitialClozeBlank(String(inner).trim(), showInitialHint)
      );
      return {
        hasRealExample: true,
        blankedSentence: stripWordMarkup(blankedSentence),
        fullExampleEn: fullClean,
        exampleJp: jpClean,
        answerToken,
      };
    }

    if (baseWordClean.includes(' ')) {
      const blanked = buildBlankedExample(fullClean, baseWordClean);
      if (blanked.includes('______')) {
        const blank = showInitialHint
          ? buildInitialClozeBlank(baseWordClean, true)
          : '(                        )';
        return {
          hasRealExample: true,
          blankedSentence: blanked.replace('______', blank),
          fullExampleEn: fullClean,
          exampleJp: jpClean,
          answerToken: baseWordClean,
        };
      }
    }

    const firstWord = baseWordClean.split(/\s+/)[0].toLowerCase();
    const stem = firstWord.length > 4 ? firstWord.slice(0, firstWord.length - 1) : firstWord;
    const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b(${escaped}[a-zA-Z]*)\\b`, 'i');
    const stemMatch = fullClean.match(regex);
    if (stemMatch && stemMatch[1]) {
      const answerToken = stemMatch[1];
      const blank = buildInitialClozeBlank(answerToken, showInitialHint);
      const blankedSentence = fullClean.replace(regex, blank);
      return {
        hasRealExample: true,
        blankedSentence,
        fullExampleEn: fullClean,
        exampleJp: jpClean,
        answerToken,
      };
    }

    return {
      hasRealExample: true,
      blankedSentence: `${fullClean}  ${buildInitialClozeBlank(baseWordClean, showInitialHint)}`,
      fullExampleEn: fullClean,
      exampleJp: jpClean,
      answerToken: baseWordClean,
    };
  }

  const insights = getWordInsights(word);
  const firstMeaning = getCleanConciseMeaning(word);
  const idiom = insights.idioms.find(id =>
    id.phrase.toLowerCase().includes(baseWordClean.toLowerCase())
  );
  if (idiom) {
    const escaped = baseWordClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const blanked = idiom.phrase.replace(
      new RegExp(`\\b${escaped}\\b`, 'i'),
      buildInitialClozeBlank(baseWordClean, showInitialHint)
    );
    return {
      hasRealExample: false,
      blankedSentence: `表現空欄: ${blanked}`,
      fullExampleEn: idiom.phrase,
      exampleJp: idiom.meaning || firstMeaning,
      answerToken: baseWordClean,
    };
  }

  return {
    hasRealExample: false,
    blankedSentence: `空欄に当てはまる英単語: ${buildInitialClozeBlank(baseWordClean, showInitialHint)}`,
    fullExampleEn: null,
    exampleJp: firstMeaning,
    answerToken: baseWordClean,
  };
}

interface GeneratedQuizQuestion {
  qNum: number;
  word: WordItem;
  sectionType: ComprehensiveSectionType;
  promptTitle: string;
  promptSub?: string;
  choices?: Array<{ label: string; text: string; isCorrect: boolean }>;
  bankCode?: string;
  answerText: string;
  extraExplanation?: string;
  fullExampleEn?: string | null;
  fullExampleJp?: string | null;
}

interface QuizRenderBlock {
  kind: 'section_header' | 'word_bank' | 'question';
  sectionTitle?: string;
  sectionSub?: string;
  bankItems?: Array<{ code: string; word: string }>;
  question?: GeneratedQuizQuestion;
}

const SECTION_META: Record<ComprehensiveSectionType, { title: string; subtitle: string }> = {
  mcq_en_to_jp: {
    title: '4択クイズ (英語 → 日本語)',
    subtitle: '次の英単語の意味として最も適切なものをア〜エから1つ選び、右の解答欄に記入しなさい。',
  },
  mcq_jp_to_en: {
    title: '4択クイズ (日本語 → 英語)',
    subtitle: '次の意味に当てはまる英単語をア〜エから1つ選び、右の解答欄に記入しなさい。',
  },
  example_cloze_write: {
    title: '例文の英単語穴埋め (記述式)',
    subtitle: '文脈に合う適切な英単語を解答欄に記入しなさい。',
  },
  example_cloze_bank: {
    title: '例文の英単語穴埋め (語群選択式)',
    subtitle: '下の語群から最も適切な英単語を選び、記号または英単語を解答欄に記入しなさい。',
  },
  written_en_to_jp: {
    title: '意味記述テスト (英語 → 日本語)',
    subtitle: '次の英単語の日本語訳を解答欄に書きなさい。',
  },
  written_jp_to_en: {
    title: '英単語記述テスト (日本語 → 英語)',
    subtitle: '次の意味を表す英単語を解答欄に書きなさい。',
  },
  spelling_hint: {
    title: '頭文字・文字数ヒント付きスペルテスト',
    subtitle: '日本語訳と頭文字・文字数ヒントを参考に、正しい英単語を解答欄に綴りなさい。',
  },
};

function buildMcqOptions(
  target: WordItem,
  pool: WordItem[],
  direction: 'en_to_jp' | 'jp_to_en'
): Array<{ label: string; text: string; isCorrect: boolean }> {
  const labels = ['ア', 'イ', 'ウ', 'エ'];

  if (direction === 'en_to_jp') {
    const { distractors, optionLabelOverrides } = buildTrickyWordMeaningSelection(
      target,
      pool,
      3,
      'hard',
      false
    );
    const combined = shuffleArray([
      { word: target, isCorrect: true },
      ...distractors.map(d => ({ word: d, isCorrect: false })),
    ]);
    return combined.map((item, idx) => ({
      label: labels[idx] || String(idx + 1),
      text: item.isCorrect
        ? formatWordMeaningOption(item.word)
        : optionLabelOverrides[item.word.id] ?? formatWordMeaningOption(item.word),
      isCorrect: item.isCorrect,
    }));
  }

  const getVal = (w: WordItem) => stripWordMarkup(w.word);
  const { distractors, optionLabelOverrides } = buildTrickyWordEnglishSelection(
    target,
    pool,
    'pdf_jp_to_en',
    3,
    'hard',
    false
  );

  const combined = shuffleArray([
    { word: target, isCorrect: true },
    ...distractors.map(d => ({ word: d, isCorrect: false })),
  ]);

  return combined.map((item, idx) => ({
    label: labels[idx] || String(idx + 1),
    text: item.isCorrect
      ? getVal(item.word)
      : optionLabelOverrides[item.word.id] ?? getVal(item.word),
    isCorrect: item.isCorrect,
  }));
}

function buildQuizPlan(
  scopeWords: WordItem[],
  allWords: WordItem[],
  options: QuizPdfOptions
): { questions: GeneratedQuizQuestion[]; blocks: QuizRenderBlock[] } {
  const distractorPool = allWords.length >= 16 ? allWords : scopeWords;
  const maxQ = Math.min(scopeWords.length, Math.max(1, options.questionCount));
  const baseList = options.shuffleQuestions ? shuffleArray(scopeWords) : [...scopeWords];

  const isWordWithExample = (w: WordItem) =>
    parseWordEntries(w).some(e => e.exampleEn && e.exampleEn.trim().length > 4);

  const activeSections: ComprehensiveSectionType[] =
    options.format === 'comprehensive'
      ? options.comprehensiveSections.length > 0
        ? options.comprehensiveSections
        : ['mcq_en_to_jp', 'example_cloze_bank', 'written_jp_to_en', 'spelling_hint']
      : [options.format];

  const withEx = baseList.filter(isWordWithExample);
  const withoutEx = baseList.filter(w => !isWordWithExample(w));
  const orderedPool = [...withEx, ...withoutEx].slice(0, maxQ);

  const sectionBuckets = new Map<ComprehensiveSectionType, WordItem[]>();
  activeSections.forEach(sec => sectionBuckets.set(sec, []));

  const clozeSections = activeSections.filter(
    s => s === 'example_cloze_bank' || s === 'example_cloze_write'
  );
  const otherSections = activeSections.filter(
    s => s !== 'example_cloze_bank' && s !== 'example_cloze_write'
  );

  const remaining = [...orderedPool];
  if (clozeSections.length > 0) {
    const targetPerCloze = Math.max(1, Math.floor(orderedPool.length / activeSections.length));
    for (const cSec of clozeSections) {
      const bucket = sectionBuckets.get(cSec)!;
      for (let k = 0; k < targetPerCloze && remaining.length > 0; k++) {
        bucket.push(remaining.shift()!);
      }
    }
  }
  if (otherSections.length > 0) {
    let idx = 0;
    while (remaining.length > 0) {
      const sec = otherSections[idx % otherSections.length];
      sectionBuckets.get(sec)!.push(remaining.shift()!);
      idx++;
    }
  } else {
    let idx = 0;
    while (remaining.length > 0) {
      const sec = clozeSections[idx % clozeSections.length];
      sectionBuckets.get(sec)!.push(remaining.shift()!);
      idx++;
    }
  }

  const questions: GeneratedQuizQuestion[] = [];
  const blocks: QuizRenderBlock[] = [];
  let qCounter = 1;

  activeSections.forEach((sec, sIdx) => {
    const bucket = sectionBuckets.get(sec) || [];
    if (bucket.length === 0) return;

    const meta = SECTION_META[sec];
    const itemTerm =
      options.dataset === 'syntax' ? '英語構文' : options.dataset === 'idioms' ? '英熟語' : '英単語';
    let sub = meta.subtitle.replace(/英単語/g, itemTerm);
    if (
      (sec === 'example_cloze_bank' || sec === 'example_cloze_write') &&
      !options.clozeShowWordBank &&
      sec === 'example_cloze_bank'
    ) {
      sub = SECTION_META.example_cloze_write.subtitle.replace(/英単語/g, itemTerm);
    }

    if (activeSections.length > 1 || sec === 'example_cloze_bank' || sec === 'example_cloze_write') {
      const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][sIdx] || String(sIdx + 1);
      blocks.push({
        kind: 'section_header',
        sectionTitle:
          activeSections.length > 1
            ? `大問 ${roman} : ${meta.title.replace(/英単語/g, itemTerm)}`
            : meta.title.replace(/英単語/g, itemTerm),
        sectionSub: sub,
      });
    }

    const useBank =
      (sec === 'example_cloze_bank' && options.clozeShowWordBank) ||
      (sec === 'example_cloze_write' && options.clozeShowWordBank);
    const chunkSize = useBank ? 10 : bucket.length;

    for (let start = 0; start < bucket.length; start += chunkSize) {
      const chunk = bucket.slice(start, start + chunkSize);
      const chunkBuilt: Array<{
        word: WordItem;
        cloze: ReturnType<typeof extractExampleCloze>;
        qNum: number;
      }> = [];

      for (const w of chunk) {
        chunkBuilt.push({
          word: w,
          cloze: extractExampleCloze(w, options.clozeShowInitialHint, options.dataset),
          qNum: qCounter++,
        });
      }

      const bankCodeMap = new Map<number, string>();
      if (useBank && (sec === 'example_cloze_bank' || sec === 'example_cloze_write')) {
        const extraDesired = chunkBuilt.length >= 3 ? 2 : chunkBuilt.length >= 1 ? 1 : 0;
        const dummyTokens = pickTrickyWordBankExtras(
          chunkBuilt.map(c => ({ word: c.word, answerToken: c.cloze.answerToken })),
          distractorPool,
          extraDesired
        );
        const bankPool = shuffleArray([
          ...chunkBuilt.map(item => ({ qNum: item.qNum as number | null, word: item.cloze.answerToken })),
          ...dummyTokens.map(tok => ({ qNum: null as number | null, word: tok })),
        ]);
        const bankItems = bankPool.map((entry, idx) => {
          const code = String.fromCharCode(65 + idx);
          if (entry.qNum !== null) {
            bankCodeMap.set(entry.qNum, code);
          }
          return { code, word: entry.word };
        });
        blocks.push({ kind: 'word_bank', bankItems });
      }

      for (const item of chunkBuilt) {
        const { word, cloze, qNum } = item;
        const cleanWord = stripWordMarkup(word.word);
        const conciseMeaning = getCleanConciseMeaning(word);
        const pos = getFirstPosTag(word);
        const insights =
          options.dataset === 'syntax'
            ? getSyntaxInsights(word)
            : options.dataset === 'idioms'
            ? getIdiomInsights(word)
            : getWordInsights(word);
        const entries = parseWordEntries(word);
        const exEntry = entries.find(e => e.exampleEn) || entries[0];

        let q: GeneratedQuizQuestion;
        if (sec === 'mcq_en_to_jp' || sec === 'mcq_jp_to_en') {
          const dir = sec === 'mcq_en_to_jp' ? 'en_to_jp' : 'jp_to_en';
          const choices = buildMcqOptions(word, distractorPool, dir);
          const correctChoice = choices.find(c => c.isCorrect);
          q = {
            qNum,
            word,
            sectionType: sec,
            promptTitle: dir === 'en_to_jp' ? cleanWord : conciseMeaning,
            promptSub:
              dir === 'en_to_jp'
                ? pos
                  ? `品詞ヒント: ${pos}`
                  : undefined
                : undefined,
            choices,
            answerText: correctChoice
              ? `${correctChoice.label}. ${correctChoice.text}`
              : dir === 'en_to_jp'
              ? conciseMeaning
              : cleanWord,
            extraExplanation: insights.memoryTip,
            fullExampleEn: exEntry?.exampleEn ? stripWordMarkup(exEntry.exampleEn) : null,
            fullExampleJp: exEntry?.exampleJp ? stripWordMarkup(exEntry.exampleJp) : null,
          };
        } else if (sec === 'example_cloze_bank' || sec === 'example_cloze_write') {
          const code = bankCodeMap.get(qNum);
          q = {
            qNum,
            word,
            sectionType: sec,
            promptTitle: cloze.blankedSentence,
            promptSub: options.clozeShowJpHint && cloze.exampleJp ? `訳: ${cloze.exampleJp}` : undefined,
            bankCode: code,
            answerText: code ? `[${code}] ${cloze.answerToken}` : cloze.answerToken,
            extraExplanation: `${conciseMeaning}${insights.memoryTip ? ` / ${insights.memoryTip}` : ''}`,
            fullExampleEn: cloze.fullExampleEn,
            fullExampleJp: cloze.exampleJp,
          };
        } else if (sec === 'written_en_to_jp') {
          q = {
            qNum,
            word,
            sectionType: sec,
            promptTitle: cleanWord,
            promptSub: pos ? `品詞: ${pos}` : undefined,
            answerText: conciseMeaning,
            extraExplanation: insights.memoryTip,
            fullExampleEn: exEntry?.exampleEn ? stripWordMarkup(exEntry.exampleEn) : null,
            fullExampleJp: exEntry?.exampleJp ? stripWordMarkup(exEntry.exampleJp) : null,
          };
        } else if (sec === 'written_jp_to_en') {
          q = {
            qNum,
            word,
            sectionType: sec,
            promptTitle: conciseMeaning,
            promptSub: pos ? `品詞: ${pos}` : undefined,
            answerText: cleanWord,
            extraExplanation: insights.memoryTip,
            fullExampleEn: exEntry?.exampleEn ? stripWordMarkup(exEntry.exampleEn) : null,
            fullExampleJp: exEntry?.exampleJp ? stripWordMarkup(exEntry.exampleJp) : null,
          };
        } else {
          q = {
            qNum,
            word,
            sectionType: sec,
            promptTitle: conciseMeaning,
            promptSub: `ヒント: ${buildSpellingHintPattern(cleanWord)}`,
            answerText: cleanWord,
            extraExplanation: insights.memoryTip,
            fullExampleEn: exEntry?.exampleEn ? stripWordMarkup(exEntry.exampleEn) : null,
            fullExampleJp: exEntry?.exampleJp ? stripWordMarkup(exEntry.exampleJp) : null,
          };
        }

        questions.push(q);
        blocks.push({ kind: 'question', question: q });
      }
    }
  });

  return { questions, blocks };
}

interface MeasuredQuizBlock {
  height: number;
  draw: (rec: OpRecorder, y: number) => void;
}

function measureQuizRenderBlock(
  measurer: PdfMeasurer,
  block: QuizRenderBlock,
  options: QuizPdfOptions,
  metrics: DensityMetrics
): MeasuredQuizBlock {
  const s = metrics.scale;
  const padX = metrics.cardPadX;
  const padY = metrics.cardPadY;
  const innerW = CONTENT_W - padX * 2;

  if (block.kind === 'section_header') {
    const titleFont = 10.2 * s;
    const subFont = 7.8 * s;
    const titleH = titleFont * PDF_MM_PER_PT * 1.38;
    const subLines = block.sectionSub
      ? layoutRuns(
          measurer,
          [{ text: block.sectionSub, color: C_MUTED }],
          CONTENT_W - 6,
          subFont,
          1.38,
          C_MUTED
        )
      : [];
    const totalH = 2.6 + titleH + sumLinesHeight(subLines) + 2.2;
    return {
      height: totalH,
      draw: (rec, y) => {
        rec.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.8, C_SEC_BG, C_SEC_BORDER, 0.28);
        rec.drawText(
          block.sectionTitle || '',
          MARGIN_X + 3.0,
          y + 2.2 + titleFont * PDF_MM_PER_PT * 0.85,
          titleFont,
          true,
          C_ACCENT
        );
        if (subLines.length > 0) {
          drawWrappedLines(rec, subLines, MARGIN_X + 3.0, y + 2.2 + titleH);
        }
      },
    };
  }

  if (block.kind === 'word_bank') {
    const items = block.bankItems || [];
    const bankFont = 9.0 * s;
    const bankLH = bankFont * PDF_MM_PER_PT * 1.5;
    const cols = items.length <= 6 ? 2 : 3;
    const cellW = (innerW - 2.6 * (cols - 1)) / cols;
    const rowCount = Math.ceil(items.length / cols);
    const titleLineH = 5.0;
    const totalH = padY * 2 + titleLineH + rowCount * bankLH;

    return {
      height: totalH,
      draw: (rec, y) => {
        rec.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.8, C_BG_SOFT, C_BOX_BORDER, 0.28);
        rec.drawText('WORD BANK（語群）', MARGIN_X + padX, y + padY + 2.6, 7.6 * s, true, C_ACCENT);

        const gridTop = y + padY + titleLineH;
        items.forEach((it, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const cx = MARGIN_X + padX + c * (cellW + 2.6);
          const cy = gridTop + r * bankLH;
          const baseY = cy + bankFont * PDF_MM_PER_PT * 0.85;
          const codeStr = `[${it.code}] `;
          rec.drawText(codeStr, cx, baseY, bankFont, true, C_ACCENT);
          const cw = rec.measurer.measureMixed(codeStr, bankFont, true);
          rec.drawText(it.word, cx + cw, baseY, bankFont, true, C_DARK);
        });
      },
    };
  }

  const q = block.question!;
  const hasChoices = Boolean(q.choices && q.choices.length > 0);
  const qFont = 10.0 * s;
  const subFont = 8.4 * s;
  const choiceFont = 8.8 * s;

  const mcqRightReserve = hasChoices ? metrics.mcqBoxW + 3.5 : 0;
  const promptW = innerW - mcqRightReserve;

  const headRuns: TextRun[] = [{ text: `Q${q.qNum}. `, bold: true, color: C_ACCENT }];
  if (options.showWordNumbers) {
    headRuns.push({ text: `[No.${q.word.id}] `, bold: false, color: C_LIGHT });
  }
  headRuns.push({ text: q.promptTitle, bold: true, color: C_DARK });
  const headLines = layoutRuns(measurer, headRuns, promptW, qFont, metrics.lineHeightRatio, C_DARK);

  const subLines = q.promptSub
    ? layoutRuns(
        measurer,
        [{ text: q.promptSub, bold: false, color: C_MUTED }],
        promptW - 2.2,
        subFont,
        metrics.lineHeightRatio,
        C_MUTED
      )
    : [];

  let choicesH = 0;
  let choiceGridLines: Array<{ label: string; lines: WrappedLine[] }> = [];
  if (hasChoices && q.choices) {
    const choiceW = (promptW - 5.0) / 2;
    choiceGridLines = q.choices.map(c => ({
      label: c.label,
      lines: layoutRuns(
        measurer,
        [
          { text: `(${c.label}) `, bold: true, color: C_ACCENT },
          { text: c.text, bold: false, color: C_BODY },
        ],
        choiceW,
        choiceFont,
        metrics.lineHeightRatio,
        C_BODY
      ),
    }));
    const row1H = Math.max(
      sumLinesHeight(choiceGridLines[0]?.lines || []),
      sumLinesHeight(choiceGridLines[1]?.lines || [])
    );
    const row2H = Math.max(
      sumLinesHeight(choiceGridLines[2]?.lines || []),
      sumLinesHeight(choiceGridLines[3]?.lines || [])
    );
    choicesH = row1H + row2H + 2.2;
  }

  const needsFullAnswerBox = !hasChoices;
  const fullBoxGapTop = needsFullAnswerBox ? 2.0 : 0;
  const fullBoxH = needsFullAnswerBox ? metrics.answerBoxH : 0;

  let contentH = padY * 2 + sumLinesHeight(headLines);
  if (subLines.length > 0) {
    contentH += 1.0 + sumLinesHeight(subLines);
  }
  if (choicesH > 0) {
    contentH += 1.6 + choicesH;
  }
  if (needsFullAnswerBox) {
    contentH += fullBoxGapTop + fullBoxH;
  }

  const totalH = hasChoices ? Math.max(contentH, padY * 2 + metrics.mcqBoxH) : contentH;

  const boxLabel =
    q.sectionType === 'example_cloze_bank' && options.clozeShowWordBank
      ? '解答欄（記号または英単語）'
      : '解答欄';

  return {
    height: totalH,
    draw: (rec, y) => {
      rec.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.9, C_WHITE, C_BORDER_GRAY, 0.26);
      let cy = y + padY;
      cy = drawWrappedLines(rec, headLines, MARGIN_X + padX, cy);

      if (subLines.length > 0) {
        cy += 1.0;
        cy = drawWrappedLines(rec, subLines, MARGIN_X + padX + 2.0, cy);
      }

      if (choiceGridLines.length > 0) {
        cy += 1.6;
        const choiceW = (promptW - 5.0) / 2;
        const row1H = Math.max(
          sumLinesHeight(choiceGridLines[0]?.lines || []),
          sumLinesHeight(choiceGridLines[1]?.lines || [])
        );
        drawWrappedLines(rec, choiceGridLines[0].lines, MARGIN_X + padX + 1.5, cy);
        if (choiceGridLines[1]) {
          drawWrappedLines(rec, choiceGridLines[1].lines, MARGIN_X + padX + 4.2 + choiceW, cy);
        }
        cy += row1H + 1.1;
        if (choiceGridLines[2]) {
          drawWrappedLines(rec, choiceGridLines[2].lines, MARGIN_X + padX + 1.5, cy);
        }
        if (choiceGridLines[3]) {
          drawWrappedLines(rec, choiceGridLines[3].lines, MARGIN_X + padX + 4.2 + choiceW, cy);
        }

        const abX = MARGIN_X + CONTENT_W - padX - metrics.mcqBoxW;
        const abY = y + (totalH - metrics.mcqBoxH) / 2;
        rec.drawRoundRect(
          abX,
          abY,
          metrics.mcqBoxW,
          metrics.mcqBoxH,
          1.5,
          C_BG_ANSWER_BOX,
          C_BOX_BORDER,
          0.32
        );
        rec.drawText('解答', abX + 1.6, abY + 3.2, 6.6 * Math.min(1.05, s), true, C_LIGHT);
      }

      if (needsFullAnswerBox) {
        const abY = y + totalH - padY - fullBoxH;
        rec.drawRoundRect(
          MARGIN_X + padX,
          abY,
          innerW,
          fullBoxH,
          1.5,
          C_BG_ANSWER_BOX,
          C_BOX_BORDER,
          0.32
        );
        rec.drawText(boxLabel, MARGIN_X + padX + 2.0, abY + 3.3, 6.8 * Math.min(1.05, s), true, C_LIGHT);
      }
    },
  };
}

function measureAnswerRow(
  measurer: PdfMeasurer,
  q: GeneratedQuizQuestion,
  options: QuizPdfOptions,
  metrics: DensityMetrics
): MeasuredQuizBlock {
  const s = metrics.scale;
  const padX = metrics.cardPadX;
  const padY = Math.max(1.8, metrics.cardPadY * 0.8);
  const innerW = CONTENT_W - padX * 2;
  const ansFont = 9.3 * s;
  const supFont = 8.0 * s;

  const ansInk = options.answerRedSheet ? C_RED : C_CRIMSON;
  const mainRuns: TextRun[] = [
    { text: `Q${q.qNum}. `, bold: true, color: C_ACCENT },
    { text: stripWordMarkup(q.word.word), bold: true, color: C_DARK },
    { text: '  →  ', bold: false, color: C_LIGHT },
    { text: q.answerText, bold: true, color: ansInk },
  ];
  const mainLines = layoutRuns(measurer, mainRuns, innerW, ansFont, metrics.lineHeightRatio, C_DARK);

  const supBlocks: WrappedLine[][] = [];
  if (options.answerIncludeExamples) {
    if (q.fullExampleEn) {
      supBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '例文: ', bold: true, color: C_ACCENT },
            { text: q.fullExampleEn, bold: false, color: C_BODY },
          ],
          innerW - 2.6,
          supFont,
          metrics.lineHeightRatio,
          C_BODY
        )
      );
    }
    if (q.fullExampleJp) {
      supBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '和訳: ', bold: true, color: C_MUTED },
            {
              text: q.fullExampleJp,
              bold: false,
              color: options.answerRedSheet ? C_RED : C_MUTED,
            },
          ],
          innerW - 2.6,
          supFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
    if (q.extraExplanation) {
      supBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '補足: ', bold: true, color: C_MUTED },
            { text: q.extraExplanation, bold: false, color: C_MUTED },
          ],
          innerW - 2.6,
          supFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
  }

  let totalH = padY * 2 + sumLinesHeight(mainLines);
  if (supBlocks.length > 0) {
    totalH += 1.0;
    for (const blk of supBlocks) {
      totalH += sumLinesHeight(blk) + 0.4;
    }
  }

  return {
    height: totalH,
    draw: (rec, y) => {
      rec.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.7, C_WHITE, C_BORDER_GRAY, 0.24);
      let cy = y + padY;
      cy = drawWrappedLines(rec, mainLines, MARGIN_X + padX, cy);
      if (supBlocks.length > 0) {
        cy += 1.0;
        for (const blk of supBlocks) {
          cy = drawWrappedLines(rec, blk, MARGIN_X + padX + 2.2, cy);
          cy += 0.4;
        }
      }
    },
  };
}

export async function buildQuizPreviewPages(
  scopeWords: WordItem[],
  allWords: WordItem[],
  options: QuizPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<{
  pages: PdfBuiltPage[];
  questionCount: number;
  answerStartPageIndex: number | null;
}> {
  if (scopeWords.length === 0) {
    return { pages: [], questionCount: 0, answerStartPageIndex: null };
  }
  const measurer = await getMeasureContext();
  if (callbacks.isCancelled?.()) {
    return { pages: [], questionCount: 0, answerStartPageIndex: null };
  }

  const { questions, blocks } = buildQuizPlan(scopeWords, allWords, options);
  if (questions.length === 0) {
    return { pages: [], questionCount: 0, answerStartPageIndex: null };
  }

  const metrics = getDensityMetrics(options.density);
  const measuredQBlocks = blocks.map(b => measureQuizRenderBlock(measurer, b, options, metrics));

  const questionPages: MeasuredQuizBlock[][] = [];
  let curPage: MeasuredQuizBlock[] = [];
  let usedH = 0;

  for (const blk of measuredQBlocks) {
    const bounds = getBodyBounds(questionPages.length === 0, options.showNameHeader);
    const maxH = bounds.bottomY - bounds.topY;
    const addH = curPage.length === 0 ? blk.height : blk.height + metrics.qGap;
    if (curPage.length > 0 && usedH + addH > maxH) {
      questionPages.push(curPage);
      curPage = [blk];
      usedH = blk.height;
    } else {
      curPage.push(blk);
      usedH += addH;
    }
  }
  if (curPage.length > 0) {
    questionPages.push(curPage);
  }

  const answerPages: MeasuredQuizBlock[][] = [];
  const ansGap = Math.max(1.6, metrics.qGap * 0.75);
  if (options.includeAnswerPage) {
    const measuredAnswers = questions.map(q => measureAnswerRow(measurer, q, options, metrics));
    let curAnsPage: MeasuredQuizBlock[] = [];
    let ansUsedH = 0;
    for (const ans of measuredAnswers) {
      const bounds = getBodyBounds(answerPages.length === 0, false);
      const maxH = bounds.bottomY - bounds.topY;
      const addH = curAnsPage.length === 0 ? ans.height : ans.height + ansGap;
      if (curAnsPage.length > 0 && ansUsedH + addH > maxH) {
        answerPages.push(curAnsPage);
        curAnsPage = [ans];
        ansUsedH = ans.height;
      } else {
        curAnsPage.push(ans);
        ansUsedH += addH;
      }
    }
    if (curAnsPage.length > 0) {
      answerPages.push(curAnsPage);
    }
  }

  const totalPages = questionPages.length + answerPages.length;
  const dateStr = new Date().toLocaleDateString('ja-JP');
  const pages: PdfBuiltPage[] = [];

  for (let pIdx = 0; pIdx < questionPages.length; pIdx++) {
    if (callbacks.isCancelled?.()) {
      return { pages: [], questionCount: questions.length, answerStartPageIndex: null };
    }
    const rec = new OpRecorder(measurer);
    const isIdiomQuiz = options.dataset === 'idioms';
    const isSyntaxQuiz = options.dataset === 'syntax';
    let y = drawPageChrome(rec, {
      pageIndex: pIdx,
      totalPages,
      eyebrow: isSyntaxQuiz
        ? 'LEAPEST SYNTAX MINI-TEST · 問題用紙'
        : isIdiomQuiz
        ? 'LEAPEST IDIOM MINI-TEST · 問題用紙'
        : 'LEAPEST MINI-TEST · 問題用紙',
      title: options.title,
      rightMeta: `全 ${questions.length} 問 / ${dateStr}`,
      footerLeft: `Leapest ${isSyntaxQuiz ? '英語構文小テスト問題' : isIdiomQuiz ? '英熟語小テスト問題' : '小テスト問題'} · ${options.title}`,
      isFirstSectionPage: pIdx === 0,
      nameHeaderBox: pIdx === 0 && options.showNameHeader,
    });
    for (const blk of questionPages[pIdx]) {
      blk.draw(rec, y);
      y += blk.height + metrics.qGap;
    }
    pages.push({ pageIndex: pIdx, sectionKind: 'quiz_questions', ops: rec.ops });
  }

  const answerStartPageIndex = answerPages.length > 0 ? questionPages.length : null;
  for (let aIdx = 0; aIdx < answerPages.length; aIdx++) {
    if (callbacks.isCancelled?.()) {
      return { pages: [], questionCount: questions.length, answerStartPageIndex };
    }
    const globalIdx = questionPages.length + aIdx;
    const rec = new OpRecorder(measurer);
    const isIdiomQuiz = options.dataset === 'idioms';
    const isSyntaxQuiz = options.dataset === 'syntax';
    const tagPrefix = isSyntaxQuiz ? 'SYNTAX ' : isIdiomQuiz ? 'IDIOM ' : '';
    let y = drawPageChrome(rec, {
      pageIndex: globalIdx,
      totalPages,
      eyebrow: options.answerRedSheet
        ? `LEAPEST ${tagPrefix}ANSWER KEY · 解答用紙（赤シート対応）`
        : `LEAPEST ${tagPrefix}ANSWER KEY · 解答・解説用紙`,
      title: `${options.title} — 解答`,
      rightMeta: `全 ${questions.length} 問 / ${dateStr}`,
      footerLeft: `Leapest ${isSyntaxQuiz ? '英語構文小テスト解答' : isIdiomQuiz ? '英熟語小テスト解答' : '小テスト解答'} · ${options.title}`,
      isFirstSectionPage: aIdx === 0,
      nameHeaderBox: false,
    });
    for (const ans of answerPages[aIdx]) {
      ans.draw(rec, y);
      y += ans.height + ansGap;
    }
    pages.push({ pageIndex: globalIdx, sectionKind: 'quiz_answers', ops: rec.ops });
  }

  return { pages, questionCount: questions.length, answerStartPageIndex };
}

// ============================================================================
// FAST VECTOR PDF SERIALIZER (STREAMS PRE-BUILT DISPLAY LIST TO jsPDF)
// ============================================================================

export async function exportBuiltPagesToPdf(
  pages: PdfBuiltPage[],
  filename: string,
  callbacks: PdfGenerationCallbacks = {}
): Promise<boolean> {
  if (pages.length === 0) return false;
  callbacks.onProgress?.(0, pages.length, 'フォントを準備中');

  const fonts = await loadFontPayload();
  if (callbacks.isCancelled?.()) return false;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  registerFontsOnPdf(pdf, fonts);

  let curFamily: string | null = null;
  let curBold: boolean | null = null;
  let curSizePt: number | null = null;
  let curColorHex: string | null = null;

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    if (callbacks.isCancelled?.()) return false;
    const page = pages[pIdx];
    callbacks.onProgress?.(
      pIdx + 1,
      pages.length,
      page.sectionKind === 'quiz_answers' ? '解答用紙を出力中' : 'PDFを出力中'
    );

    if (pIdx > 0) pdf.addPage();

    for (const op of page.ops) {
      if (op.kind === 'rect') {
        const fillRgb = op.fill ? HEX_TO_RGB.get(op.fill) : undefined;
        const strokeRgb = op.stroke ? HEX_TO_RGB.get(op.stroke) : undefined;
        let style: 'F' | 'S' | 'FD' = 'S';
        if (fillRgb && strokeRgb) style = 'FD';
        else if (fillRgb) style = 'F';
        else if (!strokeRgb) continue;

        if (fillRgb) pdf.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
        if (strokeRgb) {
          pdf.setDrawColor(strokeRgb[0], strokeRgb[1], strokeRgb[2]);
          pdf.setLineWidth(op.lineWidth);
        }
        pdf.roundedRect(op.x, op.y, op.w, op.h, op.r, op.r, style);
      } else if (op.kind === 'line') {
        const strokeRgb = HEX_TO_RGB.get(op.stroke) || C_BORDER_GRAY.rgb;
        pdf.setDrawColor(strokeRgb[0], strokeRgb[1], strokeRgb[2]);
        pdf.setLineWidth(op.lineWidth);
        pdf.line(op.x1, op.y1, op.x2, op.y2);
      } else {
        const fam = jsPdfFamilyName(op.fontRole);
        const effBold = op.fontRole === 'ipa' ? false : op.bold;
        if (curFamily !== fam || curBold !== effBold) {
          pdf.setFont(fam, effBold ? 'bold' : 'normal');
          curFamily = fam;
          curBold = effBold;
        }
        if (curSizePt !== op.fontSizePt) {
          pdf.setFontSize(op.fontSizePt);
          curSizePt = op.fontSizePt;
        }
        if (curColorHex !== op.color) {
          const rgb = HEX_TO_RGB.get(op.color) || C_BODY.rgb;
          pdf.setTextColor(rgb[0], rgb[1], rgb[2]);
          curColorHex = op.color;
        }
        if (op.italic) {
          const k = pdf.internal.scaleFactor;
          const pageH = pdf.internal.pageSize.getHeight();
          const ty = (pageH - op.baselineY) * k;
          const skew = 0.22;
          pdf.saveGraphicsState();
          pdf.setCurrentTransformationMatrix(pdf.Matrix(1, 0, skew, 1, -skew * ty, 0));
          pdf.text(op.text, op.x, op.baselineY);
          pdf.restoreGraphicsState();
        } else {
          pdf.text(op.text, op.x, op.baselineY);
        }
      }
    }

    if (pIdx % 10 === 9) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  if (callbacks.isCancelled?.()) return false;
  pdf.save(filename);
  return true;
}

export async function generateWordbookPdf(
  words: WordItem[],
  options: WordbookPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<boolean> {
  callbacks.onProgress?.(0, 1, 'ページ割りを計算中');
  const { pages } = await buildWordbookPreviewPages(words, options, callbacks);
  if (pages.length === 0 || callbacks.isCancelled?.()) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  const prefix =
    options.dataset === 'syntax'
      ? 'leapest_syntax'
      : options.dataset === 'idioms'
      ? 'leapest_idioms'
      : 'leapest_wordbook';
  return exportBuiltPagesToPdf(pages, `${prefix}_${stamp}.pdf`, callbacks);
}

export async function generateQuizPdf(
  scopeWords: WordItem[],
  allWords: WordItem[],
  options: QuizPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<boolean> {
  callbacks.onProgress?.(0, 1, '問題とページ割りを計算中');
  const { pages } = await buildQuizPreviewPages(scopeWords, allWords, options, callbacks);
  if (pages.length === 0 || callbacks.isCancelled?.()) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  const prefix =
    options.dataset === 'syntax'
      ? 'leapest_syntax_quiz'
      : options.dataset === 'idioms'
      ? 'leapest_idioms_quiz'
      : 'leapest_quiz';
  return exportBuiltPagesToPdf(pages, `${prefix}_${stamp}.pdf`, callbacks);
}

// ============================================================================
// RONHYO GRAMMAR SENTENCE LIST & QUIZ VECTOR PDF ENGINE
// ============================================================================

export type GrammarRedSheetMode = 'off' | 'bold_markers' | 'all_meaning' | 'all_english';

export interface GrammarListPdfOptions {
  title: string;
  layout: 'detailed_1col' | 'compact_2col';
  density: PdfDensity;
  redSheetMode: GrammarRedSheetMode;
  showNumber: boolean;
  showCheckboxes: boolean;
  showTopicTag: boolean;
  showMeaning: boolean;
  showSyntax: boolean;
  showNote: boolean;
}

export type GrammarQuizPdfFormat =
  | 'grammar_cloze_write'
  | 'grammar_cloze_bank'
  | 'grammar_scramble'
  | 'grammar_jp_to_en'
  | 'grammar_en_to_jp'
  | 'grammar_comprehensive';

export type GrammarComprehensiveSectionType = Exclude<
  GrammarQuizPdfFormat,
  'grammar_comprehensive'
>;

export interface GrammarQuizPdfOptions {
  title: string;
  format: GrammarQuizPdfFormat;
  questionCount: number;
  shuffleQuestions: boolean;
  density: PdfDensity;
  showNameHeader: boolean;
  showSentenceNumbers: boolean;
  clozeShowJpHint: boolean;
  clozeShowInitialHint: boolean;
  clozeShowWordBank: boolean;
  comprehensiveSections: GrammarComprehensiveSectionType[];
  includeAnswerPage: boolean;
  answerRedSheet: boolean;
  answerIncludeNotes: boolean;
}

interface MeasuredGrammarCard {
  item: GrammarSentenceItem;
  height: number;
  draw: (rec: OpRecorder, x: number, y: number, w: number, h: number) => void;
}

function buildMeasuredGrammarCard(
  measurer: PdfMeasurer,
  item: GrammarSentenceItem,
  colWidth: number,
  options: GrammarListPdfOptions,
  metrics: DensityMetrics
): MeasuredGrammarCard {
  const s = metrics.scale;
  const padX = metrics.cardPadX;
  const padY = metrics.cardPadY;
  const innerW = colWidth - padX * 2;
  const topic = classifyGrammarTopic(item);

  const metaFont = 7.6 * s;
  const enFont = (options.layout === 'compact_2col' ? 8.8 : 10.2) * s;
  const jpFont = (options.layout === 'compact_2col' ? 8.0 : 9.0) * s;
  const subFont = (options.layout === 'compact_2col' ? 7.2 : 8.0) * s;

  const checkboxReserve = options.showCheckboxes ? 12.5 : 0;
  const headerRuns: TextRun[] = [];
  if (options.showNumber) {
    headerRuns.push({ text: `No.${item.id}`, bold: true, color: C_ACCENT, fontSizePt: metaFont });
  }
  if (options.showTopicTag) {
    headerRuns.push({
      text: `${options.showNumber ? '  ·  ' : ''}${topic.shortLabel}`,
      bold: true,
      color: C_MUTED,
      fontSizePt: metaFont,
    });
  }

  const headerLines =
    headerRuns.length > 0
      ? layoutRuns(
          measurer,
          headerRuns,
          Math.max(20, innerW - checkboxReserve),
          metaFont,
          1.25,
          C_MUTED
        )
      : [];

  const enParts = splitByBackslash(item.exampleEn);
  const enBlocks: WrappedLine[][] = enParts.map(part => {
    const baseCol = options.redSheetMode === 'all_english' ? C_RED : C_DARK;
    const runs: TextRun[] = [];
    for (const tok of tokenizeRichText(part)) {
      const col =
        options.redSheetMode === 'all_english'
          ? C_RED
          : options.redSheetMode === 'bold_markers' && tok.bold
          ? C_RED
          : baseCol;
      runs.push({
        text: tok.text,
        bold: tok.bold || options.redSheetMode === 'all_english',
        italic: tok.italic,
        color: col,
      });
    }
    if (runs.length === 0) runs.push({ text: stripWordMarkup(part), color: baseCol });
    return layoutRuns(measurer, runs, innerW, enFont, metrics.lineHeightRatio, baseCol);
  });

  const jpParts = options.showMeaning ? splitByBackslash(item.meaningJp) : [];
  const jpBlocks: WrappedLine[][] = jpParts.map(part => {
    const baseCol = options.redSheetMode === 'all_meaning' ? C_RED : C_BODY;
    const runs: TextRun[] = [];
    for (const tok of tokenizeRichText(part)) {
      const col =
        options.redSheetMode === 'all_meaning'
          ? C_RED
          : options.redSheetMode === 'bold_markers' && tok.bold
          ? C_RED
          : baseCol;
      runs.push({ text: tok.text, bold: tok.bold, italic: tok.italic, color: col });
    }
    if (runs.length === 0) runs.push({ text: stripWordMarkup(part), color: baseCol });
    return layoutRuns(measurer, runs, innerW, jpFont, metrics.lineHeightRatio, baseCol);
  });

  const extraBlocks: WrappedLine[][] = [];
  if (options.showSyntax && item.syntax) {
    extraBlocks.push(
      layoutRuns(
        measurer,
        [
          { text: '構文: ', bold: true, color: C_AMBER },
          ...tokenizeRichText(item.syntax).map(tok => ({
            text: tok.text,
            bold: tok.bold,
            italic: tok.italic,
            color: C_BODY,
          })),
        ],
        innerW,
        subFont,
        metrics.lineHeightRatio,
        C_BODY
      )
    );
  }
  if (options.showNote && item.note) {
    extraBlocks.push(
      layoutRuns(
        measurer,
        [
          { text: '備考: ', bold: true, color: C_ACCENT },
          ...tokenizeRichText(item.note).map(tok => ({
            text: tok.text,
            bold: tok.bold,
            italic: tok.italic,
            color: C_MUTED,
          })),
        ],
        innerW,
        subFont,
        metrics.lineHeightRatio,
        C_MUTED
      )
    );
  }

  let totalH = padY * 2;
  if (headerLines.length > 0) {
    totalH += sumLinesHeight(headerLines) + 1.1;
  } else if (options.showCheckboxes) {
    totalH += 3.6;
  }

  for (const blk of enBlocks) {
    totalH += sumLinesHeight(blk) + 0.5;
  }
  if (jpBlocks.length > 0) {
    totalH += 1.6;
    for (const blk of jpBlocks) {
      totalH += sumLinesHeight(blk) + 0.4;
    }
  }
  if (extraBlocks.length > 0) {
    totalH += 1.4;
    for (const blk of extraBlocks) {
      totalH += sumLinesHeight(blk) + 0.4;
    }
  }

  return {
    item,
    height: totalH,
    draw: (rec, x, y, w, h) => {
      rec.drawRoundRect(x, y, w, h, 2.0, C_WHITE, C_BORDER_GRAY, 0.26);
      let curY = y + padY;

      if (options.showCheckboxes) {
        const boxSize = 2.7 * Math.min(1.1, Math.max(0.85, s));
        const gap = 1.0;
        const startBx = x + w - padX - (boxSize * 3 + gap * 2);
        const by = curY + 0.2;
        for (let b = 0; b < 3; b++) {
          rec.drawRoundRect(
            startBx + b * (boxSize + gap),
            by,
            boxSize,
            boxSize,
            0.5,
            C_WHITE,
            C_BOX_BORDER,
            0.24
          );
        }
      }

      if (headerLines.length > 0) {
        curY = drawWrappedLines(rec, headerLines, x + padX, curY);
        curY += 1.1;
      } else if (options.showCheckboxes) {
        curY += 3.6;
      }

      for (const blk of enBlocks) {
        curY = drawWrappedLines(rec, blk, x + padX, curY);
        curY += 0.5;
      }

      if (jpBlocks.length > 0) {
        curY += 0.7;
        rec.drawLine(x + padX, curY, x + w - padX, curY, C_BORDER_SOFT, 0.2);
        curY += 0.9;
        for (const blk of jpBlocks) {
          curY = drawWrappedLines(rec, blk, x + padX, curY);
          curY += 0.4;
        }
      }

      if (extraBlocks.length > 0) {
        curY += 0.6;
        rec.drawLine(x + padX, curY, x + w - padX, curY, C_BORDER_SOFT, 0.18);
        curY += 0.8;
        for (const blk of extraBlocks) {
          curY = drawWrappedLines(rec, blk, x + padX, curY);
          curY += 0.4;
        }
      }
    },
  };
}

export async function buildGrammarListPreviewPages(
  items: GrammarSentenceItem[],
  options: GrammarListPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<{ pages: PdfBuiltPage[]; totalItems: number }> {
  if (items.length === 0) return { pages: [], totalItems: 0 };
  const measurer = await getMeasureContext();
  if (callbacks.isCancelled?.()) return { pages: [], totalItems: 0 };

  const metrics = getDensityMetrics(options.density);
  type RowUnit = { height: number; draw: (rec: OpRecorder, y: number) => void };
  const rows: RowUnit[] = [];

  if (options.layout === 'detailed_1col') {
    for (const item of items) {
      const card = buildMeasuredGrammarCard(measurer, item, CONTENT_W, options, metrics);
      rows.push({
        height: card.height,
        draw: (rec, y) => card.draw(rec, MARGIN_X, y, CONTENT_W, card.height),
      });
    }
  } else {
    const colW = (CONTENT_W - metrics.colGap) / 2;
    for (let i = 0; i < items.length; i += 2) {
      const left = buildMeasuredGrammarCard(measurer, items[i], colW, options, metrics);
      const right = items[i + 1]
        ? buildMeasuredGrammarCard(measurer, items[i + 1], colW, options, metrics)
        : null;
      const rowH = Math.max(left.height, right?.height || 0);
      rows.push({
        height: rowH,
        draw: (rec, y) => {
          left.draw(rec, MARGIN_X, y, colW, rowH);
          if (right) {
            right.draw(rec, MARGIN_X + colW + metrics.colGap, y, colW, rowH);
          }
        },
      });
    }
  }

  const pageRows: RowUnit[][] = [];
  let currentPage: RowUnit[] = [];
  let usedH = 0;

  for (const row of rows) {
    const bounds = getBodyBounds(pageRows.length === 0);
    const maxH = bounds.bottomY - bounds.topY;
    const addH = currentPage.length === 0 ? row.height : row.height + metrics.cardGap;
    if (currentPage.length > 0 && usedH + addH > maxH) {
      pageRows.push(currentPage);
      currentPage = [row];
      usedH = row.height;
    } else {
      currentPage.push(row);
      usedH += addH;
    }
  }
  if (currentPage.length > 0) pageRows.push(currentPage);

  const totalPages = pageRows.length;
  const dateStr = new Date().toLocaleDateString('ja-JP');
  const pages: PdfBuiltPage[] = [];

  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    if (callbacks.isCancelled?.()) return { pages: [], totalItems: items.length };
    const rec = new OpRecorder(measurer);
    let y = drawPageChrome(rec, {
      pageIndex: pIdx,
      totalPages,
      eyebrow: 'LEAPEST GRAMMAR SENTENCES · 論表例文リスト',
      title: options.title,
      rightMeta: `全 ${items.length} 文 / ${dateStr}`,
      footerLeft: `Leapest 論表例文リスト · ${options.title}`,
      isFirstSectionPage: pIdx === 0,
    });
    for (const row of pageRows[pIdx]) {
      row.draw(rec, y);
      y += row.height + metrics.cardGap;
    }
    pages.push({ pageIndex: pIdx, sectionKind: 'wordbook', ops: rec.ops });
  }

  return { pages, totalItems: items.length };
}

export async function generateGrammarListPdf(
  items: GrammarSentenceItem[],
  options: GrammarListPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<boolean> {
  callbacks.onProgress?.(0, 1, 'ページ割りを計算中');
  const { pages } = await buildGrammarListPreviewPages(items, options, callbacks);
  if (pages.length === 0 || callbacks.isCancelled?.()) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  return exportBuiltPagesToPdf(pages, `leapest_grammar_list_${stamp}.pdf`, callbacks);
}

// ---------- GRAMMAR MINI-QUIZ PDF ----------

interface GeneratedGrammarPdfQuestion {
  qNum: number;
  item: GrammarSentenceItem;
  sectionType: GrammarComprehensiveSectionType;
  promptTitle: string;
  promptSub?: string;
  bankCode?: string;
  answerText: string;
  fullEn: string;
  fullJp: string;
  extraNotes?: string;
  tallAnswerBox: boolean;
}

interface GrammarQuizRenderBlock {
  kind: 'section_header' | 'word_bank' | 'question';
  sectionTitle?: string;
  sectionSub?: string;
  bankItems?: Array<{ code: string; word: string }>;
  question?: GeneratedGrammarPdfQuestion;
}

const GRAMMAR_SECTION_META: Record<
  GrammarComprehensiveSectionType,
  { title: string; subtitle: string }
> = {
  grammar_cloze_write: {
    title: '空欄補充問題 (記述式)',
    subtitle: '日本文の意味に合うように、空欄に適する英語を解答欄に書きなさい。',
  },
  grammar_cloze_bank: {
    title: '空欄補充問題 (語群選択式)',
    subtitle: '下の語群から最も適切な語句を選び、記号または語句を解答欄に書きなさい。',
  },
  grammar_scramble: {
    title: '語順整序・並び替え問題',
    subtitle: '日本文に合うように、与えられた語句を正しく並び替えて英文を完成させなさい。',
  },
  grammar_jp_to_en: {
    title: '和文英訳テスト (日本語 → 英語)',
    subtitle: '次の日本語の意味を表す正しい英文を解答欄に書きなさい。',
  },
  grammar_en_to_jp: {
    title: '英文和訳・構文訳テスト (英語 → 日本語)',
    subtitle: '次の英文の意味を自然な日本語で解答欄に書きなさい。',
  },
};

function formatClozeBlankText(
  blankedSentence: string,
  answer: string,
  showInitialHint: boolean
): string {
  const cleanAns = answer.trim();
  if (!showInitialHint || cleanAns.length === 0) {
    return blankedSentence.replace('( ______ )', '(                )');
  }
  const tokens = cleanAns.split(/\s+/).filter(Boolean);
  const hinted = tokens
    .map(w => {
      const letters = w.replace(/[^a-zA-Z0-9'-]/g, '');
      if (letters.length <= 1) return w;
      return `${letters[0]}${'_'.repeat(Math.min(7, Math.max(2, letters.length - 1)))}`;
    })
    .join(' ');
  const charLen = cleanAns.replace(/[^a-zA-Z]/g, '').length;
  return blankedSentence.replace(
    '( ______ )',
    `( ${hinted}${charLen > 0 ? ` / ${charLen}文字` : ''} )`
  );
}

function buildGrammarQuizPlan(
  scopeItems: GrammarSentenceItem[],
  allItems: GrammarSentenceItem[],
  options: GrammarQuizPdfOptions
): { questions: GeneratedGrammarPdfQuestion[]; blocks: GrammarQuizRenderBlock[] } {
  const pool = allItems.length >= 4 ? allItems : scopeItems;
  const maxQ = Math.min(scopeItems.length, Math.max(1, options.questionCount));
  const baseList = options.shuffleQuestions ? shuffleArray(scopeItems) : [...scopeItems];
  const selectedItems = baseList.slice(0, maxQ);

  const activeSections: GrammarComprehensiveSectionType[] =
    options.format === 'grammar_comprehensive'
      ? options.comprehensiveSections.length > 0
        ? options.comprehensiveSections
        : ['grammar_cloze_bank', 'grammar_scramble', 'grammar_jp_to_en']
      : [options.format];

  const sectionBuckets = new Map<GrammarComprehensiveSectionType, GrammarSentenceItem[]>();
  activeSections.forEach(sec => sectionBuckets.set(sec, []));

  // When generating cloze sections, prioritize items that have `**bold**` markers
  const hasCloze =
    activeSections.includes('grammar_cloze_bank') ||
    activeSections.includes('grammar_cloze_write');
  const ordered = hasCloze
    ? [
        ...selectedItems.filter(it => it.exampleEn.includes('**')),
        ...selectedItems.filter(it => !it.exampleEn.includes('**')),
      ]
    : selectedItems;

  ordered.forEach((item, idx) => {
    const sec = activeSections[idx % activeSections.length];
    sectionBuckets.get(sec)!.push(item);
  });

  const questions: GeneratedGrammarPdfQuestion[] = [];
  const blocks: GrammarQuizRenderBlock[] = [];
  let qCounter = 1;

  activeSections.forEach((sec, sIdx) => {
    const bucket = sectionBuckets.get(sec) || [];
    if (bucket.length === 0) return;

    const meta = GRAMMAR_SECTION_META[sec];
    const roman = ['I', 'II', 'III', 'IV', 'V'][sIdx] || String(sIdx + 1);
    let sub = meta.subtitle;
    if (sec === 'grammar_cloze_bank' && !options.clozeShowWordBank) {
      sub = GRAMMAR_SECTION_META.grammar_cloze_write.subtitle;
    }

    blocks.push({
      kind: 'section_header',
      sectionTitle: activeSections.length > 1 ? `大問 ${roman} : ${meta.title}` : meta.title,
      sectionSub: sub,
    });

    const useBank =
      (sec === 'grammar_cloze_bank' && options.clozeShowWordBank) ||
      (sec === 'grammar_cloze_write' && options.clozeShowWordBank);
    const chunkSize = useBank ? 10 : bucket.length;

    for (let start = 0; start < bucket.length; start += chunkSize) {
      const chunk = bucket.slice(start, start + chunkSize);

      if (sec === 'grammar_cloze_bank' || sec === 'grammar_cloze_write') {
        const generatedClozes = generateGrammarQuizQuestions(chunk, pool, 'cloze_typing', chunk.length);
        const qById = new Map(generatedClozes.map(g => [g.item.id, g]));

        const chunkWithNum = chunk.map(item => {
          const g = qById.get(item.id);
          const pair = pickPrimaryPair(item, true);
          return {
            item,
            qNum: qCounter++,
            blanked: g?.blankedSentence || pair.plainEn,
            answer: g?.blankAnswer || pair.plainEn.split(/\s+/)[0] || '',
            jp: g?.promptJp || pair.jp,
            fullEn: g?.targetPlainEn || pair.plainEn,
          };
        });

        const bankCodeMap = new Map<number, string>();
        if (useBank) {
          const extraDesired = chunkWithNum.length >= 3 ? 2 : chunkWithNum.length >= 1 ? 1 : 0;
          const dummyTokens = pickGrammarWordBankExtras(
            chunkWithNum.map(c => ({ item: c.item, answer: c.answer, blanked: c.blanked })),
            pool,
            extraDesired
          );
          const bankPool = shuffleArray([
            ...chunkWithNum.map(c => ({ qNum: c.qNum as number | null, word: c.answer })),
            ...dummyTokens.map(tok => ({ qNum: null as number | null, word: tok })),
          ]);
          const bankItems = bankPool.map((entry, bIdx) => {
            const code = String.fromCharCode(65 + bIdx);
            if (entry.qNum !== null) {
              bankCodeMap.set(entry.qNum, code);
            }
            return { code, word: entry.word };
          });
          blocks.push({ kind: 'word_bank', bankItems });
        }

        for (const c of chunkWithNum) {
          const code = bankCodeMap.get(c.qNum);
          const promptTitle = formatClozeBlankText(
            c.blanked,
            c.answer,
            options.clozeShowInitialHint
          );
          const extraArr = [c.item.syntax ? `構文: ${c.item.syntax}` : '', c.item.note ? `備考: ${c.item.note}` : ''].filter(Boolean);

          const q: GeneratedGrammarPdfQuestion = {
            qNum: c.qNum,
            item: c.item,
            sectionType: sec,
            promptTitle,
            promptSub: options.clozeShowJpHint ? `訳: ${c.jp}` : undefined,
            bankCode: code,
            answerText: code ? `[${code}] ${c.answer}` : c.answer,
            fullEn: c.fullEn,
            fullJp: c.jp,
            extraNotes: extraArr.join(' / '),
            tallAnswerBox: false,
          };
          questions.push(q);
          blocks.push({ kind: 'question', question: q });
        }
      } else if (sec === 'grammar_scramble') {
        const generatedScrambles = generateGrammarQuizQuestions(chunk, pool, 'scramble', chunk.length);
        const qById = new Map(generatedScrambles.map(g => [g.item.id, g]));

        for (const item of chunk) {
          const qNum = qCounter++;
          const g = qById.get(item.id);
          const pair = pickPrimaryPair(item);
          const tileTexts = g?.scrambleTiles?.map(t => t.text) || pair.plainEn.split(/\s+/);
          const endPunct = g?.endingPunctuation ?? '.';
          const extraArr = [item.syntax ? `構文: ${item.syntax}` : '', item.note ? `備考: ${item.note}` : ''].filter(Boolean);

          const q: GeneratedGrammarPdfQuestion = {
            qNum,
            item,
            sectionType: sec,
            promptTitle: g?.promptJp || pair.jp,
            promptSub: `[  ${tileTexts.join('  /  ')}  ]${endPunct}`,
            answerText: g?.targetPlainEn || pair.plainEn,
            fullEn: g?.targetPlainEn || pair.plainEn,
            fullJp: g?.promptJp || pair.jp,
            extraNotes: extraArr.join(' / '),
            tallAnswerBox: true,
          };
          questions.push(q);
          blocks.push({ kind: 'question', question: q });
        }
      } else if (sec === 'grammar_jp_to_en') {
        for (const item of chunk) {
          const qNum = qCounter++;
          const pair = pickPrimaryPair(item);
          const extraArr = [item.syntax ? `構文: ${item.syntax}` : '', item.note ? `備考: ${item.note}` : ''].filter(Boolean);
          const q: GeneratedGrammarPdfQuestion = {
            qNum,
            item,
            sectionType: sec,
            promptTitle: pair.jp,
            promptSub: item.syntax ? `ヒント構文: ${stripWordMarkup(item.syntax)}` : undefined,
            answerText: pair.plainEn,
            fullEn: pair.plainEn,
            fullJp: pair.jp,
            extraNotes: extraArr.join(' / '),
            tallAnswerBox: true,
          };
          questions.push(q);
          blocks.push({ kind: 'question', question: q });
        }
      } else {
        // grammar_en_to_jp
        for (const item of chunk) {
          const qNum = qCounter++;
          const pair = pickPrimaryPair(item);
          const extraArr = [item.syntax ? `構文: ${item.syntax}` : '', item.note ? `備考: ${item.note}` : ''].filter(Boolean);
          const q: GeneratedGrammarPdfQuestion = {
            qNum,
            item,
            sectionType: sec,
            promptTitle: pair.plainEn,
            answerText: pair.jp,
            fullEn: pair.plainEn,
            fullJp: pair.jp,
            extraNotes: extraArr.join(' / '),
            tallAnswerBox: true,
          };
          questions.push(q);
          blocks.push({ kind: 'question', question: q });
        }
      }
    }
  });

  return { questions, blocks };
}

function measureGrammarQuizBlock(
  measurer: PdfMeasurer,
  block: GrammarQuizRenderBlock,
  options: GrammarQuizPdfOptions,
  metrics: DensityMetrics
): MeasuredQuizBlock {
  const s = metrics.scale;
  const padX = metrics.cardPadX;
  const padY = metrics.cardPadY;
  const innerW = CONTENT_W - padX * 2;

  if (block.kind === 'section_header') {
    const titleFont = 10.2 * s;
    const subFont = 7.8 * s;
    const titleH = titleFont * PDF_MM_PER_PT * 1.38;
    const subLines = block.sectionSub
      ? layoutRuns(measurer, [{ text: block.sectionSub, color: C_MUTED }], CONTENT_W - 6, subFont, 1.38, C_MUTED)
      : [];
    const totalH = 2.6 + titleH + sumLinesHeight(subLines) + 2.2;
    return {
      height: totalH,
      draw: (rec, y) => {
        rec.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.8, C_SEC_BG, C_SEC_BORDER, 0.28);
        rec.drawText(
          block.sectionTitle || '',
          MARGIN_X + 3.0,
          y + 2.2 + titleFont * PDF_MM_PER_PT * 0.85,
          titleFont,
          true,
          C_ACCENT
        );
        if (subLines.length > 0) {
          drawWrappedLines(rec, subLines, MARGIN_X + 3.0, y + 2.2 + titleH);
        }
      },
    };
  }

  if (block.kind === 'word_bank') {
    const items = block.bankItems || [];
    const bankFont = 8.8 * s;
    const bankLH = bankFont * PDF_MM_PER_PT * 1.48;
    const cols = items.length <= 6 ? 2 : 3;
    const cellW = (innerW - 2.6 * (cols - 1)) / cols;
    const rowCount = Math.ceil(items.length / cols);
    const titleLineH = 5.0;
    const totalH = padY * 2 + titleLineH + rowCount * bankLH;

    return {
      height: totalH,
      draw: (rec, y) => {
        rec.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.8, C_BG_SOFT, C_BOX_BORDER, 0.28);
        rec.drawText('WORD BANK（語群）', MARGIN_X + padX, y + padY + 2.6, 7.6 * s, true, C_ACCENT);

        const gridTop = y + padY + titleLineH;
        items.forEach((it, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const cx = MARGIN_X + padX + c * (cellW + 2.6);
          const cy = gridTop + r * bankLH;
          const baseY = cy + bankFont * PDF_MM_PER_PT * 0.85;
          const codeStr = `[${it.code}] `;
          rec.drawText(codeStr, cx, baseY, bankFont, true, C_ACCENT);
          const cw = rec.measurer.measureMixed(codeStr, bankFont, true);
          rec.drawText(it.word, cx + cw, baseY, bankFont, true, C_DARK);
        });
      },
    };
  }

  const q = block.question!;
  const qFont = 9.8 * s;
  const subFont = 8.5 * s;

  const headRuns: TextRun[] = [{ text: `Q${q.qNum}. `, bold: true, color: C_ACCENT }];
  if (options.showSentenceNumbers) {
    headRuns.push({ text: `[No.${q.item.id}] `, bold: false, color: C_LIGHT });
  }
  headRuns.push({ text: q.promptTitle, bold: true, color: C_DARK });
  const headLines = layoutRuns(measurer, headRuns, innerW, qFont, metrics.lineHeightRatio, C_DARK);

  const subLines = q.promptSub
    ? layoutRuns(
        measurer,
        [{ text: q.promptSub, bold: q.sectionType === 'grammar_scramble', color: q.sectionType === 'grammar_scramble' ? C_BODY : C_MUTED }],
        innerW - 2.0,
        subFont,
        metrics.lineHeightRatio,
        C_BODY
      )
    : [];

  const boxH = q.tallAnswerBox ? Math.max(15.5, metrics.answerBoxH * 1.18) : metrics.answerBoxH;
  let totalH = padY * 2 + sumLinesHeight(headLines) + 2.0 + boxH;
  if (subLines.length > 0) {
    totalH += 1.2 + sumLinesHeight(subLines);
  }

  const boxLabel =
    q.sectionType === 'grammar_cloze_bank' && options.clozeShowWordBank
      ? '解答欄（記号または語句）'
      : q.sectionType === 'grammar_scramble' || q.sectionType === 'grammar_jp_to_en'
      ? '英文記述解答欄'
      : '解答欄';

  return {
    height: totalH,
    draw: (rec, y) => {
      rec.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.9, C_WHITE, C_BORDER_GRAY, 0.26);
      let cy = y + padY;
      cy = drawWrappedLines(rec, headLines, MARGIN_X + padX, cy);
      if (subLines.length > 0) {
        cy += 1.2;
        cy = drawWrappedLines(rec, subLines, MARGIN_X + padX + 1.5, cy);
      }

      const abY = y + totalH - padY - boxH;
      rec.drawRoundRect(
        MARGIN_X + padX,
        abY,
        innerW,
        boxH,
        1.5,
        C_BG_ANSWER_BOX,
        C_BOX_BORDER,
        0.32
      );
      rec.drawText(boxLabel, MARGIN_X + padX + 2.0, abY + 3.3, 6.8 * Math.min(1.05, s), true, C_LIGHT);
    },
  };
}

function measureGrammarAnswerRow(
  measurer: PdfMeasurer,
  q: GeneratedGrammarPdfQuestion,
  options: GrammarQuizPdfOptions,
  metrics: DensityMetrics
): MeasuredQuizBlock {
  const s = metrics.scale;
  const padX = metrics.cardPadX;
  const padY = Math.max(1.8, metrics.cardPadY * 0.8);
  const innerW = CONTENT_W - padX * 2;
  const ansFont = 9.2 * s;
  const supFont = 7.9 * s;
  const topic = classifyGrammarTopic(q.item);

  const ansInk = options.answerRedSheet ? C_RED : C_CRIMSON;
  const mainRuns: TextRun[] = [
    { text: `Q${q.qNum}. `, bold: true, color: C_ACCENT },
    { text: `[No.${q.item.id} ${topic.shortLabel}]  `, bold: false, color: C_MUTED },
    { text: q.answerText, bold: true, color: ansInk },
  ];
  const mainLines = layoutRuns(measurer, mainRuns, innerW, ansFont, metrics.lineHeightRatio, C_DARK);

  const supBlocks: WrappedLine[][] = [];
  if (options.answerIncludeNotes) {
    supBlocks.push(
      layoutRuns(
        measurer,
        [
          { text: '完全英文: ', bold: true, color: C_ACCENT },
          ...tokenizeRichText(q.item.exampleEn.replace(/\\/g, ' / ')).map(tok => ({
            text: tok.text,
            bold: tok.bold,
            italic: tok.italic,
            color: C_BODY,
          })),
        ],
        innerW - 2.4,
        supFont,
        metrics.lineHeightRatio,
        C_BODY
      )
    );
    supBlocks.push(
      layoutRuns(
        measurer,
        [
          { text: '和訳: ', bold: true, color: C_MUTED },
          {
            text: q.fullJp,
            bold: false,
            color: options.answerRedSheet ? C_RED : C_MUTED,
          },
        ],
        innerW - 2.4,
        supFont,
        metrics.lineHeightRatio,
        C_MUTED
      )
    );
    if (q.extraNotes) {
      supBlocks.push(
        layoutRuns(
          measurer,
          [
            { text: '解説: ', bold: true, color: C_MUTED },
            { text: stripWordMarkup(q.extraNotes), bold: false, color: C_MUTED },
          ],
          innerW - 2.4,
          supFont,
          metrics.lineHeightRatio,
          C_MUTED
        )
      );
    }
  }

  let totalH = padY * 2 + sumLinesHeight(mainLines);
  if (supBlocks.length > 0) {
    totalH += 1.0;
    for (const blk of supBlocks) {
      totalH += sumLinesHeight(blk) + 0.4;
    }
  }

  return {
    height: totalH,
    draw: (rec, y) => {
      rec.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.7, C_WHITE, C_BORDER_GRAY, 0.24);
      let cy = y + padY;
      cy = drawWrappedLines(rec, mainLines, MARGIN_X + padX, cy);
      if (supBlocks.length > 0) {
        cy += 1.0;
        for (const blk of supBlocks) {
          cy = drawWrappedLines(rec, blk, MARGIN_X + padX + 2.0, cy);
          cy += 0.4;
        }
      }
    },
  };
}

export async function buildGrammarQuizPreviewPages(
  scopeItems: GrammarSentenceItem[],
  allItems: GrammarSentenceItem[],
  options: GrammarQuizPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<{
  pages: PdfBuiltPage[];
  questionCount: number;
  answerStartPageIndex: number | null;
}> {
  if (scopeItems.length === 0) {
    return { pages: [], questionCount: 0, answerStartPageIndex: null };
  }
  const measurer = await getMeasureContext();
  if (callbacks.isCancelled?.()) {
    return { pages: [], questionCount: 0, answerStartPageIndex: null };
  }

  const { questions, blocks } = buildGrammarQuizPlan(scopeItems, allItems, options);
  if (questions.length === 0) {
    return { pages: [], questionCount: 0, answerStartPageIndex: null };
  }

  const metrics = getDensityMetrics(options.density);
  const measuredBlocks = blocks.map(b => measureGrammarQuizBlock(measurer, b, options, metrics));

  const questionPages: MeasuredQuizBlock[][] = [];
  let curPage: MeasuredQuizBlock[] = [];
  let usedH = 0;

  for (const blk of measuredBlocks) {
    const bounds = getBodyBounds(questionPages.length === 0, options.showNameHeader);
    const maxH = bounds.bottomY - bounds.topY;
    const addH = curPage.length === 0 ? blk.height : blk.height + metrics.qGap;
    if (curPage.length > 0 && usedH + addH > maxH) {
      questionPages.push(curPage);
      curPage = [blk];
      usedH = blk.height;
    } else {
      curPage.push(blk);
      usedH += addH;
    }
  }
  if (curPage.length > 0) questionPages.push(curPage);

  const answerPages: MeasuredQuizBlock[][] = [];
  const ansGap = Math.max(1.6, metrics.qGap * 0.75);
  if (options.includeAnswerPage) {
    const measuredAnswers = questions.map(q => measureGrammarAnswerRow(measurer, q, options, metrics));
    let curAnsPage: MeasuredQuizBlock[] = [];
    let ansUsedH = 0;
    for (const ans of measuredAnswers) {
      const bounds = getBodyBounds(answerPages.length === 0, false);
      const maxH = bounds.bottomY - bounds.topY;
      const addH = curAnsPage.length === 0 ? ans.height : ans.height + ansGap;
      if (curAnsPage.length > 0 && ansUsedH + addH > maxH) {
        answerPages.push(curAnsPage);
        curAnsPage = [ans];
        ansUsedH = ans.height;
      } else {
        curAnsPage.push(ans);
        ansUsedH += addH;
      }
    }
    if (curAnsPage.length > 0) answerPages.push(curAnsPage);
  }

  const totalPages = questionPages.length + answerPages.length;
  const dateStr = new Date().toLocaleDateString('ja-JP');
  const pages: PdfBuiltPage[] = [];

  for (let pIdx = 0; pIdx < questionPages.length; pIdx++) {
    if (callbacks.isCancelled?.()) {
      return { pages: [], questionCount: questions.length, answerStartPageIndex: null };
    }
    const rec = new OpRecorder(measurer);
    let y = drawPageChrome(rec, {
      pageIndex: pIdx,
      totalPages,
      eyebrow: 'LEAPEST GRAMMAR QUIZ · 論表文法小テスト 問題用紙',
      title: options.title,
      rightMeta: `全 ${questions.length} 問 / ${dateStr}`,
      footerLeft: `Leapest 論表小テスト · ${options.title}`,
      isFirstSectionPage: pIdx === 0,
      nameHeaderBox: pIdx === 0 && options.showNameHeader,
    });
    for (const blk of questionPages[pIdx]) {
      blk.draw(rec, y);
      y += blk.height + metrics.qGap;
    }
    pages.push({ pageIndex: pIdx, sectionKind: 'quiz_questions', ops: rec.ops });
  }

  const answerStartPageIndex = answerPages.length > 0 ? questionPages.length : null;
  for (let aIdx = 0; aIdx < answerPages.length; aIdx++) {
    if (callbacks.isCancelled?.()) {
      return { pages: [], questionCount: questions.length, answerStartPageIndex };
    }
    const globalIdx = questionPages.length + aIdx;
    const rec = new OpRecorder(measurer);
    let y = drawPageChrome(rec, {
      pageIndex: globalIdx,
      totalPages,
      eyebrow: options.answerRedSheet
        ? 'LEAPEST GRAMMAR ANSWER KEY · 解答用紙（赤シート対応）'
        : 'LEAPEST GRAMMAR ANSWER KEY · 解答・解説用紙',
      title: `${options.title} — 解答`,
      rightMeta: `全 ${questions.length} 問 / ${dateStr}`,
      footerLeft: `Leapest 論表小テスト解答 · ${options.title}`,
      isFirstSectionPage: aIdx === 0,
      nameHeaderBox: false,
    });
    for (const ans of answerPages[aIdx]) {
      ans.draw(rec, y);
      y += ans.height + ansGap;
    }
    pages.push({ pageIndex: globalIdx, sectionKind: 'quiz_answers', ops: rec.ops });
  }

  return { pages, questionCount: questions.length, answerStartPageIndex };
}

export async function generateGrammarQuizPdf(
  scopeItems: GrammarSentenceItem[],
  allItems: GrammarSentenceItem[],
  options: GrammarQuizPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<boolean> {
  callbacks.onProgress?.(0, 1, '問題とページ割りを計算中');
  const { pages } = await buildGrammarQuizPreviewPages(scopeItems, allItems, options, callbacks);
  if (pages.length === 0 || callbacks.isCancelled?.()) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  return exportBuiltPagesToPdf(pages, `leapest_grammar_quiz_${stamp}.pdf`, callbacks);
}
