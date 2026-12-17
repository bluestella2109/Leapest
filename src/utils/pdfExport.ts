import { jsPDF } from 'jspdf';
import { WordItem } from '../types';
import { parseWordEntries, stripWordMarkup } from './wordFormat';
import { getWordPhonetic } from './phonetics';
import { getWordInsights, getVerbConjugation } from './wordInsights';

export type PdfDensity = 'compact' | 'standard' | 'relaxed';
export type WordbookRedSheetMode = 'off' | 'bold_markers' | 'all_meaning';

export interface WordbookPdfOptions {
  title: string;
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

// ============================================================================
// VECTOR PAGE CONSTANTS (A4 in millimeters: 210 x 297 mm)
// ============================================================================

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 10.5;
const MARGIN_TOP = 10.5;
const MARGIN_BOTTOM = 10;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 189 mm
const MM_PER_PT = 25.4 / 72; // ~0.352778

type RgbColor = readonly [number, number, number];

const RGB_WHITE: RgbColor = [255, 255, 255];
const RGB_RED: RgbColor = [225, 29, 72];       // #e11d48 (red-sheet compatible)
const RGB_CRIMSON: RgbColor = [190, 18, 60];   // #be123c
const RGB_DARK: RgbColor = [17, 24, 39];       // #111827
const RGB_BODY: RgbColor = [31, 41, 55];       // #1f2937
const RGB_MUTED: RgbColor = [75, 85, 99];      // #4b5563
const RGB_LIGHT: RgbColor = [107, 114, 128];   // #6b7280
const RGB_ACCENT: RgbColor = [91, 33, 182];    // #5b21b6
const RGB_AMBER: RgbColor = [180, 83, 9];      // #b45309
const RGB_BORDER_GRAY: RgbColor = [209, 213, 219]; // #d1d5db
const RGB_BORDER_SOFT: RgbColor = [229, 231, 235]; // #e5e7eb
const RGB_BOX_BORDER: RgbColor = [156, 163, 175];  // #9ca3af
const RGB_BG_SOFT: RgbColor = [249, 250, 251];     // #f9fafb
const RGB_BG_ANSWER_BOX: RgbColor = [252, 252, 253];
const RGB_SEC_BG: RgbColor = [243, 240, 255];      // #f3f0ff
const RGB_SEC_BORDER: RgbColor = [196, 181, 253];  // #c4b5fd

// ============================================================================
// TRUE-TYPE VECTOR FONT LOADER & CACHING (M PLUS 1p: JP + Latin + IPA + ①②③)
// ============================================================================

const FONT_REGULAR_URL = '/fonts/MPLUS1p-Regular.ttf';
const FONT_BOLD_URL = '/fonts/MPLUS1p-Bold.ttf';
const FONT_CACHE_NAME = 'leapest-pdf-fonts-v1';

interface CachedFontPayload {
  regB64: string;
  boldB64: string;
}

let cachedFontPayload: CachedFontPayload | null = null;
let fontLoadPromise: Promise<CachedFontPayload> | null = null;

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
      // Fallback to direct fetch if Cache API is blocked in private mode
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
      fetchFontBuffer(FONT_REGULAR_URL),
      fetchFontBuffer(FONT_BOLD_URL),
    ])
      .then(([regBuf, boldBuf]) => {
        const payload: CachedFontPayload = {
          regB64: arrayBufferToBase64(regBuf),
          boldB64: arrayBufferToBase64(boldBuf),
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

/** Pre-warm font cache when user opens the PDF modal for instant export */
export function prefetchPdfFonts(): void {
  if (cachedFontPayload || typeof window === 'undefined') return;
  void loadFontPayload().catch(() => {
    // Will retry explicitly on download if needed
  });
}

function registerFontsOnPdf(pdf: jsPDF, fonts: CachedFontPayload): void {
  pdf.addFileToVFS('MPLUS1p-Regular.ttf', fonts.regB64);
  pdf.addFont('MPLUS1p-Regular.ttf', 'MPlus', 'normal');
  pdf.addFileToVFS('MPLUS1p-Bold.ttf', fonts.boldB64);
  pdf.addFont('MPLUS1p-Bold.ttf', 'MPlus', 'bold');
}

// ============================================================================
// HIGH-SPEED VECTOR CONTEXT WITH WIDTH CACHE & LINE WRAPPER
// ============================================================================

class VectorPdfContext {
  readonly pdf: jsPDF;
  private widthCache = new Map<string, number>();
  private curBold: boolean | null = null;
  private curSizePt: number | null = null;
  private curTextColor: RgbColor | null = null;

  constructor(pdf: jsPDF) {
    this.pdf = pdf;
  }

  private ensureFont(fontSizePt: number, bold: boolean): void {
    if (this.curBold !== bold) {
      this.pdf.setFont('MPlus', bold ? 'bold' : 'normal');
      this.curBold = bold;
    }
    if (this.curSizePt !== fontSizePt) {
      this.pdf.setFontSize(fontSizePt);
      this.curSizePt = fontSizePt;
    }
  }

  private ensureTextColor(color: RgbColor): void {
    if (
      this.curTextColor &&
      this.curTextColor[0] === color[0] &&
      this.curTextColor[1] === color[1] &&
      this.curTextColor[2] === color[2]
    ) {
      return;
    }
    this.pdf.setTextColor(color[0], color[1], color[2]);
    this.curTextColor = color;
  }

  measureText(text: string, fontSizePt: number, bold: boolean): number {
    if (!text) return 0;
    const key = `${bold ? 1 : 0}:${fontSizePt}:${text}`;
    const cached = this.widthCache.get(key);
    if (cached !== undefined) return cached;

    this.ensureFont(fontSizePt, bold);
    const w = this.pdf.getTextWidth(text);
    if (this.widthCache.size < 25000) {
      this.widthCache.set(key, w);
    }
    return w;
  }

  drawText(
    text: string,
    x: number,
    baselineY: number,
    fontSizePt: number,
    bold: boolean,
    color: RgbColor
  ): void {
    if (!text) return;
    this.ensureFont(fontSizePt, bold);
    this.ensureTextColor(color);
    this.pdf.text(text, x, baselineY);
  }

  drawRoundRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill?: RgbColor,
    stroke?: RgbColor,
    lineWidthMm = 0.25
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    let style: 'F' | 'S' | 'FD' = 'S';
    if (fill && stroke) style = 'FD';
    else if (fill) style = 'F';
    else if (!stroke) return;

    if (fill) {
      this.pdf.setFillColor(fill[0], fill[1], fill[2]);
    }
    if (stroke) {
      this.pdf.setDrawColor(stroke[0], stroke[1], stroke[2]);
      this.pdf.setLineWidth(lineWidthMm);
    }
    this.pdf.roundedRect(x, y, w, h, radius, radius, style);
  }

  drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: RgbColor,
    lineWidthMm = 0.22
  ): void {
    this.pdf.setDrawColor(stroke[0], stroke[1], stroke[2]);
    this.pdf.setLineWidth(lineWidthMm);
    this.pdf.line(x1, y1, x2, y2);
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
  color?: RgbColor;
  fontSizePt?: number;
}

interface PositionedRun {
  text: string;
  bold: boolean;
  color: RgbColor;
  fontSizePt: number;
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

export function tokenizeRichText(raw: string): Array<{ text: string; bold: boolean }> {
  if (!raw) return [];
  const clean = sanitizePdfText(raw.replace(/\\/g, ''));
  const parts = clean.split(/(\*\*[^*]+\*\*)/g);
  const tokens: Array<{ text: string; bold: boolean }> = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      tokens.push({ text: part.slice(2, -2), bold: true });
    } else {
      tokens.push({ text: part, bold: false });
    }
  }
  return tokens;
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
  vctx: VectorPdfContext,
  runs: TextRun[],
  maxWidth: number,
  defaultFontSizePt: number,
  lineHeightRatio: number,
  defaultColor: RgbColor = RGB_BODY
): WrappedLine[] {
  const lines: WrappedLine[] = [];
  let currentLine: PositionedRun[] = [];
  let currentWidth = 0;

  const pushLine = () => {
    const maxPt = currentLine.reduce(
      (mx, r) => Math.max(mx, r.fontSizePt),
      defaultFontSizePt
    );
    const lh = maxPt * MM_PER_PT * lineHeightRatio;
    lines.push({ runs: currentLine, height: lh, maxFontSizePt: maxPt });
    currentLine = [];
    currentWidth = 0;
  };

  for (const run of runs) {
    if (!run.text) continue;
    const text = sanitizePdfText(run.text);
    const bold = Boolean(run.bold);
    const color = run.color || defaultColor;
    const fPt = run.fontSizePt ?? defaultFontSizePt;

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
        const w = vctx.measureText(chunk, fPt, bold);

        if (currentWidth + w > maxWidth && currentLine.length > 0 && !KINSOKU_HEAD.has(chunk)) {
          pushLine();
          if (/^[ \t]+$/.test(chunk)) {
            continue;
          }
        }

        if (currentWidth === 0 && w > maxWidth && chunk.length > 1) {
          for (const ch of chunk) {
            const cw = vctx.measureText(ch, fPt, bold);
            if (currentWidth + cw > maxWidth && currentLine.length > 0) {
              pushLine();
            }
            const last = currentLine[currentLine.length - 1];
            if (
              last &&
              last.bold === bold &&
              last.fontSizePt === fPt &&
              last.color === color
            ) {
              last.text += ch;
              last.width += cw;
            } else {
              currentLine.push({ text: ch, bold, color, fontSizePt: fPt, width: cw });
            }
            currentWidth += cw;
          }
          continue;
        }

        const last = currentLine[currentLine.length - 1];
        if (
          last &&
          last.bold === bold &&
          last.fontSizePt === fPt &&
          last.color === color
        ) {
          last.text += chunk;
          last.width += w;
        } else {
          currentLine.push({ text: chunk, bold, color, fontSizePt: fPt, width: w });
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
  vctx: VectorPdfContext,
  lines: WrappedLine[],
  startX: number,
  startY: number
): number {
  let y = startY;
  for (const line of lines) {
    let x = startX;
    // Align all runs on the same baseline relative to the line's largest font size
    const baseY = y + line.maxFontSizePt * MM_PER_PT * 0.85;
    for (const seg of line.runs) {
      vctx.drawText(seg.text, x, baseY, seg.fontSizePt, seg.bold, seg.color);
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
  vctx: VectorPdfContext,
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
    vctx.drawText(eyebrow, MARGIN_X, cursorY + 2.4, 7.5, true, RGB_LIGHT);
    vctx.drawText(title, MARGIN_X, cursorY + 8.6, 15, true, RGB_DARK);

    const metaW = vctx.measureText(rightMeta, 8.2, false);
    vctx.drawText(rightMeta, PAGE_W - MARGIN_X - metaW, cursorY + 8.6, 8.2, false, RGB_MUTED);

    cursorY += 11.2;

    if (nameHeaderBox) {
      const boxH = 12.5;
      vctx.drawRoundRect(
        MARGIN_X,
        cursorY,
        CONTENT_W,
        boxH,
        1.8,
        RGB_BG_SOFT,
        RGB_BORDER_GRAY,
        0.3
      );
      const labelY = cursorY + 7.6;
      vctx.drawText('クラス・組:', MARGIN_X + 3.2, labelY, 8.5, true, RGB_MUTED);
      vctx.drawLine(MARGIN_X + 46, cursorY + 2, MARGIN_X + 46, cursorY + boxH - 2, RGB_BORDER_GRAY, 0.25);
      vctx.drawText('氏名:', MARGIN_X + 50, labelY, 8.5, true, RGB_MUTED);
      vctx.drawLine(MARGIN_X + 132, cursorY + 2, MARGIN_X + 132, cursorY + boxH - 2, RGB_BORDER_GRAY, 0.25);
      vctx.drawText('得点:', MARGIN_X + 136, labelY, 8.5, true, RGB_MUTED);
      vctx.drawText('/        点', PAGE_W - MARGIN_X - 18, labelY, 8.5, false, RGB_MUTED);
      cursorY += boxH + 2.5;
    }

    vctx.drawLine(MARGIN_X, cursorY, PAGE_W - MARGIN_X, cursorY, RGB_BODY, 0.45);
    cursorY += 3.0;
  } else {
    vctx.drawText(`${eyebrow} · ${title}`, MARGIN_X, cursorY + 3.0, 8.2, true, RGB_DARK);
    const metaW = vctx.measureText(rightMeta, 7.6, false);
    vctx.drawText(rightMeta, PAGE_W - MARGIN_X - metaW, cursorY + 3.0, 7.6, false, RGB_LIGHT);

    cursorY += 4.8;
    vctx.drawLine(MARGIN_X, cursorY, PAGE_W - MARGIN_X, cursorY, RGB_BORDER_GRAY, 0.28);
    cursorY += 2.8;
  }

  // Footer
  const footerLineY = PAGE_H - MARGIN_BOTTOM - 4.6;
  vctx.drawLine(MARGIN_X, footerLineY, PAGE_W - MARGIN_X, footerLineY, RGB_BORDER_SOFT, 0.25);

  vctx.drawText(footerLeft, MARGIN_X, footerLineY + 3.4, 7.5, false, RGB_LIGHT);
  const pageLabel = `Page ${pageIndex + 1} / ${totalPages}`;
  const pageW = vctx.measureText(pageLabel, 7.5, false);
  vctx.drawText(pageLabel, PAGE_W - MARGIN_X - pageW, footerLineY + 3.4, 7.5, false, RGB_LIGHT);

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
  const bottomY = PAGE_H - MARGIN_BOTTOM - 6.2;
  return { topY, bottomY };
}

// ============================================================================
// WORDBOOK PDF RENDERER (NATIVE VECTOR TEXT)
// ============================================================================

interface MeasuredWordCard {
  word: WordItem;
  height: number;
  draw: (vctx: VectorPdfContext, x: number, y: number, w: number, h: number) => void;
}

function buildMeasuredWordCard(
  vctx: VectorPdfContext,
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
  const phonetic = options.showPhonetics ? getWordPhonetic(word) : '';
  const insights = getWordInsights(word);
  const verbConj = options.showVerbConjugation ? getVerbConjugation(word) : null;

  const numFont = 8.0 * s;
  const wordFont = (options.layout === 'compact_2col' ? 11.2 : 12.6) * s;
  const ipaFont = 8.2 * s;
  const bodyFont = (options.layout === 'compact_2col' ? 8.3 : 9.2) * s;
  const subFont = (options.layout === 'compact_2col' ? 7.6 : 8.4) * s;
  const metaFont = 7.5 * s;

  const checkboxReserve = options.showCheckboxes ? 12.5 : 0;
  const headerRuns: TextRun[] = [];
  if (options.showWordNumber) {
    headerRuns.push({ text: `No.${word.id}  `, bold: true, color: RGB_LIGHT, fontSizePt: numFont });
  }
  headerRuns.push({
    text: stripWordMarkup(word.word),
    bold: true,
    color: RGB_DARK,
    fontSizePt: wordFont,
  });
  if (phonetic) {
    headerRuns.push({
      text: `  ${phonetic}`,
      bold: false,
      color: RGB_MUTED,
      fontSizePt: ipaFont,
    });
  }

  const headerLines = layoutRuns(
    vctx,
    headerRuns,
    Math.max(20, innerW - checkboxReserve),
    wordFont,
    1.28,
    RGB_DARK
  );

  // Meanings
  const meaningBlocks: WrappedLine[][] = [];
  if (options.showMeanings) {
    const shownEntries = entries.slice(0, Math.max(1, options.maxMeanings));
    for (const entry of shownEntries) {
      const runs: TextRun[] = [];
      const baseColor = options.redSheetMode === 'all_meaning' ? RGB_RED : RGB_BODY;
      if (entry.circledNum) {
        runs.push({ text: `${entry.circledNum} `, bold: true, color: baseColor });
      }
      if (options.showPosTag && entry.posTag) {
        runs.push({ text: `${entry.posTag} `, bold: true, color: baseColor });
      }
      const tokens = tokenizeRichText(entry.meaningText);
      for (const tok of tokens) {
        let col: RgbColor = baseColor;
        if (options.redSheetMode === 'all_meaning') {
          col = RGB_RED;
        } else if (options.redSheetMode === 'bold_markers' && tok.bold) {
          col = RGB_RED;
        }
        runs.push({ text: tok.text, bold: tok.bold, color: col });
      }
      meaningBlocks.push(layoutRuns(vctx, runs, innerW, bodyFont, metrics.lineHeightRatio, baseColor));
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
        const runs: TextRun[] = prefix ? [{ text: prefix, bold: true, color: RGB_ACCENT }] : [];
        for (const tok of tokenizeRichText(ex.exampleEn)) {
          runs.push({ text: tok.text, bold: tok.bold, color: RGB_BODY });
        }
        enLines = layoutRuns(vctx, runs, innerW, subFont, metrics.lineHeightRatio, RGB_BODY);
      }

      if (options.showExampleJp && ex.exampleJp) {
        const prefix = ex.circledNum ? `${ex.circledNum} ` : '';
        const jpBase = options.redSheetMode === 'all_meaning' ? RGB_RED : RGB_MUTED;
        const runs: TextRun[] = prefix ? [{ text: prefix, bold: true, color: jpBase }] : [];
        for (const tok of tokenizeRichText(ex.exampleJp)) {
          const col: RgbColor =
            options.redSheetMode === 'all_meaning'
              ? RGB_RED
              : options.redSheetMode === 'bold_markers' && tok.bold
              ? RGB_RED
              : jpBase;
          runs.push({ text: tok.text, bold: tok.bold, color: col });
        }
        jpLines = layoutRuns(vctx, runs, innerW, subFont, metrics.lineHeightRatio, jpBase);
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
        color: isIrr ? RGB_AMBER : RGB_ACCENT,
      },
      {
        text: `${verbConj.base} - ${verbConj.past} - ${verbConj.pp} - ${verbConj.ing}`,
        bold: isIrr,
        color: RGB_BODY,
      },
    ];
    extraBlocks.push(layoutRuns(vctx, runs, innerW, metaFont, metrics.lineHeightRatio, RGB_BODY));
  }

  if (options.showMemoryTip && insights.memoryTip) {
    const tipCol = options.redSheetMode === 'all_meaning' ? RGB_RED : RGB_MUTED;
    extraBlocks.push(
      layoutRuns(
        vctx,
        [
          { text: '覚え方: ', bold: true, color: RGB_ACCENT },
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
        vctx,
        [
          { text: '語法: ', bold: true, color: RGB_ACCENT },
          { text: insights.grammarNote, bold: false, color: RGB_MUTED },
        ],
        innerW,
        metaFont,
        metrics.lineHeightRatio,
        RGB_MUTED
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
        vctx,
        [
          { text: '派生語: ', bold: true, color: RGB_ACCENT },
          { text: derivStr, bold: false, color: RGB_MUTED },
        ],
        innerW,
        metaFont,
        metrics.lineHeightRatio,
        RGB_MUTED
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
        vctx,
        [
          { text: '熟語: ', bold: true, color: RGB_ACCENT },
          { text: idiomStr, bold: false, color: RGB_MUTED },
        ],
        innerW,
        metaFont,
        metrics.lineHeightRatio,
        RGB_MUTED
      )
    );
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
    draw: (drawCtx, x, y, w, h) => {
      drawCtx.drawRoundRect(x, y, w, h, 2.0, RGB_WHITE, RGB_BORDER_GRAY, 0.26);
      let curY = y + padY;

      // Top-right mastery checkboxes
      if (options.showCheckboxes) {
        const boxSize = 2.7 * Math.min(1.1, Math.max(0.85, s));
        const gap = 1.0;
        const startBx = x + w - padX - (boxSize * 3 + gap * 2);
        const by = curY + 0.7;
        for (let b = 0; b < 3; b++) {
          drawCtx.drawRoundRect(
            startBx + b * (boxSize + gap),
            by,
            boxSize,
            boxSize,
            0.5,
            RGB_WHITE,
            RGB_BOX_BORDER,
            0.24
          );
        }
      }

      curY = drawWrappedLines(drawCtx, headerLines, x + padX, curY);

      if (meaningBlocks.length > 0) {
        curY += 1.0;
        for (const blk of meaningBlocks) {
          curY = drawWrappedLines(drawCtx, blk, x + padX, curY);
          curY += 0.5;
        }
      }

      if (exampleBlocks.length > 0) {
        curY += 0.85;
        drawCtx.drawLine(x + padX, curY, x + w - padX, curY, RGB_BORDER_SOFT, 0.2);
        curY += 0.95;

        for (const ex of exampleBlocks) {
          if (ex.enLines) {
            curY = drawWrappedLines(drawCtx, ex.enLines, x + padX, curY);
          }
          if (ex.jpLines) {
            curY += 0.35;
            curY = drawWrappedLines(drawCtx, ex.jpLines, x + padX, curY);
          }
          curY += 0.7;
        }
      }

      if (extraBlocks.length > 0) {
        curY += 0.7;
        drawCtx.drawLine(x + padX, curY, x + w - padX, curY, RGB_BORDER_SOFT, 0.18);
        curY += 0.8;

        for (const blk of extraBlocks) {
          curY = drawWrappedLines(drawCtx, blk, x + padX, curY);
          curY += 0.6;
        }
      }
    },
  };
}

export async function generateWordbookPdf(
  words: WordItem[],
  options: WordbookPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<boolean> {
  if (words.length === 0) return false;
  callbacks.onProgress?.(0, 1, 'フォントを準備中');

  const fonts = await loadFontPayload();
  if (callbacks.isCancelled?.()) return false;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  registerFontsOnPdf(pdf, fonts);
  const vctx = new VectorPdfContext(pdf);

  const metrics = getDensityMetrics(options.density);

  type RowUnit = {
    height: number;
    draw: (ctx: VectorPdfContext, y: number) => void;
  };
  const rows: RowUnit[] = [];

  if (options.layout === 'detailed_1col') {
    for (const w of words) {
      const card = buildMeasuredWordCard(vctx, w, CONTENT_W, options, metrics);
      rows.push({
        height: card.height,
        draw: (ctx, y) => card.draw(ctx, MARGIN_X, y, CONTENT_W, card.height),
      });
    }
  } else {
    const colW = (CONTENT_W - metrics.colGap) / 2;
    for (let i = 0; i < words.length; i += 2) {
      const left = buildMeasuredWordCard(vctx, words[i], colW, options, metrics);
      const right = words[i + 1]
        ? buildMeasuredWordCard(vctx, words[i + 1], colW, options, metrics)
        : null;
      const rowH = Math.max(left.height, right?.height || 0);
      rows.push({
        height: rowH,
        draw: (ctx, y) => {
          left.draw(ctx, MARGIN_X, y, colW, rowH);
          if (right) {
            right.draw(ctx, MARGIN_X + colW + metrics.colGap, y, colW, rowH);
          }
        },
      });
    }
  }

  // Paginate across A4 pages
  const pages: RowUnit[][] = [];
  let currentPage: RowUnit[] = [];
  let usedH = 0;

  for (const row of rows) {
    const bounds = getBodyBounds(pages.length === 0);
    const maxH = bounds.bottomY - bounds.topY;
    const addH = currentPage.length === 0 ? row.height : row.height + metrics.cardGap;

    if (currentPage.length > 0 && usedH + addH > maxH) {
      pages.push(currentPage);
      currentPage = [row];
      usedH = row.height;
    } else {
      currentPage.push(row);
      usedH += addH;
    }
  }
  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  const totalPages = pages.length;
  const dateStr = new Date().toLocaleDateString('ja-JP');

  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    if (callbacks.isCancelled?.()) return false;
    callbacks.onProgress?.(pIdx + 1, totalPages, '高精細テキストPDFを生成中');

    if (pIdx > 0) pdf.addPage();

    let y = drawPageChrome(vctx, {
      pageIndex: pIdx,
      totalPages,
      eyebrow: 'LEAPEST VOCABULARY WORKSHEET',
      title: options.title,
      rightMeta: `全 ${words.length} 語 / ${dateStr}`,
      footerLeft: `Leapest 単語帳 · ${options.title}`,
      isFirstSectionPage: pIdx === 0,
    });

    for (const row of pages[pIdx]) {
      row.draw(vctx, y);
      y += row.height + metrics.cardGap;
    }

    if (pIdx % 8 === 7) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  if (callbacks.isCancelled?.()) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  pdf.save(`leapest_wordbook_${stamp}.pdf`);
  return true;
}

// ============================================================================
// MINI-QUIZ PDF GENERATOR (8 FORMATS + LARGE ANSWER BOXES + ANSWER KEY PAGES)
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
  showInitialHint: boolean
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
    const rawEx = exEntry.exampleEn.replace(/\\/g, '').trim();
    const fullClean = stripWordMarkup(rawEx);
    const jpClean = exEntry.exampleJp ? stripWordMarkup(exEntry.exampleJp) : getCleanConciseMeaning(word);

    const boldMatch = rawEx.match(/\*\*([^*]+)\*\*/);
    if (boldMatch && boldMatch[1]) {
      const answerToken = boldMatch[1].trim();
      const blank = buildInitialClozeBlank(answerToken, showInitialHint);
      const blankedSentence = rawEx.replace(/\*\*[^*]+\*\*/, blank);
      return {
        hasRealExample: true,
        blankedSentence: stripWordMarkup(blankedSentence),
        fullExampleEn: fullClean,
        exampleJp: jpClean,
        answerToken,
      };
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

const SECTION_META: Record<
  ComprehensiveSectionType,
  { title: string; subtitle: string }
> = {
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
  const getVal = (w: WordItem) =>
    direction === 'en_to_jp' ? getCleanConciseMeaning(w) : stripWordMarkup(w.word);

  const targetVal = getVal(target);
  const usedVals = new Set<string>([targetVal.toLowerCase()]);
  const distractors: WordItem[] = [];

  let guard = 0;
  while (distractors.length < 3 && guard < 300) {
    guard++;
    const cand = pool[Math.floor(Math.random() * pool.length)];
    if (!cand || cand.id === target.id) continue;
    const val = getVal(cand);
    if (usedVals.has(val.toLowerCase())) continue;
    usedVals.add(val.toLowerCase());
    distractors.push(cand);
  }

  const combined = shuffleArray([
    { word: target, isCorrect: true },
    ...distractors.map(d => ({ word: d, isCorrect: false })),
  ]);

  return combined.map((item, idx) => ({
    label: labels[idx] || String(idx + 1),
    text: getVal(item.word),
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
    let sub = meta.subtitle;
    if (
      (sec === 'example_cloze_bank' || sec === 'example_cloze_write') &&
      !options.clozeShowWordBank &&
      sec === 'example_cloze_bank'
    ) {
      sub = SECTION_META.example_cloze_write.subtitle;
    }

    if (activeSections.length > 1 || sec === 'example_cloze_bank' || sec === 'example_cloze_write') {
      const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][sIdx] || String(sIdx + 1);
      blocks.push({
        kind: 'section_header',
        sectionTitle: activeSections.length > 1 ? `大問 ${roman} : ${meta.title}` : meta.title,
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
          cloze: extractExampleCloze(w, options.clozeShowInitialHint),
          qNum: qCounter++,
        });
      }

      const bankCodeMap = new Map<number, string>();
      if (useBank && (sec === 'example_cloze_bank' || sec === 'example_cloze_write')) {
        const shuffledBank = shuffleArray(chunkBuilt);
        const bankItems = shuffledBank.map((item, idx) => {
          const code = String.fromCharCode(65 + idx);
          bankCodeMap.set(item.qNum, code);
          return { code, word: item.cloze.answerToken };
        });
        blocks.push({ kind: 'word_bank', bankItems });
      }

      for (const item of chunkBuilt) {
        const { word, cloze, qNum } = item;
        const cleanWord = stripWordMarkup(word.word);
        const conciseMeaning = getCleanConciseMeaning(word);
        const pos = getFirstPosTag(word);
        const insights = getWordInsights(word);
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
  draw: (ctx: VectorPdfContext, y: number) => void;
}

function measureQuizRenderBlock(
  vctx: VectorPdfContext,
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
    const titleH = titleFont * MM_PER_PT * 1.38;
    const subLines = block.sectionSub
      ? layoutRuns(
          vctx,
          [{ text: block.sectionSub, color: RGB_MUTED }],
          CONTENT_W - 6,
          subFont,
          1.38,
          RGB_MUTED
        )
      : [];
    const totalH = 2.6 + titleH + sumLinesHeight(subLines) + 2.2;
    return {
      height: totalH,
      draw: (drawCtx, y) => {
        drawCtx.drawRoundRect(
          MARGIN_X,
          y,
          CONTENT_W,
          totalH,
          1.8,
          RGB_SEC_BG,
          RGB_SEC_BORDER,
          0.28
        );
        drawCtx.drawText(
          block.sectionTitle || '',
          MARGIN_X + 3.0,
          y + 2.2 + titleFont * MM_PER_PT * 0.85,
          titleFont,
          true,
          RGB_ACCENT
        );
        if (subLines.length > 0) {
          drawWrappedLines(drawCtx, subLines, MARGIN_X + 3.0, y + 2.2 + titleH);
        }
      },
    };
  }

  if (block.kind === 'word_bank') {
    const items = block.bankItems || [];
    const bankFont = 9.0 * s;
    const bankLH = bankFont * MM_PER_PT * 1.5;
    const cols = items.length <= 6 ? 2 : 3;
    const cellW = (innerW - 2.6 * (cols - 1)) / cols;
    const rowCount = Math.ceil(items.length / cols);
    const titleLineH = 5.0;
    const totalH = padY * 2 + titleLineH + rowCount * bankLH;

    return {
      height: totalH,
      draw: (drawCtx, y) => {
        drawCtx.drawRoundRect(
          MARGIN_X,
          y,
          CONTENT_W,
          totalH,
          1.8,
          RGB_BG_SOFT,
          RGB_BOX_BORDER,
          0.28
        );
        drawCtx.drawText(
          'WORD BANK（語群）',
          MARGIN_X + padX,
          y + padY + 2.6,
          7.6 * s,
          true,
          RGB_ACCENT
        );

        const gridTop = y + padY + titleLineH;
        items.forEach((it, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const cx = MARGIN_X + padX + c * (cellW + 2.6);
          const cy = gridTop + r * bankLH;
          const baseY = cy + bankFont * MM_PER_PT * 0.85;
          const codeStr = `[${it.code}] `;
          drawCtx.drawText(codeStr, cx, baseY, bankFont, true, RGB_ACCENT);
          const cw = drawCtx.measureText(codeStr, bankFont, true);
          drawCtx.drawText(it.word, cx + cw, baseY, bankFont, true, RGB_DARK);
        });
      },
    };
  }

  // Question block
  const q = block.question!;
  const hasChoices = Boolean(q.choices && q.choices.length > 0);
  const qFont = 10.0 * s;
  const subFont = 8.4 * s;
  const choiceFont = 8.8 * s;

  // For MCQ, place a roomy Answer Box on the right side of the card
  const mcqRightReserve = hasChoices ? metrics.mcqBoxW + 3.5 : 0;
  const promptW = innerW - mcqRightReserve;

  const headRuns: TextRun[] = [{ text: `Q${q.qNum}. `, bold: true, color: RGB_ACCENT }];
  if (options.showWordNumbers) {
    headRuns.push({ text: `[No.${q.word.id}] `, bold: false, color: RGB_LIGHT });
  }
  headRuns.push({ text: q.promptTitle, bold: true, color: RGB_DARK });
  const headLines = layoutRuns(vctx, headRuns, promptW, qFont, metrics.lineHeightRatio, RGB_DARK);

  const subLines = q.promptSub
    ? layoutRuns(
        vctx,
        [{ text: q.promptSub, bold: false, color: RGB_MUTED }],
        promptW - 2.2,
        subFont,
        metrics.lineHeightRatio,
        RGB_MUTED
      )
    : [];

  let choicesH = 0;
  let choiceGridLines: Array<{ label: string; lines: WrappedLine[] }> = [];
  if (hasChoices && q.choices) {
    const choiceW = (promptW - 5.0) / 2;
    choiceGridLines = q.choices.map(c => ({
      label: c.label,
      lines: layoutRuns(
        vctx,
        [
          { text: `(${c.label}) `, bold: true, color: RGB_ACCENT },
          { text: c.text, bold: false, color: RGB_BODY },
        ],
        choiceW,
        choiceFont,
        metrics.lineHeightRatio,
        RGB_BODY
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

  const totalH = hasChoices
    ? Math.max(contentH, padY * 2 + metrics.mcqBoxH)
    : contentH;

  const boxLabel =
    q.sectionType === 'example_cloze_bank' && options.clozeShowWordBank
      ? '解答欄（記号または英単語）'
      : '解答欄';

  return {
    height: totalH,
    draw: (drawCtx, y) => {
      drawCtx.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.9, RGB_WHITE, RGB_BORDER_GRAY, 0.26);
      let cy = y + padY;
      cy = drawWrappedLines(drawCtx, headLines, MARGIN_X + padX, cy);

      if (subLines.length > 0) {
        cy += 1.0;
        cy = drawWrappedLines(drawCtx, subLines, MARGIN_X + padX + 2.0, cy);
      }

      if (choiceGridLines.length > 0) {
        cy += 1.6;
        const choiceW = (promptW - 5.0) / 2;
        const row1H = Math.max(
          sumLinesHeight(choiceGridLines[0]?.lines || []),
          sumLinesHeight(choiceGridLines[1]?.lines || [])
        );
        drawWrappedLines(drawCtx, choiceGridLines[0].lines, MARGIN_X + padX + 1.5, cy);
        if (choiceGridLines[1]) {
          drawWrappedLines(drawCtx, choiceGridLines[1].lines, MARGIN_X + padX + 4.2 + choiceW, cy);
        }
        cy += row1H + 1.1;
        if (choiceGridLines[2]) {
          drawWrappedLines(drawCtx, choiceGridLines[2].lines, MARGIN_X + padX + 1.5, cy);
        }
        if (choiceGridLines[3]) {
          drawWrappedLines(drawCtx, choiceGridLines[3].lines, MARGIN_X + padX + 4.2 + choiceW, cy);
        }

        // Spacious right-hand answer frame for 4択 questions
        const abX = MARGIN_X + CONTENT_W - padX - metrics.mcqBoxW;
        const abY = y + (totalH - metrics.mcqBoxH) / 2;
        drawCtx.drawRoundRect(
          abX,
          abY,
          metrics.mcqBoxW,
          metrics.mcqBoxH,
          1.5,
          RGB_BG_ANSWER_BOX,
          RGB_BOX_BORDER,
          0.32
        );
        drawCtx.drawText('解答', abX + 1.6, abY + 3.2, 6.6 * Math.min(1.05, s), true, RGB_LIGHT);
      }

      if (needsFullAnswerBox) {
        const abY = y + totalH - padY - fullBoxH;
        drawCtx.drawRoundRect(
          MARGIN_X + padX,
          abY,
          innerW,
          fullBoxH,
          1.5,
          RGB_BG_ANSWER_BOX,
          RGB_BOX_BORDER,
          0.32
        );
        drawCtx.drawText(
          boxLabel,
          MARGIN_X + padX + 2.0,
          abY + 3.3,
          6.8 * Math.min(1.05, s),
          true,
          RGB_LIGHT
        );
      }
    },
  };
}

function measureAnswerRow(
  vctx: VectorPdfContext,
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

  const ansInk = options.answerRedSheet ? RGB_RED : RGB_CRIMSON;
  const mainRuns: TextRun[] = [
    { text: `Q${q.qNum}. `, bold: true, color: RGB_ACCENT },
    { text: stripWordMarkup(q.word.word), bold: true, color: RGB_DARK },
    { text: '  →  ', bold: false, color: RGB_LIGHT },
    { text: q.answerText, bold: true, color: ansInk },
  ];
  const mainLines = layoutRuns(vctx, mainRuns, innerW, ansFont, metrics.lineHeightRatio, RGB_DARK);

  const supBlocks: WrappedLine[][] = [];
  if (options.answerIncludeExamples) {
    if (q.fullExampleEn) {
      supBlocks.push(
        layoutRuns(
          vctx,
          [
            { text: '例文: ', bold: true, color: RGB_ACCENT },
            { text: q.fullExampleEn, bold: false, color: RGB_BODY },
          ],
          innerW - 2.6,
          supFont,
          metrics.lineHeightRatio,
          RGB_BODY
        )
      );
    }
    if (q.fullExampleJp) {
      supBlocks.push(
        layoutRuns(
          vctx,
          [
            { text: '和訳: ', bold: true, color: RGB_MUTED },
            {
              text: q.fullExampleJp,
              bold: false,
              color: options.answerRedSheet ? RGB_RED : RGB_MUTED,
            },
          ],
          innerW - 2.6,
          supFont,
          metrics.lineHeightRatio,
          RGB_MUTED
        )
      );
    }
    if (q.extraExplanation) {
      supBlocks.push(
        layoutRuns(
          vctx,
          [
            { text: '補足: ', bold: true, color: RGB_MUTED },
            { text: q.extraExplanation, bold: false, color: RGB_MUTED },
          ],
          innerW - 2.6,
          supFont,
          metrics.lineHeightRatio,
          RGB_MUTED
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
    draw: (drawCtx, y) => {
      drawCtx.drawRoundRect(MARGIN_X, y, CONTENT_W, totalH, 1.7, RGB_WHITE, RGB_BORDER_GRAY, 0.24);
      let cy = y + padY;
      cy = drawWrappedLines(drawCtx, mainLines, MARGIN_X + padX, cy);
      if (supBlocks.length > 0) {
        cy += 1.0;
        for (const blk of supBlocks) {
          cy = drawWrappedLines(drawCtx, blk, MARGIN_X + padX + 2.2, cy);
          cy += 0.4;
        }
      }
    },
  };
}

export async function generateQuizPdf(
  scopeWords: WordItem[],
  allWords: WordItem[],
  options: QuizPdfOptions,
  callbacks: PdfGenerationCallbacks = {}
): Promise<boolean> {
  if (scopeWords.length === 0) return false;
  callbacks.onProgress?.(0, 1, 'フォントを準備中');

  const fonts = await loadFontPayload();
  if (callbacks.isCancelled?.()) return false;

  const { questions, blocks } = buildQuizPlan(scopeWords, allWords, options);
  if (questions.length === 0) return false;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  registerFontsOnPdf(pdf, fonts);
  const vctx = new VectorPdfContext(pdf);
  const metrics = getDensityMetrics(options.density);

  const measuredQBlocks = blocks.map(b => measureQuizRenderBlock(vctx, b, options, metrics));

  // Paginate question pages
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

  // Paginate standalone Answer Key pages
  const answerPages: MeasuredQuizBlock[][] = [];
  const ansGap = Math.max(1.6, metrics.qGap * 0.75);
  if (options.includeAnswerPage) {
    const measuredAnswers = questions.map(q => measureAnswerRow(vctx, q, options, metrics));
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

  // Render Question Pages (native vector text)
  for (let pIdx = 0; pIdx < questionPages.length; pIdx++) {
    if (callbacks.isCancelled?.()) return false;
    callbacks.onProgress?.(pIdx + 1, totalPages, '問題用紙を生成中');

    if (pIdx > 0) pdf.addPage();

    let y = drawPageChrome(vctx, {
      pageIndex: pIdx,
      totalPages,
      eyebrow: 'LEAPEST MINI-TEST · 問題用紙',
      title: options.title,
      rightMeta: `全 ${questions.length} 問 / ${dateStr}`,
      footerLeft: `Leapest 小テスト問題 · ${options.title}`,
      isFirstSectionPage: pIdx === 0,
      nameHeaderBox: pIdx === 0 && options.showNameHeader,
    });

    for (const blk of questionPages[pIdx]) {
      blk.draw(vctx, y);
      y += blk.height + metrics.qGap;
    }

    if (pIdx % 8 === 7) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  // Render Standalone Answer Key Pages (native vector text)
  for (let aIdx = 0; aIdx < answerPages.length; aIdx++) {
    if (callbacks.isCancelled?.()) return false;
    const globalIdx = questionPages.length + aIdx;
    callbacks.onProgress?.(globalIdx + 1, totalPages, '解答用紙を生成中');

    pdf.addPage();

    let y = drawPageChrome(vctx, {
      pageIndex: globalIdx,
      totalPages,
      eyebrow: options.answerRedSheet
        ? 'LEAPEST ANSWER KEY · 解答用紙（赤シート対応）'
        : 'LEAPEST ANSWER KEY · 解答・解説用紙',
      title: `${options.title} — 解答`,
      rightMeta: `全 ${questions.length} 問 / ${dateStr}`,
      footerLeft: `Leapest 小テスト解答 · ${options.title}`,
      isFirstSectionPage: aIdx === 0,
      nameHeaderBox: false,
    });

    for (const ans of answerPages[aIdx]) {
      ans.draw(vctx, y);
      y += ans.height + ansGap;
    }

    if (aIdx % 8 === 7) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  if (callbacks.isCancelled?.()) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  pdf.save(`leapest_quiz_${stamp}.pdf`);
  return true;
}
