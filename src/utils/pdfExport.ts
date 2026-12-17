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

// A4 @ ~150 DPI exact 210:297 ratio
const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN_X = 56;
const MARGIN_TOP = 54;
const MARGIN_BOTTOM = 50;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 1128

const FONT_SANS =
  "'Plus Jakarta Sans', 'Noto Sans JP', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', -apple-system, sans-serif";
const FONT_MONO = "'JetBrains Mono', 'Menlo', 'Consolas', monospace";
const FONT_IPA = "'Noto Sans', 'Charis SIL', 'DejaVu Sans', 'Lucida Sans Unicode', sans-serif";

const RED_INK = '#e11d48';
const INK_DARK = '#111827';
const INK_BODY = '#1f2937';
const INK_MUTED = '#4b5563';
const INK_LIGHT = '#6b7280';
const ACCENT_INK = '#5b21b6';
const BORDER_GRAY = '#d1d5db';
const BORDER_SOFT = '#e5e7eb';

interface DensityMetrics {
  scale: number;
  lineHeightRatio: number;
  cardPadX: number;
  cardPadY: number;
  cardGap: number;
  colGap: number;
  qGap: number;
  writeLineH: number;
}

function getDensityMetrics(density: PdfDensity): DensityMetrics {
  if (density === 'compact') {
    return {
      scale: 0.87,
      lineHeightRatio: 1.35,
      cardPadX: 14,
      cardPadY: 11,
      cardGap: 10,
      colGap: 14,
      qGap: 10,
      writeLineH: 28,
    };
  }
  if (density === 'relaxed') {
    return {
      scale: 1.14,
      lineHeightRatio: 1.56,
      cardPadX: 22,
      cardPadY: 18,
      cardGap: 18,
      colGap: 22,
      qGap: 20,
      writeLineH: 42,
    };
  }
  return {
    scale: 1.0,
    lineHeightRatio: 1.44,
    cardPadX: 18,
    cardPadY: 14,
    cardGap: 14,
    colGap: 18,
    qGap: 14,
    writeLineH: 34,
  };
}

export interface TextRun {
  text: string;
  bold?: boolean;
  color?: string;
  mono?: boolean;
}

interface PositionedRun {
  text: string;
  bold: boolean;
  color: string;
  mono: boolean;
  width: number;
}

interface WrappedLine {
  runs: PositionedRun[];
  height: number;
}

export function tokenizeRichText(raw: string): Array<{ text: string; bold: boolean }> {
  if (!raw) return [];
  const clean = raw.replace(/\\/g, '');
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

function buildFontSpec(
  size: number,
  bold: boolean,
  mono: boolean,
  family = FONT_SANS
): string {
  const weight = bold ? '700' : '500';
  const fam = mono ? FONT_MONO : family;
  return `${weight} ${Math.round(size)}px ${fam}`;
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
  // Keep ASCII words/numbers together, split CJK/spaces cleanly
  const chunks: string[] = [];
  const re = /([A-Za-z0-9'’_-]+|[ \t]+|.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    chunks.push(m[0]);
  }
  return chunks;
}

function layoutRuns(
  ctx: CanvasRenderingContext2D,
  runs: TextRun[],
  maxWidth: number,
  fontSize: number,
  lineHeight: number,
  defaultColor = INK_BODY,
  family = FONT_SANS
): WrappedLine[] {
  const lines: WrappedLine[] = [];
  let currentLine: PositionedRun[] = [];
  let currentWidth = 0;

  const pushLine = () => {
    lines.push({ runs: currentLine, height: lineHeight });
    currentLine = [];
    currentWidth = 0;
  };

  for (const run of runs) {
    if (!run.text) continue;
    const bold = Boolean(run.bold);
    const mono = Boolean(run.mono);
    const color = run.color || defaultColor;
    ctx.font = buildFontSpec(fontSize, bold, mono, family);

    const paragraphs = run.text.split(/\r?\n/);
    for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
      if (pIdx > 0) {
        pushLine();
      }
      const chunks = splitIntoAtomicChunks(paragraphs[pIdx]);
      for (const chunk of chunks) {
        if (currentWidth === 0 && /^[ \t]+$/.test(chunk)) {
          continue;
        }
        let w = ctx.measureText(chunk).width;

        if (currentWidth + w > maxWidth && currentLine.length > 0 && !KINSOKU_HEAD.has(chunk)) {
          pushLine();
          if (/^[ \t]+$/.test(chunk)) {
            continue;
          }
        }

        // If a single long ASCII chunk exceeds maxWidth on an empty line, split char-by-char
        if (currentWidth === 0 && w > maxWidth && chunk.length > 1) {
          for (const ch of chunk) {
            const cw = ctx.measureText(ch).width;
            if (currentWidth + cw > maxWidth && currentLine.length > 0) {
              pushLine();
            }
            const last = currentLine[currentLine.length - 1];
            if (last && last.bold === bold && last.color === color && last.mono === mono) {
              last.text += ch;
              last.width += cw;
            } else {
              currentLine.push({ text: ch, bold, color, mono, width: cw });
            }
            currentWidth += cw;
          }
          continue;
        }

        const last = currentLine[currentLine.length - 1];
        if (last && last.bold === bold && last.color === color && last.mono === mono) {
          last.text += chunk;
          last.width += w;
        } else {
          currentLine.push({ text: chunk, bold, color, mono, width: w });
        }
        currentWidth += w;
      }
    }
  }

  if (currentLine.length > 0 || lines.length === 0) {
    lines.push({ runs: currentLine, height: lineHeight });
  }
  return lines;
}

function drawWrappedLines(
  ctx: CanvasRenderingContext2D,
  lines: WrappedLine[],
  startX: number,
  startY: number,
  fontSize: number,
  family = FONT_SANS
): number {
  let y = startY;
  ctx.textBaseline = 'top';
  for (const line of lines) {
    let x = startX;
    for (const seg of line.runs) {
      ctx.font = buildFontSpec(fontSize, seg.bold, seg.mono, family);
      ctx.fillStyle = seg.color;
      ctx.fillText(seg.text, x, y);
      x += seg.width;
    }
    y += line.height;
  }
  return y;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string,
  stroke?: string,
  lineWidth = 1.5
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function createA4Canvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  return { canvas, ctx };
}

function drawPageChrome(
  ctx: CanvasRenderingContext2D,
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
    ctx.textBaseline = 'top';
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.fillStyle = INK_LIGHT;
    ctx.fillText(eyebrow, MARGIN_X, cursorY);

    ctx.font = `800 32px ${FONT_SANS}`;
    ctx.fillStyle = INK_DARK;
    ctx.fillText(title, MARGIN_X, cursorY + 22);

    ctx.font = `600 17px ${FONT_MONO}`;
    ctx.fillStyle = INK_MUTED;
    const metaW = ctx.measureText(rightMeta).width;
    ctx.fillText(rightMeta, PAGE_W - MARGIN_X - metaW, cursorY + 32);

    cursorY += 68;

    if (nameHeaderBox) {
      drawRoundRect(ctx, MARGIN_X, cursorY, CONTENT_W, 44, 10, '#f9fafb', BORDER_GRAY, 1.5);
      ctx.font = `600 16px ${FONT_SANS}`;
      ctx.fillStyle = INK_MUTED;
      ctx.fillText('クラス・組:', MARGIN_X + 16, cursorY + 13);
      ctx.fillText('氏名:', MARGIN_X + 280, cursorY + 13);
      ctx.fillText('得点:          /          点', PAGE_W - MARGIN_X - 240, cursorY + 13);
      cursorY += 56;
    }

    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, cursorY);
    ctx.lineTo(PAGE_W - MARGIN_X, cursorY);
    ctx.stroke();
    cursorY += 18;
  } else {
    ctx.textBaseline = 'top';
    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.fillStyle = INK_DARK;
    ctx.fillText(`${eyebrow} · ${title}`, MARGIN_X, cursorY);

    ctx.font = `600 15px ${FONT_MONO}`;
    ctx.fillStyle = INK_LIGHT;
    const metaW = ctx.measureText(rightMeta).width;
    ctx.fillText(rightMeta, PAGE_W - MARGIN_X - metaW, cursorY);

    cursorY += 28;
    ctx.strokeStyle = BORDER_GRAY;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, cursorY);
    ctx.lineTo(PAGE_W - MARGIN_X, cursorY);
    ctx.stroke();
    cursorY += 16;
  }

  // Footer
  const footerLineY = PAGE_H - MARGIN_BOTTOM - 26;
  ctx.strokeStyle = BORDER_SOFT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, footerLineY);
  ctx.lineTo(PAGE_W - MARGIN_X, footerLineY);
  ctx.stroke();

  ctx.textBaseline = 'top';
  ctx.font = `600 15px ${FONT_MONO}`;
  ctx.fillStyle = INK_LIGHT;
  ctx.fillText(footerLeft, MARGIN_X, footerLineY + 10);

  const pageLabel = `Page ${pageIndex + 1} / ${totalPages}`;
  const pageW = ctx.measureText(pageLabel).width;
  ctx.fillText(pageLabel, PAGE_W - MARGIN_X - pageW, footerLineY + 10);

  return cursorY;
}

function getBodyBounds(isFirstSectionPage: boolean, nameHeaderBox?: boolean): {
  topY: number;
  bottomY: number;
} {
  let topY = MARGIN_TOP;
  if (isFirstSectionPage) {
    topY += 68 + (nameHeaderBox ? 56 : 0) + 18;
  } else {
    topY += 28 + 16;
  }
  const bottomY = PAGE_H - MARGIN_BOTTOM - 36;
  return { topY, bottomY };
}

// ============================================================================
// WORDBOOK PDF RENDERER
// ============================================================================

interface MeasuredWordCard {
  word: WordItem;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void;
}

function buildMeasuredWordCard(
  ctx: CanvasRenderingContext2D,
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

  const numFont = 16 * s;
  const wordFont = (options.layout === 'compact_2col' ? 23 : 26) * s;
  const ipaFont = 16 * s;
  const bodyFont = (options.layout === 'compact_2col' ? 16.5 : 18) * s;
  const subFont = (options.layout === 'compact_2col' ? 15 : 16.5) * s;
  const metaFont = 14.5 * s;

  const bodyLH = Math.round(bodyFont * metrics.lineHeightRatio);
  const subLH = Math.round(subFont * metrics.lineHeightRatio);
  const metaLH = Math.round(metaFont * metrics.lineHeightRatio);

  // Header line height
  const checkboxReserve = options.showCheckboxes ? 72 : 0;
  const headerRuns: TextRun[] = [];
  if (options.showWordNumber) {
    headerRuns.push({ text: `No.${word.id}  `, bold: true, color: INK_LIGHT, mono: true });
  }
  headerRuns.push({ text: stripWordMarkup(word.word), bold: true, color: INK_DARK });
  if (phonetic) {
    headerRuns.push({ text: `  ${phonetic}`, bold: false, color: INK_MUTED });
  }
  const headerLines = layoutRuns(
    ctx,
    headerRuns,
    Math.max(120, innerW - checkboxReserve),
    wordFont,
    Math.round(wordFont * 1.28),
    INK_DARK
  );

  // Meaning blocks
  const meaningBlocks: WrappedLine[][] = [];
  if (options.showMeanings) {
    const shownEntries = entries.slice(0, Math.max(1, options.maxMeanings));
    for (const entry of shownEntries) {
      const runs: TextRun[] = [];
      const baseColor = options.redSheetMode === 'all_meaning' ? RED_INK : INK_BODY;
      if (entry.circledNum) {
        runs.push({ text: `${entry.circledNum} `, bold: true, color: baseColor });
      }
      if (options.showPosTag && entry.posTag) {
        runs.push({ text: `${entry.posTag} `, bold: true, color: baseColor, mono: true });
      }
      const tokens = tokenizeRichText(entry.meaningText);
      for (const tok of tokens) {
        let col = baseColor;
        if (options.redSheetMode === 'all_meaning') {
          col = RED_INK;
        } else if (options.redSheetMode === 'bold_markers' && tok.bold) {
          col = RED_INK;
        }
        runs.push({ text: tok.text, bold: tok.bold, color: col });
      }
      meaningBlocks.push(layoutRuns(ctx, runs, innerW, bodyFont, bodyLH, baseColor));
    }
  }

  // Examples block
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
        const runs: TextRun[] = prefix ? [{ text: prefix, bold: true, color: ACCENT_INK }] : [];
        for (const tok of tokenizeRichText(ex.exampleEn)) {
          runs.push({ text: tok.text, bold: tok.bold, color: INK_BODY });
        }
        enLines = layoutRuns(ctx, runs, innerW, subFont, subLH, INK_BODY);
      }

      if (options.showExampleJp && ex.exampleJp) {
        const prefix = ex.circledNum ? `${ex.circledNum} ` : '';
        const jpBase = options.redSheetMode === 'all_meaning' ? RED_INK : INK_MUTED;
        const runs: TextRun[] = prefix ? [{ text: prefix, bold: true, color: jpBase }] : [];
        for (const tok of tokenizeRichText(ex.exampleJp)) {
          const col =
            options.redSheetMode === 'all_meaning'
              ? RED_INK
              : options.redSheetMode === 'bold_markers' && tok.bold
              ? RED_INK
              : jpBase;
          runs.push({ text: tok.text, bold: tok.bold, color: col });
        }
        jpLines = layoutRuns(ctx, runs, innerW, subFont, subLH, jpBase);
      }

      if (enLines || jpLines) {
        exampleBlocks.push({ enLines, jpLines });
      }
    }
  }

  // Extra metadata blocks
  const extraBlocks: WrappedLine[][] = [];
  if (verbConj) {
    const isIrr = Boolean(verbConj.pattern && verbConj.pattern !== '規則変化 (Regular)');
    const runs: TextRun[] = [
      {
        text: isIrr ? `[不規則 ${verbConj.pattern}型] ` : '[活用] ',
        bold: true,
        color: isIrr ? '#b45309' : ACCENT_INK,
        mono: true,
      },
      {
        text: `${verbConj.base} - ${verbConj.past} - ${verbConj.pp} - ${verbConj.ing}`,
        bold: isIrr,
        color: INK_BODY,
        mono: true,
      },
    ];
    extraBlocks.push(layoutRuns(ctx, runs, innerW, metaFont, metaLH, INK_BODY));
  }

  if (options.showMemoryTip && insights.memoryTip) {
    const tipCol = options.redSheetMode === 'all_meaning' ? RED_INK : INK_MUTED;
    extraBlocks.push(
      layoutRuns(
        ctx,
        [
          { text: '覚え方: ', bold: true, color: ACCENT_INK },
          { text: insights.memoryTip, bold: false, color: tipCol },
        ],
        innerW,
        metaFont,
        metaLH,
        tipCol
      )
    );
  }

  if (options.showGrammarNote && insights.grammarNote) {
    extraBlocks.push(
      layoutRuns(
        ctx,
        [
          { text: '語法: ', bold: true, color: ACCENT_INK },
          { text: insights.grammarNote, bold: false, color: INK_MUTED },
        ],
        innerW,
        metaFont,
        metaLH,
        INK_MUTED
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
        ctx,
        [
          { text: '派生語: ', bold: true, color: ACCENT_INK },
          { text: derivStr, bold: false, color: INK_MUTED },
        ],
        innerW,
        metaFont,
        metaLH,
        INK_MUTED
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
        ctx,
        [
          { text: '熟語: ', bold: true, color: ACCENT_INK },
          { text: idiomStr, bold: false, color: INK_MUTED },
        ],
        innerW,
        metaFont,
        metaLH,
        INK_MUTED
      )
    );
  }

  // Compute total height
  let totalH = padY * 2;
  totalH += headerLines.reduce((acc, l) => acc + l.height, 0);
  if (meaningBlocks.length > 0) {
    totalH += 6;
    for (const blk of meaningBlocks) {
      totalH += blk.reduce((a, l) => a + l.height, 0) + 3;
    }
  }
  if (exampleBlocks.length > 0) {
    totalH += 10;
    for (const ex of exampleBlocks) {
      if (ex.enLines) totalH += ex.enLines.reduce((a, l) => a + l.height, 0);
      if (ex.jpLines) totalH += ex.jpLines.reduce((a, l) => a + l.height, 0) + 2;
      totalH += 4;
    }
  }
  if (extraBlocks.length > 0) {
    totalH += 8;
    for (const blk of extraBlocks) {
      totalH += blk.reduce((a, l) => a + l.height, 0) + 4;
    }
  }

  return {
    word,
    height: Math.ceil(totalH),
    draw: (drawCtx, x, y, w, h) => {
      drawRoundRect(drawCtx, x, y, w, h, 12, '#ffffff', BORDER_GRAY, 1.5);
      let curY = y + padY;

      // Draw checkboxes top-right
      if (options.showCheckboxes) {
        const boxSize = Math.round(16 * Math.min(1.1, Math.max(0.85, s)));
        const gap = 6;
        const startBx = x + w - padX - (boxSize * 3 + gap * 2);
        const by = curY + 4;
        for (let b = 0; b < 3; b++) {
          drawRoundRect(
            drawCtx,
            startBx + b * (boxSize + gap),
            by,
            boxSize,
            boxSize,
            3,
            '#ffffff',
            '#9ca3af',
            1.4
          );
        }
      }

      // Draw header with explicit mixed font sizing feel via drawWrappedLines
      // Render line-by-line nicely
      drawCtx.textBaseline = 'top';
      for (let li = 0; li < headerLines.length; li++) {
        const line = headerLines[li];
        let hx = x + padX;
        for (const seg of line.runs) {
          const isNo = seg.mono;
          const isIpa = !seg.bold && !seg.mono && seg.color === INK_MUTED;
          const fSize = isNo ? numFont : isIpa ? ipaFont : wordFont;
          const fam = isIpa ? FONT_IPA : FONT_SANS;
          drawCtx.font = buildFontSpec(fSize, seg.bold, seg.mono, fam);
          drawCtx.fillStyle = seg.color;
          const yOff = isNo || isIpa ? Math.max(0, (wordFont - fSize) * 0.72) : 0;
          drawCtx.fillText(seg.text, hx, curY + yOff);
          hx += drawCtx.measureText(seg.text).width;
        }
        curY += line.height;
      }

      if (meaningBlocks.length > 0) {
        curY += 6;
        for (const blk of meaningBlocks) {
          curY = drawWrappedLines(drawCtx, blk, x + padX, curY, bodyFont);
          curY += 3;
        }
      }

      if (exampleBlocks.length > 0) {
        curY += 5;
        drawCtx.strokeStyle = BORDER_SOFT;
        drawCtx.lineWidth = 1.2;
        drawCtx.beginPath();
        drawCtx.moveTo(x + padX, curY);
        drawCtx.lineTo(x + w - padX, curY);
        drawCtx.stroke();
        curY += 6;

        for (const ex of exampleBlocks) {
          if (ex.enLines) {
            curY = drawWrappedLines(drawCtx, ex.enLines, x + padX, curY, subFont);
          }
          if (ex.jpLines) {
            curY += 2;
            curY = drawWrappedLines(drawCtx, ex.jpLines, x + padX, curY, subFont);
          }
          curY += 4;
        }
      }

      if (extraBlocks.length > 0) {
        curY += 4;
        drawCtx.strokeStyle = BORDER_SOFT;
        drawCtx.lineWidth = 1;
        drawCtx.beginPath();
        drawCtx.moveTo(x + padX, curY);
        drawCtx.lineTo(x + w - padX, curY);
        drawCtx.stroke();
        curY += 5;

        for (const blk of extraBlocks) {
          curY = drawWrappedLines(drawCtx, blk, x + padX, curY, metaFont);
          curY += 4;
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
  const metrics = getDensityMetrics(options.density);
  const { canvas: measureCanvas, ctx: mCtx } = createA4Canvas();
  measureCanvas.width = PAGE_W;

  // Build row units
  type RowUnit = {
    height: number;
    draw: (ctx: CanvasRenderingContext2D, y: number) => void;
  };
  const rows: RowUnit[] = [];

  if (options.layout === 'detailed_1col') {
    for (const w of words) {
      const card = buildMeasuredWordCard(mCtx, w, CONTENT_W, options, metrics);
      rows.push({
        height: card.height,
        draw: (ctx, y) => card.draw(ctx, MARGIN_X, y, CONTENT_W, card.height),
      });
    }
  } else {
    const colW = Math.floor((CONTENT_W - metrics.colGap) / 2);
    for (let i = 0; i < words.length; i += 2) {
      const left = buildMeasuredWordCard(mCtx, words[i], colW, options, metrics);
      const right = words[i + 1]
        ? buildMeasuredWordCard(mCtx, words[i + 1], colW, options, metrics)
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

  // Paginate cleanly across A4 pages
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
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const { canvas, ctx } = createA4Canvas();

  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    if (callbacks.isCancelled?.()) return false;
    callbacks.onProgress?.(pIdx + 1, totalPages, '単語帳PDFを生成中');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    let y = drawPageChrome(ctx, {
      pageIndex: pIdx,
      totalPages,
      eyebrow: 'LEAPEST VOCABULARY WORKSHEET',
      title: options.title,
      rightMeta: `全 ${words.length} 語 / ${dateStr}`,
      footerLeft: `Leapest 単語帳 · ${options.title}`,
      isFirstSectionPage: pIdx === 0,
    });

    for (const row of pages[pIdx]) {
      row.draw(ctx, y);
      y += row.height + metrics.cardGap;
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.9);
    if (pIdx > 0) pdf.addPage();
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

    if (pIdx % 4 === 3) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  if (callbacks.isCancelled?.()) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  pdf.save(`leapest_wordbook_${stamp}.pdf`);
  return true;
}

// ============================================================================
// MINI-QUIZ PDF GENERATOR (8 FORMATS + WORD BANK + ANSWER KEY PAGES)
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

    // 1) Check explicit **...** target inside example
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

    // 2) Fallback: match stem inside exampleEn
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

  // Fallback if word has no example sentence in CSV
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
    subtitle: '次の英単語の意味として最も適切なものをア〜エから1つ選びなさい。',
  },
  mcq_jp_to_en: {
    title: '4択クイズ (日本語 → 英語)',
    subtitle: '次の意味に当てはまる英単語をア〜エから1つ選びなさい。',
  },
  example_cloze_write: {
    title: '例文の英単語穴埋め (記述式)',
    subtitle: '文脈に合う適切な英単語を空欄に記入しなさい。',
  },
  example_cloze_bank: {
    title: '例文の英単語穴埋め (語群選択式)',
    subtitle: '下の語群から最も適切な英単語を選び、記号または語を答えなさい。',
  },
  written_en_to_jp: {
    title: '意味記述テスト (英語 → 日本語)',
    subtitle: '次の英単語の日本語訳を書きなさい。',
  },
  written_jp_to_en: {
    title: '英単語記述テスト (日本語 → 英語)',
    subtitle: '次の意味を表す英単語を書きなさい。',
  },
  spelling_hint: {
    title: '頭文字・文字数ヒント付きスペルテスト',
    subtitle: '日本語訳と頭文字・文字数ヒントを参考に、正しい英単語を綴りなさい。',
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

  // Partition words smartly: give words WITH examples to example_cloze sections first
  const withEx = baseList.filter(isWordWithExample);
  const withoutEx = baseList.filter(w => !isWordWithExample(w));
  const orderedPool = [...withEx, ...withoutEx].slice(0, maxQ);

  // Split orderedPool across activeSections
  const sectionBuckets = new Map<ComprehensiveSectionType, WordItem[]>();
  activeSections.forEach(sec => sectionBuckets.set(sec, []));

  // Assign example-capable words preferentially to cloze sections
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
        // First item in remaining is already prioritized to have examples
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
    // Only cloze section active -> all items go there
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

    // For word bank cloze, split into solvable chunks of max 10 items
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
          const code = String.fromCharCode(65 + idx); // A, B, C...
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
          // spelling_hint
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
  draw: (ctx: CanvasRenderingContext2D, y: number) => void;
}

function measureQuizRenderBlock(
  ctx: CanvasRenderingContext2D,
  block: QuizRenderBlock,
  options: QuizPdfOptions,
  metrics: DensityMetrics
): MeasuredQuizBlock {
  const s = metrics.scale;
  const padX = metrics.cardPadX;
  const padY = metrics.cardPadY;
  const innerW = CONTENT_W - padX * 2;

  if (block.kind === 'section_header') {
    const titleFont = 20 * s;
    const subFont = 15 * s;
    const subLines = block.sectionSub
      ? layoutRuns(ctx, [{ text: block.sectionSub, color: INK_MUTED }], CONTENT_W - 24, subFont, Math.round(subFont * 1.4))
      : [];
    const totalH = 14 + Math.round(titleFont * 1.4) + subLines.reduce((a, l) => a + l.height, 0) + 12;
    return {
      height: totalH,
      draw: (drawCtx, y) => {
        drawRoundRect(drawCtx, MARGIN_X, y, CONTENT_W, totalH, 10, '#f3f0ff', '#c4b5fd', 1.5);
        drawCtx.textBaseline = 'top';
        drawCtx.font = `800 ${Math.round(titleFont)}px ${FONT_SANS}`;
        drawCtx.fillStyle = ACCENT_INK;
        drawCtx.fillText(block.sectionTitle || '', MARGIN_X + 14, y + 10);
        if (subLines.length > 0) {
          drawWrappedLines(drawCtx, subLines, MARGIN_X + 14, y + 12 + Math.round(titleFont * 1.35), subFont);
        }
      },
    };
  }

  if (block.kind === 'word_bank') {
    const items = block.bankItems || [];
    const bankFont = 17 * s;
    const bankLH = Math.round(bankFont * 1.5);
    const cols = items.length <= 6 ? 2 : 3;
    const cellW = Math.floor((innerW - 12 * (cols - 1)) / cols);
    const rowCount = Math.ceil(items.length / cols);
    const totalH = padY * 2 + 28 + rowCount * bankLH;

    return {
      height: totalH,
      draw: (drawCtx, y) => {
        drawRoundRect(drawCtx, MARGIN_X, y, CONTENT_W, totalH, 10, '#f9fafb', '#9ca3af', 1.5);
        drawCtx.textBaseline = 'top';
        drawCtx.font = `800 ${Math.round(14.5 * s)}px ${FONT_MONO}`;
        drawCtx.fillStyle = ACCENT_INK;
        drawCtx.fillText('WORD BANK（語群）', MARGIN_X + padX, y + padY);

        const gridTop = y + padY + 26;
        items.forEach((it, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const cx = MARGIN_X + padX + c * (cellW + 12);
          const cy = gridTop + r * bankLH;
          drawCtx.font = `800 ${Math.round(bankFont)}px ${FONT_MONO}`;
          drawCtx.fillStyle = ACCENT_INK;
          const codeStr = `[${it.code}] `;
          drawCtx.fillText(codeStr, cx, cy);
          const cw = drawCtx.measureText(codeStr).width;
          drawCtx.font = `700 ${Math.round(bankFont)}px ${FONT_SANS}`;
          drawCtx.fillStyle = INK_DARK;
          drawCtx.fillText(it.word, cx + cw, cy);
        });
      },
    };
  }

  // Question block
  const q = block.question!;
  const qFont = 19 * s;
  const qLH = Math.round(qFont * metrics.lineHeightRatio);
  const subFont = 16 * s;
  const subLH = Math.round(subFont * metrics.lineHeightRatio);

  const headRuns: TextRun[] = [{ text: `Q${q.qNum}. `, bold: true, color: ACCENT_INK, mono: true }];
  if (options.showWordNumbers) {
    headRuns.push({ text: `[No.${q.word.id}] `, bold: false, color: INK_LIGHT, mono: true });
  }
  headRuns.push({ text: q.promptTitle, bold: true, color: INK_DARK });
  const headLines = layoutRuns(ctx, headRuns, innerW, qFont, qLH, INK_DARK);

  const subLines = q.promptSub
    ? layoutRuns(ctx, [{ text: q.promptSub, bold: false, color: INK_MUTED }], innerW - 12, subFont, subLH, INK_MUTED)
    : [];

  let choicesH = 0;
  let choiceGridLines: Array<{ label: string; lines: WrappedLine[] }> = [];
  if (q.choices && q.choices.length > 0) {
    const choiceW = Math.floor((innerW - 24) / 2);
    const choiceFont = 16.5 * s;
    const choiceLH = Math.round(choiceFont * metrics.lineHeightRatio);
    choiceGridLines = q.choices.map(c => ({
      label: c.label,
      lines: layoutRuns(
        ctx,
        [
          { text: `(${c.label}) `, bold: true, color: ACCENT_INK },
          { text: c.text, bold: false, color: INK_BODY },
        ],
        choiceW,
        choiceFont,
        choiceLH,
        INK_BODY
      ),
    }));
    const row1H = Math.max(
      choiceGridLines[0]?.lines.reduce((a, l) => a + l.height, 0) || 0,
      choiceGridLines[1]?.lines.reduce((a, l) => a + l.height, 0) || 0
    );
    const row2H = Math.max(
      choiceGridLines[2]?.lines.reduce((a, l) => a + l.height, 0) || 0,
      choiceGridLines[3]?.lines.reduce((a, l) => a + l.height, 0) || 0
    );
    choicesH = row1H + row2H + 14;
  }

  const needsWriteLine = !q.choices || q.choices.length === 0;
  const writeH = needsWriteLine ? metrics.writeLineH : 0;

  let totalH = padY * 2 + headLines.reduce((a, l) => a + l.height, 0);
  if (subLines.length > 0) {
    totalH += 5 + subLines.reduce((a, l) => a + l.height, 0);
  }
  if (choicesH > 0) {
    totalH += 8 + choicesH;
  }
  if (writeH > 0) {
    totalH += writeH;
  }

  return {
    height: Math.ceil(totalH),
    draw: (drawCtx, y) => {
      drawRoundRect(drawCtx, MARGIN_X, y, CONTENT_W, totalH, 10, '#ffffff', BORDER_GRAY, 1.4);
      let cy = y + padY;
      cy = drawWrappedLines(drawCtx, headLines, MARGIN_X + padX, cy, qFont);

      if (subLines.length > 0) {
        cy += 5;
        cy = drawWrappedLines(drawCtx, subLines, MARGIN_X + padX + 10, cy, subFont);
      }

      if (choiceGridLines.length > 0) {
        cy += 8;
        const choiceW = Math.floor((innerW - 24) / 2);
        const choiceFont = 16.5 * s;
        const row1H = Math.max(
          choiceGridLines[0]?.lines.reduce((a, l) => a + l.height, 0) || 0,
          choiceGridLines[1]?.lines.reduce((a, l) => a + l.height, 0) || 0
        );
        drawWrappedLines(drawCtx, choiceGridLines[0].lines, MARGIN_X + padX + 8, cy, choiceFont);
        if (choiceGridLines[1]) {
          drawWrappedLines(drawCtx, choiceGridLines[1].lines, MARGIN_X + padX + 20 + choiceW, cy, choiceFont);
        }
        cy += row1H + 6;
        if (choiceGridLines[2]) {
          drawWrappedLines(drawCtx, choiceGridLines[2].lines, MARGIN_X + padX + 8, cy, choiceFont);
        }
        if (choiceGridLines[3]) {
          drawWrappedLines(drawCtx, choiceGridLines[3].lines, MARGIN_X + padX + 20 + choiceW, cy, choiceFont);
        }
      }

      if (needsWriteLine) {
        const lineY = y + totalH - padY - 6;
        drawCtx.textBaseline = 'bottom';
        drawCtx.font = `600 ${Math.round(14 * s)}px ${FONT_SANS}`;
        drawCtx.fillStyle = INK_LIGHT;
        drawCtx.fillText('解答欄:', MARGIN_X + padX, lineY);
        const lblW = drawCtx.measureText('解答欄: ').width;
        drawCtx.strokeStyle = '#9ca3af';
        drawCtx.lineWidth = 1.4;
        drawCtx.beginPath();
        drawCtx.moveTo(MARGIN_X + padX + lblW, lineY - 2);
        drawCtx.lineTo(MARGIN_X + CONTENT_W - padX, lineY - 2);
        drawCtx.stroke();
      }
    },
  };
}

function measureAnswerRow(
  ctx: CanvasRenderingContext2D,
  q: GeneratedQuizQuestion,
  options: QuizPdfOptions,
  metrics: DensityMetrics
): MeasuredQuizBlock {
  const s = metrics.scale;
  const padX = metrics.cardPadX;
  const padY = Math.max(9, Math.round(metrics.cardPadY * 0.8));
  const innerW = CONTENT_W - padX * 2;
  const ansFont = 17.5 * s;
  const ansLH = Math.round(ansFont * metrics.lineHeightRatio);
  const supFont = 15 * s;
  const supLH = Math.round(supFont * metrics.lineHeightRatio);

  const ansInk = options.answerRedSheet ? RED_INK : '#be123c';
  const mainRuns: TextRun[] = [
    { text: `Q${q.qNum}. `, bold: true, color: ACCENT_INK, mono: true },
    { text: stripWordMarkup(q.word.word), bold: true, color: INK_DARK },
    { text: '  →  ', bold: false, color: INK_LIGHT },
    { text: q.answerText, bold: true, color: ansInk },
  ];
  const mainLines = layoutRuns(ctx, mainRuns, innerW, ansFont, ansLH, INK_DARK);

  const supBlocks: WrappedLine[][] = [];
  if (options.answerIncludeExamples) {
    if (q.fullExampleEn) {
      supBlocks.push(
        layoutRuns(
          ctx,
          [
            { text: '例文: ', bold: true, color: ACCENT_INK },
            { text: q.fullExampleEn, bold: false, color: INK_BODY },
          ],
          innerW - 14,
          supFont,
          supLH,
          INK_BODY
        )
      );
    }
    if (q.fullExampleJp) {
      supBlocks.push(
        layoutRuns(
          ctx,
          [
            { text: '和訳: ', bold: true, color: INK_MUTED },
            {
              text: q.fullExampleJp,
              bold: false,
              color: options.answerRedSheet ? RED_INK : INK_MUTED,
            },
          ],
          innerW - 14,
          supFont,
          supLH,
          INK_MUTED
        )
      );
    }
    if (q.extraExplanation) {
      supBlocks.push(
        layoutRuns(
          ctx,
          [
            { text: '補足: ', bold: true, color: INK_MUTED },
            { text: q.extraExplanation, bold: false, color: INK_MUTED },
          ],
          innerW - 14,
          supFont,
          supLH,
          INK_MUTED
        )
      );
    }
  }

  let totalH = padY * 2 + mainLines.reduce((a, l) => a + l.height, 0);
  if (supBlocks.length > 0) {
    totalH += 5;
    for (const blk of supBlocks) {
      totalH += blk.reduce((a, l) => a + l.height, 0) + 2;
    }
  }

  return {
    height: Math.ceil(totalH),
    draw: (drawCtx, y) => {
      drawRoundRect(drawCtx, MARGIN_X, y, CONTENT_W, totalH, 9, '#ffffff', BORDER_GRAY, 1.2);
      let cy = y + padY;
      cy = drawWrappedLines(drawCtx, mainLines, MARGIN_X + padX, cy, ansFont);
      if (supBlocks.length > 0) {
        cy += 5;
        for (const blk of supBlocks) {
          cy = drawWrappedLines(drawCtx, blk, MARGIN_X + padX + 12, cy, supFont);
          cy += 2;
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
  const metrics = getDensityMetrics(options.density);
  const { ctx: mCtx } = createA4Canvas();

  const { questions, blocks } = buildQuizPlan(scopeWords, allWords, options);
  if (questions.length === 0) return false;

  const measuredQBlocks = blocks.map(b => measureQuizRenderBlock(mCtx, b, options, metrics));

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
  if (options.includeAnswerPage) {
    const measuredAnswers = questions.map(q => measureAnswerRow(mCtx, q, options, metrics));
    let curAnsPage: MeasuredQuizBlock[] = [];
    let ansUsedH = 0;
    const ansGap = Math.max(8, Math.round(metrics.qGap * 0.75));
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
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const { canvas, ctx } = createA4Canvas();

  // Render Question Pages
  for (let pIdx = 0; pIdx < questionPages.length; pIdx++) {
    if (callbacks.isCancelled?.()) return false;
    callbacks.onProgress?.(pIdx + 1, totalPages, '問題用紙を生成中');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    let y = drawPageChrome(ctx, {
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
      blk.draw(ctx, y);
      y += blk.height + metrics.qGap;
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.9);
    if (pIdx > 0) pdf.addPage();
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

    if (pIdx % 4 === 3) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  // Render Standalone Answer Key Pages
  const ansGap = Math.max(8, Math.round(metrics.qGap * 0.75));
  for (let aIdx = 0; aIdx < answerPages.length; aIdx++) {
    if (callbacks.isCancelled?.()) return false;
    const globalIdx = questionPages.length + aIdx;
    callbacks.onProgress?.(globalIdx + 1, totalPages, '解答用紙を生成中');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    let y = drawPageChrome(ctx, {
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
      ans.draw(ctx, y);
      y += ans.height + ansGap;
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.9);
    pdf.addPage();
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

    if (aIdx % 4 === 3) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  if (callbacks.isCancelled?.()) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  pdf.save(`leapest_quiz_${stamp}.pdf`);
  return true;
}
