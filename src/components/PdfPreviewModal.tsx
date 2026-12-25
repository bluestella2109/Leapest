import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Download,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  FileText,
  Columns2,
  LayoutGrid,
  EyeOff,
  Loader2,
  ArrowLeft,
  Minimize2,
  Maximize2,
  Shuffle,
} from 'lucide-react';
import {
  PdfBuiltPage,
  PdfDensity,
  PdfFontRole,
  PDF_MM_PER_PT,
  WordbookRedSheetMode,
  GrammarRedSheetMode,
} from '../utils/pdfExport';

type PreviewViewMode = 'single' | 'spread' | 'grid';

interface PdfPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'wordbook' | 'quiz' | 'grammar_list' | 'grammar_quiz';
  title: string;
  pages: PdfBuiltPage[];
  isBuilding: boolean;
  isExporting: boolean;
  exportProgress?: { current: number; total: number; stage?: string } | null;
  itemSummaryLabel: string;
  answerStartPageIndex: number | null;
  // Synced real-time layout controls
  density: PdfDensity;
  onChangeDensity: (d: PdfDensity) => void;
  wordbookLayout?: 'detailed_1col' | 'compact_2col';
  onChangeWordbookLayout?: (l: 'detailed_1col' | 'compact_2col') => void;
  wordbookRedSheetMode?: WordbookRedSheetMode;
  onChangeWordbookRedSheetMode?: (m: WordbookRedSheetMode) => void;
  grammarRedSheetMode?: GrammarRedSheetMode;
  onChangeGrammarRedSheetMode?: (m: GrammarRedSheetMode) => void;
  quizIncludeAnswerPage?: boolean;
  onToggleQuizIncludeAnswerPage?: () => void;
  quizAnswerRedSheet?: boolean;
  onToggleQuizAnswerRedSheet?: () => void;
  onReshuffleQuiz?: () => void;
  onDownloadPdf: () => void;
}

const SVG_FONT_FAMILY: Record<PdfFontRole, string> = {
  en: "'LeapestPdfEn', 'Inter', sans-serif",
  jp: "'LeapestPdfJp', 'Noto Sans JP', sans-serif",
  ipa: "'LeapestPdfIpa', 'DejaVu Sans', 'Noto Sans', sans-serif",
};

const PdfSvgSheet: React.FC<{
  page: PdfBuiltPage;
  redSheetOverlay: boolean;
}> = React.memo(({ page, redSheetOverlay }) => {
  return (
    <div className="relative bg-white shadow-lg border border-slate-300 dark:border-slate-700 overflow-hidden select-text">
      <svg
        viewBox="0 0 210 297"
        className="w-full h-auto block bg-white"
        aria-label={`Page ${page.pageIndex + 1}`}
      >
        <rect x={0} y={0} width={210} height={297} fill="#ffffff" />
        {page.ops.map((op, idx) => {
          if (op.kind === 'rect') {
            return (
              <rect
                key={idx}
                x={op.x}
                y={op.y}
                width={op.w}
                height={op.h}
                rx={op.r}
                ry={op.r}
                fill={op.fill || 'none'}
                stroke={op.stroke || 'none'}
                strokeWidth={op.stroke ? op.lineWidth : 0}
              />
            );
          }
          if (op.kind === 'line') {
            return (
              <line
                key={idx}
                x1={op.x1}
                y1={op.y1}
                x2={op.x2}
                y2={op.y2}
                stroke={op.stroke}
                strokeWidth={op.lineWidth}
              />
            );
          }
          return (
            <text
              key={idx}
              x={op.x}
              y={op.baselineY}
              fontSize={op.fontSizePt * PDF_MM_PER_PT}
              fontWeight={op.bold ? 700 : 400}
              fontStyle={op.italic ? 'italic' : 'normal'}
              fontFamily={SVG_FONT_FAMILY[op.fontRole]}
              fill={op.color}
              style={{ whiteSpace: 'pre' }}
            >
              {op.text}
            </text>
          );
        })}
      </svg>

      {redSheetOverlay && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundColor: 'rgba(232, 34, 74, 0.94)',
            mixBlendMode: 'multiply',
          }}
        />
      )}
    </div>
  );
});

PdfSvgSheet.displayName = 'PdfSvgSheet';

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  isOpen,
  onClose,
  mode,
  title,
  pages,
  isBuilding,
  isExporting,
  exportProgress,
  itemSummaryLabel,
  answerStartPageIndex,
  density,
  onChangeDensity,
  wordbookLayout,
  onChangeWordbookLayout,
  wordbookRedSheetMode,
  onChangeWordbookRedSheetMode,
  grammarRedSheetMode,
  onChangeGrammarRedSheetMode,
  quizIncludeAnswerPage,
  onToggleQuizIncludeAnswerPage,
  quizAnswerRedSheet,
  onToggleQuizAnswerRedSheet,
  onReshuffleQuiz,
  onDownloadPdf,
}) => {
  const [viewMode, setViewMode] = useState<PreviewViewMode>('single');
  const [currentPageIdx, setCurrentPageIdx] = useState<number>(0);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [redSheetOverlay, setRedSheetOverlay] = useState<boolean>(false);
  const [gridChunk, setGridChunk] = useState<number>(0);

  // Keep page index in bounds whenever real-time options change total pages
  useEffect(() => {
    if (pages.length === 0) {
      setCurrentPageIdx(0);
      setGridChunk(0);
    } else if (currentPageIdx >= pages.length) {
      setCurrentPageIdx(pages.length - 1);
    }
  }, [pages.length, currentPageIdx]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight') {
        setCurrentPageIdx(p =>
          Math.min(Math.max(0, pages.length - 1), p + (viewMode === 'spread' ? 2 : 1))
        );
      } else if (e.key === 'ArrowLeft') {
        setCurrentPageIdx(p => Math.max(0, p - (viewMode === 'spread' ? 2 : 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, pages.length, viewMode]);

  const GRID_PAGE_SIZE = 24;
  const totalGridChunks = Math.max(1, Math.ceil(pages.length / GRID_PAGE_SIZE));
  const safeGridChunk = Math.min(gridChunk, totalGridChunks - 1);

  const visiblePages = useMemo(() => {
    if (pages.length === 0) return [];
    if (viewMode === 'single') {
      const idx = Math.min(currentPageIdx, pages.length - 1);
      return [pages[idx]];
    }
    if (viewMode === 'spread') {
      const start = Math.floor(Math.min(currentPageIdx, pages.length - 1) / 2) * 2;
      return pages.slice(start, start + 2);
    }
    const start = safeGridChunk * GRID_PAGE_SIZE;
    return pages.slice(start, start + GRID_PAGE_SIZE);
  }, [pages, viewMode, currentPageIdx, safeGridChunk]);

  if (!isOpen || typeof document === 'undefined') return null;

  const canGoPrev =
    viewMode === 'grid' ? safeGridChunk > 0 : currentPageIdx > 0;
  const canGoNext =
    viewMode === 'grid'
      ? safeGridChunk < totalGridChunks - 1
      : viewMode === 'spread'
      ? Math.floor(currentPageIdx / 2) * 2 + 2 < pages.length
      : currentPageIdx < pages.length - 1;

  const handlePrev = () => {
    if (viewMode === 'grid') {
      setGridChunk(c => Math.max(0, c - 1));
    } else if (viewMode === 'spread') {
      setCurrentPageIdx(p => Math.max(0, Math.floor(p / 2) * 2 - 2));
    } else {
      setCurrentPageIdx(p => Math.max(0, p - 1));
    }
  };

  const handleNext = () => {
    if (viewMode === 'grid') {
      setGridChunk(c => Math.min(totalGridChunks - 1, c + 1));
    } else if (viewMode === 'spread') {
      setCurrentPageIdx(p => Math.min(pages.length - 1, Math.floor(p / 2) * 2 + 2));
    } else {
      setCurrentPageIdx(p => Math.min(pages.length - 1, p + 1));
    }
  };

  const singleSheetMaxWidthPx = Math.round(620 * (zoomPercent / 100));
  const spreadContainerMaxWidthPx = Math.round(1140 * (zoomPercent / 100));

  return createPortal(
    <div
      className="fixed inset-0 z-[85] flex flex-col bg-slate-200 dark:bg-[#0E0B1C] text-[#1E1638] dark:text-white animate-backdrop-fade"
      onClick={e => e.stopPropagation()}
    >
      {/* Top Bar */}
      <header className="shrink-0 bg-white dark:bg-[#16122B] border-b border-purple-200/60 dark:border-purple-400/16 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold flex items-center gap-1.5 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>設定に戻る</span>
          </button>

          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold truncate">
              リアルタイムプレビュー · {title}
            </h3>
            <div className="text-[11px] font-mono text-[#594E78] dark:text-purple-300/80 tabular-nums truncate">
              {itemSummaryLabel} / 全 {pages.length} ページ
              {answerStartPageIndex !== null && (
                <span>
                  {' '}
                  (問題 P.1〜{answerStartPageIndex} · 解答 P.{answerStartPageIndex + 1}〜{pages.length})
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            disabled={isBuilding || isExporting || pages.length === 0}
            onClick={onDownloadPdf}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer transition whitespace-nowrap shrink-0"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {exportProgress
                    ? `出力中 (${exportProgress.current}/${exportProgress.total})`
                    : '出力中...'}
                </span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>この内容でPDFをダウンロード</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer shrink-0"
            aria-label="プレビューを閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Secondary Real-Time Layout Controls Bar */}
      <div className="shrink-0 bg-[#F4F2FA] dark:bg-[#130E20] border-b border-purple-200/55 dark:border-purple-400/15 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Left: Real-Time Layout & Density Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Density segmented */}
          <div className="flex items-center p-0.5 rounded-lg bg-purple-100/80 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18">
            {(
              [
                { id: 'compact', label: 'コンパクト', Icon: Minimize2 },
                { id: 'standard', label: '標準', Icon: FileText },
                { id: 'relaxed', label: 'ゆったり', Icon: Maximize2 },
              ] as const
            ).map(d => (
              <button
                key={d.id}
                type="button"
                onClick={() => onChangeDensity(d.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0 ${
                  density === d.id
                    ? 'bg-purple-600 text-white'
                    : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-200/50 dark:hover:bg-purple-900/40'
                }`}
              >
                <d.Icon className="w-3 h-3" />
                <span>{d.label}</span>
              </button>
            ))}
          </div>

          {(mode === 'wordbook' || mode === 'grammar_list') &&
            wordbookLayout &&
            onChangeWordbookLayout && (
              <div className="flex items-center p-0.5 rounded-lg bg-purple-100/80 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18">
                <button
                  type="button"
                  onClick={() => onChangeWordbookLayout('detailed_1col')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    wordbookLayout === 'detailed_1col'
                      ? 'bg-purple-600 text-white'
                      : 'text-[#4B386B] dark:text-purple-200'
                  }`}
                >
                  <FileText className="w-3 h-3" />
                  <span>1列</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeWordbookLayout('compact_2col')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    wordbookLayout === 'compact_2col'
                      ? 'bg-purple-600 text-white'
                      : 'text-[#4B386B] dark:text-purple-200'
                  }`}
                >
                  <Columns2 className="w-3 h-3" />
                  <span>2列</span>
                </button>
              </div>
            )}

          {mode === 'wordbook' && wordbookRedSheetMode && onChangeWordbookRedSheetMode && (
            <div className="flex items-center p-0.5 rounded-lg bg-purple-100/80 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18">
              {(
                [
                  { id: 'bold_markers', label: '太字赤' },
                  { id: 'all_meaning', label: '意味全赤' },
                  { id: 'off', label: '黒文字' },
                ] as const
              ).map(rm => (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => onChangeWordbookRedSheetMode(rm.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                    wordbookRedSheetMode === rm.id
                      ? rm.id === 'off'
                        ? 'bg-purple-600 text-white'
                        : 'bg-rose-600 text-white'
                      : 'text-[#4B386B] dark:text-purple-200'
                  }`}
                >
                  {rm.label}
                </button>
              ))}
            </div>
          )}

          {mode === 'grammar_list' && grammarRedSheetMode && onChangeGrammarRedSheetMode && (
            <div className="flex items-center p-0.5 rounded-lg bg-purple-100/80 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18">
              {(
                [
                  { id: 'bold_markers', label: '太字赤' },
                  { id: 'all_meaning', label: '和訳赤' },
                  { id: 'all_english', label: '英文赤' },
                  { id: 'off', label: '黒文字' },
                ] as const
              ).map(rm => (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => onChangeGrammarRedSheetMode(rm.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                    grammarRedSheetMode === rm.id
                      ? rm.id === 'off'
                        ? 'bg-purple-600 text-white'
                        : 'bg-rose-600 text-white'
                      : 'text-[#4B386B] dark:text-purple-200'
                  }`}
                >
                  {rm.label}
                </button>
              ))}
            </div>
          )}

          {(mode === 'quiz' || mode === 'grammar_quiz') && onToggleQuizIncludeAnswerPage && (
            <button
              type="button"
              onClick={onToggleQuizIncludeAnswerPage}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                quizIncludeAnswerPage
                  ? 'bg-purple-600 border-purple-600 text-white'
                  : 'bg-white dark:bg-[#1E1633] border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200'
              }`}
            >
              解答用紙 {quizIncludeAnswerPage ? 'あり' : 'なし'}
            </button>
          )}

          {(mode === 'quiz' || mode === 'grammar_quiz') &&
            quizIncludeAnswerPage &&
            onToggleQuizAnswerRedSheet && (
              <button
                type="button"
                onClick={onToggleQuizAnswerRedSheet}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  quizAnswerRedSheet
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'bg-white dark:bg-[#1E1633] border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200'
                }`}
              >
                解答赤シート {quizAnswerRedSheet ? 'ON' : 'OFF'}
              </button>
            )}

          {(mode === 'quiz' || mode === 'grammar_quiz') && onReshuffleQuiz && (
            <button
              type="button"
              onClick={onReshuffleQuiz}
              className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#1E1633] text-[11px] font-bold flex items-center gap-1 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3 h-3" />
              <span>問題順を再抽選</span>
            </button>
          )}

          {/* Physical Red-Sheet Simulator Toggle */}
          <button
            type="button"
            onClick={() => setRedSheetOverlay(v => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0 ${
              redSheetOverlay
                ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                : 'bg-white dark:bg-[#1E1633] border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200 hover:border-rose-400'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>赤シート確認 {redSheetOverlay ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {/* Right: View Mode & Zoom */}
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <div className="flex items-center p-0.5 rounded-lg bg-purple-100/80 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18">
            <button
              type="button"
              onClick={() => setViewMode('single')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'single'
                  ? 'bg-purple-600 text-white'
                  : 'text-[#4B386B] dark:text-purple-200'
              }`}
            >
              1ページ
            </button>
            <button
              type="button"
              onClick={() => setViewMode('spread')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 hidden md:block ${
                viewMode === 'spread'
                  ? 'bg-purple-600 text-white'
                  : 'text-[#4B386B] dark:text-purple-200'
              }`}
            >
              2ページ見開き
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'grid'
                  ? 'bg-purple-600 text-white'
                  : 'text-[#4B386B] dark:text-purple-200'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>全体一覧</span>
            </button>
          </div>

          {viewMode !== 'grid' && (
            <div className="flex items-center gap-1 bg-white dark:bg-[#1E1633] border border-purple-200 dark:border-purple-800 rounded-lg px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => setZoomPercent(z => Math.max(60, z - 15))}
                className="p-1 rounded hover:bg-purple-100 dark:hover:bg-purple-900/50 cursor-pointer"
                aria-label="縮小"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] font-bold w-10 text-center tabular-nums">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => setZoomPercent(z => Math.min(160, z + 15))}
                className="p-1 rounded hover:bg-purple-100 dark:hover:bg-purple-900/50 cursor-pointer"
                aria-label="拡大"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Scrollable Paper Stage */}
      <div className="flex-1 overflow-auto overscroll-contain p-4 sm:p-6 md:p-8 flex flex-col items-center">
        {isBuilding ? (
          <div className="my-auto flex flex-col items-center gap-3 text-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-purple-600 dark:text-purple-400" />
            <div className="text-sm font-bold">ページ割りとレイアウトを計算中...</div>
          </div>
        ) : pages.length === 0 ? (
          <div className="my-auto text-sm font-bold text-[#594E78] dark:text-purple-300">
            プレビューできるページがありません。
          </div>
        ) : viewMode === 'grid' ? (
          <div className="w-full max-w-6xl space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {visiblePages.map(page => (
                <button
                  key={page.pageIndex}
                  type="button"
                  onClick={() => {
                    setCurrentPageIdx(page.pageIndex);
                    setViewMode('single');
                  }}
                  className={`group text-left rounded-xl p-1.5 border transition cursor-pointer bg-white/80 dark:bg-[#19122A] ${
                    page.pageIndex === currentPageIdx
                      ? 'border-purple-600 ring-2 ring-purple-500/30'
                      : 'border-slate-300 dark:border-purple-400/18 hover:border-purple-500'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono font-bold px-1 pb-1 text-[#4B386B] dark:text-purple-200 tabular-nums">
                    <span>Page {page.pageIndex + 1}</span>
                    {page.sectionKind === 'quiz_answers' && (
                      <span className="text-rose-600 dark:text-rose-400">解答</span>
                    )}
                    {page.sectionKind === 'quiz_questions' && (
                      <span className="text-purple-600 dark:text-purple-300">問題</span>
                    )}
                  </div>
                  <div className="pointer-events-none">
                    <PdfSvgSheet page={page} redSheetOverlay={redSheetOverlay} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : viewMode === 'spread' ? (
          <div
            className="w-full grid grid-cols-1 md:grid-cols-2 gap-5 items-start mx-auto"
            style={{ maxWidth: `${spreadContainerMaxWidthPx}px` }}
          >
            {visiblePages.map(page => (
              <div key={page.pageIndex} className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono font-bold text-[#4B386B] dark:text-purple-200 tabular-nums px-1">
                  <span>
                    Page {page.pageIndex + 1} / {pages.length}
                  </span>
                  {page.sectionKind === 'quiz_answers' && (
                    <span className="text-rose-600 dark:text-rose-400">解答用紙</span>
                  )}
                </div>
                <PdfSvgSheet page={page} redSheetOverlay={redSheetOverlay} />
              </div>
            ))}
          </div>
        ) : (
          <div
            className="w-full space-y-2 mx-auto"
            style={{ maxWidth: `${singleSheetMaxWidthPx}px` }}
          >
            {visiblePages[0] && (
              <>
                <div className="flex items-center justify-between text-xs font-mono font-bold text-[#4B386B] dark:text-purple-200 tabular-nums px-1">
                  <span>
                    Page {visiblePages[0].pageIndex + 1} / {pages.length}
                  </span>
                  {visiblePages[0].sectionKind === 'quiz_answers' && (
                    <span className="text-rose-600 dark:text-rose-400">解答用紙</span>
                  )}
                </div>
                <PdfSvgSheet page={visiblePages[0]} redSheetOverlay={redSheetOverlay} />
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Page Navigator Footer */}
      {pages.length > 0 && (
        <footer className="shrink-0 bg-white dark:bg-[#16122B] border-t border-purple-200/60 dark:border-purple-400/16 px-3 sm:px-5 py-2 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={!canGoPrev}
            onClick={handlePrev}
            className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold flex items-center gap-1 disabled:opacity-35 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>前へ</span>
          </button>

          {/* Clickable Page Jump Strip */}
          <div className="flex-1 overflow-x-auto flex items-center justify-start sm:justify-center gap-1 py-0.5">
            {viewMode === 'grid' ? (
              Array.from({ length: totalGridChunks }, (_, ci) => {
                const startP = ci * GRID_PAGE_SIZE + 1;
                const endP = Math.min(pages.length, (ci + 1) * GRID_PAGE_SIZE);
                return (
                  <button
                    key={ci}
                    type="button"
                    onClick={() => setGridChunk(ci)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      safeGridChunk === ci
                        ? 'bg-purple-600 text-white'
                        : 'bg-purple-50 dark:bg-[#261F47] text-[#4B386B] dark:text-purple-200'
                    }`}
                  >
                    P.{startP}〜{endP}
                  </button>
                );
              })
            ) : (
              pages.slice(0, 60).map(p => {
                const isActive =
                  viewMode === 'spread'
                    ? Math.floor(currentPageIdx / 2) === Math.floor(p.pageIndex / 2)
                    : currentPageIdx === p.pageIndex;
                return (
                  <button
                    key={p.pageIndex}
                    type="button"
                    onClick={() => setCurrentPageIdx(p.pageIndex)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      isActive
                        ? p.sectionKind === 'quiz_answers'
                          ? 'bg-rose-600 text-white'
                          : 'bg-purple-600 text-white'
                        : p.sectionKind === 'quiz_answers'
                        ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50'
                        : 'bg-purple-50 dark:bg-[#261F47] text-[#4B386B] dark:text-purple-200'
                    }`}
                    title={
                      p.sectionKind === 'quiz_answers'
                        ? `P.${p.pageIndex + 1} (解答)`
                        : `P.${p.pageIndex + 1}`
                    }
                  >
                    {p.pageIndex + 1}
                    {p.sectionKind === 'quiz_answers' ? '解' : ''}
                  </button>
                );
              })
            )}
            {viewMode !== 'grid' && pages.length > 60 && (
              <span className="text-[11px] font-mono text-[#594E78] dark:text-purple-300 px-2 shrink-0">
                ... 計 {pages.length}P
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!canGoNext}
            onClick={handleNext}
            className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold flex items-center gap-1 disabled:opacity-35 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer shrink-0"
          >
            <span>次へ</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </footer>
      )}
    </div>,
    document.body
  );
};
