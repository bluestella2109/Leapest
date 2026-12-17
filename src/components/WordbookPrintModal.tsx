import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Download,
  FileText,
  Columns2,
  CheckSquare,
  EyeOff,
  SlidersHorizontal,
  Loader2,
  AlertCircle,
  BookOpen,
  ClipboardCheck,
  Sparkles,
  Check,
  Layers,
  Shuffle,
  HelpCircle,
  Maximize2,
  Minimize2,
  Eye,
} from 'lucide-react';
import { WordItem, CustomWordList, LEAP_PARTS } from '../types';
import { parseWordEntries, RichBoldText, stripWordMarkup } from '../utils/wordFormat';
import { getWordPhonetic } from '../utils/phonetics';
import { getWordInsights, getVerbConjugation } from '../utils/wordInsights';
import { getWeakWords } from '../utils/wordbook';
import {
  PdfBuiltPage,
  PdfDensity,
  WordbookRedSheetMode,
  WordbookPdfOptions,
  QuizPdfFormat,
  ComprehensiveSectionType,
  QuizPdfOptions,
  generateWordbookPdf,
  generateQuizPdf,
  buildWordbookPreviewPages,
  buildQuizPreviewPages,
  exportBuiltPagesToPdf,
  ensureBrowserPreviewFonts,
  prefetchPdfFonts,
} from '../utils/pdfExport';
import { PdfPreviewModal } from './PdfPreviewModal';

type ExportMode = 'wordbook' | 'quiz';
type PrintScopeMode = 'filtered' | 'range' | 'part' | 'custom_list' | 'weak';

interface WordbookPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  allWords: WordItem[];
  filteredWords: WordItem[];
  customLists: CustomWordList[];
  initialScopeLabel?: string;
  initialMode?: ExportMode;
}

const QUIZ_FORMAT_CARDS: Array<{
  id: QuizPdfFormat;
  label: string;
  desc: string;
}> = [
  { id: 'mcq_en_to_jp', label: '4択 (英→日)', desc: '英単語から日本語の意味を選ぶ' },
  { id: 'mcq_jp_to_en', label: '4択 (日→英)', desc: '日本語の意味から英単語を選ぶ' },
  { id: 'example_cloze_write', label: '例文穴埋め (記述)', desc: '例文の空欄に英単語を書き込む' },
  { id: 'example_cloze_bank', label: '例文穴埋め (語群)', desc: '語群から選んで空欄を埋める' },
  { id: 'written_en_to_jp', label: '記述 (英→日)', desc: '英単語を見て意味を記述' },
  { id: 'written_jp_to_en', label: '記述 (日→英)', desc: '意味を見て英単語を記述' },
  { id: 'spelling_hint', label: 'スペルテスト', desc: '頭文字＋文字数ヒント付き記述' },
  { id: 'comprehensive', label: '総合小テスト', desc: '複数形式を組み合わせた実力テスト' },
];

const COMPREHENSIVE_OPTIONS: Array<{ id: ComprehensiveSectionType; label: string }> = [
  { id: 'mcq_en_to_jp', label: '4択 (英→日)' },
  { id: 'mcq_jp_to_en', label: '4択 (日→英)' },
  { id: 'example_cloze_bank', label: '例文穴埋め (語群)' },
  { id: 'example_cloze_write', label: '例文穴埋め (記述)' },
  { id: 'written_en_to_jp', label: '意味記述 (英→日)' },
  { id: 'written_jp_to_en', label: '単語記述 (日→英)' },
  { id: 'spelling_hint', label: 'スペルテスト' },
];

export const WordbookPrintModal: React.FC<WordbookPrintModalProps> = ({
  isOpen,
  onClose,
  allWords,
  filteredWords,
  customLists,
  initialScopeLabel = '現在の表示範囲',
  initialMode = 'wordbook',
}) => {
  const [exportMode, setExportMode] = useState<ExportMode>(initialMode);
  const [scopeMode, setScopeMode] = useState<PrintScopeMode>('filtered');
  const [selectedPartId, setSelectedPartId] = useState<string>('part1');
  const [selectedListId, setSelectedListId] = useState<string>(customLists[0]?.id || '');
  const [rangeStartInput, setRangeStartInput] = useState<string>('1');
  const [rangeEndInput, setRangeEndInput] = useState<string>('100');

  // Shared 3-stage layout density
  const [density, setDensity] = useState<PdfDensity>('standard');

  // Wordbook Options
  const [layoutMode, setLayoutMode] = useState<'detailed_1col' | 'compact_2col'>('detailed_1col');
  const [redSheetMode, setRedSheetMode] = useState<WordbookRedSheetMode>('bold_markers');
  const [showWordNumber, setShowWordNumber] = useState<boolean>(true);
  const [showCheckboxes, setShowCheckboxes] = useState<boolean>(true);
  const [showPhonetics, setShowPhonetics] = useState<boolean>(true);
  const [showPosTag, setShowPosTag] = useState<boolean>(true);
  const [showMeanings, setShowMeanings] = useState<boolean>(true);
  const [maxMeanings, setMaxMeanings] = useState<number>(3);
  const [showExampleEn, setShowExampleEn] = useState<boolean>(true);
  const [showExampleJp, setShowExampleJp] = useState<boolean>(true);
  const [showMemoryTip, setShowMemoryTip] = useState<boolean>(true);
  const [showGrammarNote, setShowGrammarNote] = useState<boolean>(false);
  const [showVerbConjugation, setShowVerbConjugation] = useState<boolean>(true);
  const [showDerivatives, setShowDerivatives] = useState<boolean>(false);
  const [showIdioms, setShowIdioms] = useState<boolean>(false);

  // Mini-Quiz Options
  const [quizFormat, setQuizFormat] = useState<QuizPdfFormat>('example_cloze_bank');
  const [quizCountInput, setQuizCountInput] = useState<number>(20);
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(true);
  const [showNameHeader, setShowNameHeader] = useState<boolean>(true);
  const [quizShowWordNumbers, setQuizShowWordNumbers] = useState<boolean>(false);
  const [clozeShowJpHint, setClozeShowJpHint] = useState<boolean>(true);
  const [clozeShowInitialHint, setClozeShowInitialHint] = useState<boolean>(true);
  const [clozeShowWordBank, setClozeShowWordBank] = useState<boolean>(true);
  const [comprehensiveSections, setComprehensiveSections] = useState<ComprehensiveSectionType[]>([
    'mcq_en_to_jp',
    'example_cloze_bank',
    'written_jp_to_en',
    'spelling_hint',
  ]);
  const [includeAnswerPage, setIncludeAnswerPage] = useState<boolean>(true);
  const [answerRedSheet, setAnswerRedSheet] = useState<boolean>(true);
  const [answerIncludeExamples, setAnswerIncludeExamples] = useState<boolean>(true);

  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [pdfProgress, setPdfProgress] = useState<{
    current: number;
    total: number;
    stage?: string;
  } | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const cancelRequestedRef = useRef<boolean>(false);

  // Real-time Preview Modal state
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);
  const [isBuildingPreview, setIsBuildingPreview] = useState<boolean>(false);
  const [previewPages, setPreviewPages] = useState<PdfBuiltPage[]>([]);
  const [previewAnswerStartIdx, setPreviewAnswerStartIdx] = useState<number | null>(null);
  const [quizSeedVersion, setQuizSeedVersion] = useState<number>(0);

  useEffect(() => {
    if (isOpen) {
      setExportMode(initialMode);
      prefetchPdfFonts();
    } else {
      setIsPreviewOpen(false);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Sync word bank toggle when user switches between write vs bank cloze presets
  const handleSelectQuizFormat = (fmt: QuizPdfFormat) => {
    setQuizFormat(fmt);
    if (fmt === 'example_cloze_bank') {
      setClozeShowWordBank(true);
    } else if (fmt === 'example_cloze_write') {
      setClozeShowWordBank(false);
    }
  };

  const parsedRange = useMemo(() => {
    const maxId = Math.max(allWords.length, 1);
    const s = Math.max(1, Math.min(Number(rangeStartInput) || 1, maxId));
    const e = Math.max(s, Math.min(Number(rangeEndInput) || maxId, maxId));
    return { start: s, end: e };
  }, [rangeStartInput, rangeEndInput, allWords.length]);

  const targetWords = useMemo(() => {
    if (scopeMode === 'filtered') return filteredWords;
    if (scopeMode === 'part') {
      if (selectedPartId === 'all') return allWords;
      const p = LEAP_PARTS.find(item => item.id === selectedPartId);
      if (!p) return allWords;
      return allWords.filter(w => w.id >= p.start && w.id <= p.end);
    }
    if (scopeMode === 'range') {
      return allWords.filter(w => w.id >= parsedRange.start && w.id <= parsedRange.end);
    }
    if (scopeMode === 'custom_list') {
      const list = customLists.find(l => l.id === selectedListId);
      if (!list) return [];
      const set = new Set(list.wordIds);
      return allWords.filter(w => set.has(w.id));
    }
    if (scopeMode === 'weak') {
      return getWeakWords(allWords);
    }
    return filteredWords;
  }, [scopeMode, filteredWords, allWords, selectedPartId, parsedRange, customLists, selectedListId]);

  const wordsWithExamplesCount = useMemo(() => {
    return targetWords.filter(w =>
      parseWordEntries(w).some(e => e.exampleEn && e.exampleEn.trim().length > 4)
    ).length;
  }, [targetWords]);

  const scopeTitle = useMemo(() => {
    if (scopeMode === 'filtered') return initialScopeLabel;
    if (scopeMode === 'part') {
      if (selectedPartId === 'all') return '全単語 (1〜2300)';
      return LEAP_PARTS.find(p => p.id === selectedPartId)?.name || 'パート別';
    }
    if (scopeMode === 'range') return `番号指定 No.${parsedRange.start}〜${parsedRange.end}`;
    if (scopeMode === 'custom_list') {
      return customLists.find(l => l.id === selectedListId)?.name || 'マイリスト';
    }
    return '苦手・要注意単語';
  }, [scopeMode, initialScopeLabel, selectedPartId, parsedRange, customLists, selectedListId]);

  const effectiveQuizCount = Math.min(targetWords.length, Math.max(1, quizCountInput));

  // Recompute real-time PDF pages whenever preview is open and any option changes
  useEffect(() => {
    if (!isOpen || !isPreviewOpen || targetWords.length === 0) return;
    let cancelled = false;
    setIsBuildingPreview(true);

    (async () => {
      try {
        await ensureBrowserPreviewFonts();
        if (cancelled) return;

        if (exportMode === 'wordbook') {
          const opts: WordbookPdfOptions = {
            title: scopeTitle,
            layout: layoutMode,
            density,
            redSheetMode,
            showWordNumber,
            showCheckboxes,
            showPhonetics,
            showPosTag,
            showMeanings,
            maxMeanings,
            showExampleEn,
            showExampleJp,
            showMemoryTip,
            showGrammarNote,
            showVerbConjugation,
            showDerivatives,
            showIdioms,
          };
          const res = await buildWordbookPreviewPages(targetWords, opts, {
            isCancelled: () => cancelled,
          });
          if (!cancelled) {
            setPreviewPages(res.pages);
            setPreviewAnswerStartIdx(null);
          }
        } else {
          const opts: QuizPdfOptions = {
            title: `${scopeTitle} 小テスト`,
            format: quizFormat,
            questionCount: effectiveQuizCount,
            shuffleQuestions,
            density,
            showNameHeader,
            showWordNumbers: quizShowWordNumbers,
            clozeShowJpHint,
            clozeShowInitialHint,
            clozeShowWordBank,
            comprehensiveSections,
            includeAnswerPage,
            answerRedSheet,
            answerIncludeExamples,
          };
          const res = await buildQuizPreviewPages(targetWords, allWords, opts, {
            isCancelled: () => cancelled,
          });
          if (!cancelled) {
            setPreviewPages(res.pages);
            setPreviewAnswerStartIdx(res.answerStartPageIndex);
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Preview build failed:', err);
          setPdfError('プレビューの生成中にエラーが発生しました。');
        }
      } finally {
        if (!cancelled) {
          setIsBuildingPreview(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    isPreviewOpen,
    exportMode,
    targetWords,
    allWords,
    scopeTitle,
    layoutMode,
    density,
    redSheetMode,
    showWordNumber,
    showCheckboxes,
    showPhonetics,
    showPosTag,
    showMeanings,
    maxMeanings,
    showExampleEn,
    showExampleJp,
    showMemoryTip,
    showGrammarNote,
    showVerbConjugation,
    showDerivatives,
    showIdioms,
    quizFormat,
    effectiveQuizCount,
    shuffleQuestions,
    showNameHeader,
    quizShowWordNumbers,
    clozeShowJpHint,
    clozeShowInitialHint,
    clozeShowWordBank,
    comprehensiveSections,
    includeAnswerPage,
    answerRedSheet,
    answerIncludeExamples,
    quizSeedVersion,
  ]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isClozeActive =
    quizFormat === 'example_cloze_bank' ||
    quizFormat === 'example_cloze_write' ||
    (quizFormat === 'comprehensive' &&
      (comprehensiveSections.includes('example_cloze_bank') ||
        comprehensiveSections.includes('example_cloze_write')));

  const toggleComprehensiveSection = (sec: ComprehensiveSectionType) => {
    setComprehensiveSections(prev => {
      if (prev.includes(sec)) {
        if (prev.length <= 1) return prev;
        return prev.filter(item => item !== sec);
      }
      return [...prev, sec];
    });
  };

  const handleDownloadPdf = async () => {
    if (targetWords.length === 0 || isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    setPdfError(null);
    setPdfProgress(null);
    cancelRequestedRef.current = false;

    try {
      if (exportMode === 'wordbook') {
        const opts: WordbookPdfOptions = {
          title: scopeTitle,
          layout: layoutMode,
          density,
          redSheetMode,
          showWordNumber,
          showCheckboxes,
          showPhonetics,
          showPosTag,
          showMeanings,
          maxMeanings,
          showExampleEn,
          showExampleJp,
          showMemoryTip,
          showGrammarNote,
          showVerbConjugation,
          showDerivatives,
          showIdioms,
        };
        await generateWordbookPdf(targetWords, opts, {
          onProgress: (current, total, stage) => setPdfProgress({ current, total, stage }),
          isCancelled: () => cancelRequestedRef.current,
        });
      } else {
        const opts: QuizPdfOptions = {
          title: `${scopeTitle} 小テスト`,
          format: quizFormat,
          questionCount: effectiveQuizCount,
          shuffleQuestions,
          density,
          showNameHeader,
          showWordNumbers: quizShowWordNumbers,
          clozeShowJpHint,
          clozeShowInitialHint,
          clozeShowWordBank,
          comprehensiveSections,
          includeAnswerPage,
          answerRedSheet,
          answerIncludeExamples,
        };
        await generateQuizPdf(targetWords, allWords, opts, {
          onProgress: (current, total, stage) => setPdfProgress({ current, total, stage }),
          isCancelled: () => cancelRequestedRef.current,
        });
      }
    } catch (err) {
      console.error('PDF generation failed:', err);
      setPdfError('PDFの作成中にエラーが発生しました。条件を見直して再度お試しください。');
    } finally {
      setIsGeneratingPdf(false);
      setPdfProgress(null);
    }
  };

  const handleDownloadFromPreview = async () => {
    if (previewPages.length === 0 || isGeneratingPdf || isBuildingPreview) return;
    setIsGeneratingPdf(true);
    setPdfError(null);
    setPdfProgress(null);
    cancelRequestedRef.current = false;

    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const filename =
        exportMode === 'wordbook'
          ? `leapest_wordbook_${stamp}.pdf`
          : `leapest_quiz_${stamp}.pdf`;
      await exportBuiltPagesToPdf(previewPages, filename, {
        onProgress: (current, total, stage) => setPdfProgress({ current, total, stage }),
        isCancelled: () => cancelRequestedRef.current,
      });
    } catch (err) {
      console.error('PDF export from preview failed:', err);
      setPdfError('PDFの作成中にエラーが発生しました。');
    } finally {
      setIsGeneratingPdf(false);
      setPdfProgress(null);
    }
  };

  const handleClose = () => {
    if (isGeneratingPdf) {
      cancelRequestedRef.current = true;
    }
    setIsPreviewOpen(false);
    onClose();
  };

  const sampleWord = targetWords[0] || null;

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-2.5 sm:p-4 bg-black/55 backdrop-blur-sm animate-backdrop-fade"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-5xl max-h-[93vh] bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-[#241738] dark:text-white animate-modal-enter"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-purple-100 dark:border-purple-900/50 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-[#FAF7FF]/80 dark:bg-[#150E24]/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-purple-600 text-white shadow-xs shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold truncate">
                高速 PDF作成 · 単語帳 & 小テストジェネレーター
              </h2>
              <p className="text-[11px] text-[#5D4B7A] dark:text-purple-300/75 truncate">
                くっきり高精細テキスト出力 · 太字連動赤シート · 大きめ解答欄の小テスト＆独立解答ページを瞬時に生成
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {/* Mode Tabs */}
            <div className="flex items-center p-1 rounded-xl bg-purple-100/90 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/70">
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => setExportMode('wordbook')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                  exportMode === 'wordbook'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-200/50 dark:hover:bg-purple-900/40'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>単語帳PDF</span>
              </button>
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => setExportMode('quiz')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                  exportMode === 'quiz'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-200/50 dark:hover:bg-purple-900/40'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>小テストPDF</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {pdfError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{pdfError}</span>
            </div>
          )}

          {/* 1. Scope & 3-Stage Layout Density */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Scope Selection */}
            <div className="lg:col-span-8 space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#211838]/60">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>1. 対象の単語範囲</span>
                </label>
                <span className="text-[11px] font-mono font-bold text-[#5D4B7A] dark:text-purple-300 tabular-nums">
                  対象 {targetWords.length}語（例文あり {wordsWithExamplesCount}語）
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { id: 'filtered', label: `表示中 (${filteredWords.length})` },
                    { id: 'part', label: 'パート別' },
                    { id: 'range', label: '番号指定' },
                    { id: 'custom_list', label: 'マイリスト' },
                    { id: 'weak', label: '苦手単語' },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isGeneratingPdf || (opt.id === 'custom_list' && customLists.length === 0)}
                    onClick={() => setScopeMode(opt.id)}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-40 ${
                      scopeMode === opt.id
                        ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                        : 'bg-white dark:bg-[#161024] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {scopeMode === 'part' && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    ...LEAP_PARTS.map(p => ({ id: p.id, label: p.name })),
                    { id: 'all', label: `全単語 (${allWords.length})` },
                  ].map(p => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => setSelectedPartId(p.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        selectedPartId === p.id
                          ? 'bg-[#2D1F4B] dark:bg-purple-400 text-white dark:text-[#170F29] border-transparent'
                          : 'bg-white dark:bg-[#161024] border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              {scopeMode === 'range' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={1}
                    max={allWords.length}
                    disabled={isGeneratingPdf}
                    value={rangeStartInput}
                    onChange={e => setRangeStartInput(e.target.value)}
                    className="w-24 px-3 py-1.5 rounded-xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-700 text-sm font-mono font-bold tabular-nums"
                  />
                  <span className="text-xs font-bold">〜</span>
                  <input
                    type="number"
                    min={1}
                    max={allWords.length}
                    disabled={isGeneratingPdf}
                    value={rangeEndInput}
                    onChange={e => setRangeEndInput(e.target.value)}
                    className="w-24 px-3 py-1.5 rounded-xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-700 text-sm font-mono font-bold tabular-nums"
                  />
                </div>
              )}

              {scopeMode === 'custom_list' && customLists.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {customLists.map(list => (
                    <button
                      key={list.id}
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => setSelectedListId(list.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        selectedListId === list.id
                          ? 'bg-purple-600 text-white border-purple-500'
                          : 'bg-white dark:bg-[#161024] border-purple-200 dark:border-purple-800'
                      }`}
                    >
                      {list.name} ({list.wordIds.length}語)
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3-Stage Layout Density Control */}
            <div className="lg:col-span-4 space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#211838]/60">
              <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>2. 文字サイズ・問題間の余白</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      id: 'compact',
                      label: 'コンパクト',
                      sub: '文字小・密',
                      Icon: Minimize2,
                    },
                    {
                      id: 'standard',
                      label: '標準',
                      sub: 'バランス',
                      Icon: FileText,
                    },
                    {
                      id: 'relaxed',
                      label: 'ゆったり',
                      sub: '文字大・余白広',
                      Icon: Maximize2,
                    },
                  ] as const
                ).map(d => (
                  <button
                    key={d.id}
                    type="button"
                    disabled={isGeneratingPdf}
                    onClick={() => setDensity(d.id)}
                    className={`p-2 rounded-xl border text-center transition cursor-pointer flex flex-col items-center gap-0.5 ${
                      density === d.id
                        ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                        : 'bg-white dark:bg-[#161024] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200'
                    }`}
                  >
                    <d.Icon className="w-3.5 h-3.5 mb-0.5" />
                    <span className="text-[11px] font-extrabold leading-tight">{d.label}</span>
                    <span
                      className={`text-[9px] ${
                        density === d.id ? 'text-purple-100' : 'text-[#6D5B8A] dark:text-purple-300/70'
                      }`}
                    >
                      {d.sub}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* MODE A: WORDBOOK CUSTOMIZATION */}
          {exportMode === 'wordbook' ? (
            <div key="mode-wordbook" className="animate-view-slide-in space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Paper Column Layout + Red-Sheet Mode */}
                <div className="space-y-3 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                  <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                    3. 列レイアウト & 赤シート連動
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => setLayoutMode('detailed_1col')}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        layoutMode === 'detailed_1col'
                          ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500'
                          : 'border-purple-200 dark:border-purple-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <FileText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        <span>1列・詳細版</span>
                      </div>
                      <p className="text-[10px] text-[#5D4B7A] dark:text-purple-300/75 mt-1">
                        例文・熟語・派生語もゆったり収録
                      </p>
                    </button>
                    <button
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => setLayoutMode('compact_2col')}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        layoutMode === 'compact_2col'
                          ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500'
                          : 'border-purple-200 dark:border-purple-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Columns2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        <span>2列・コンパクト</span>
                      </div>
                      <p className="text-[10px] text-[#5D4B7A] dark:text-purple-300/75 mt-1">
                        1ページに多く並べて一覧暗記
                      </p>
                    </button>
                  </div>

                  {/* Red-sheet color correspondence */}
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5">
                      <EyeOff className="w-3.5 h-3.5 text-rose-500" />
                      <span>赤シート対応 (赤字にする範囲)</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          {
                            id: 'bold_markers',
                            label: '太字マーカーのみ',
                            sub: '単語帳の太字と連動',
                          },
                          {
                            id: 'all_meaning',
                            label: '意味・和訳全体',
                            sub: '日本語をすべて赤字',
                          },
                          {
                            id: 'off',
                            label: '赤字なし',
                            sub: '通常の黒文字印刷',
                          },
                        ] as const
                      ).map(rm => (
                        <button
                          key={rm.id}
                          type="button"
                          disabled={isGeneratingPdf}
                          onClick={() => setRedSheetMode(rm.id)}
                          className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                            redSheetMode === rm.id
                              ? rm.id === 'off'
                                ? 'bg-purple-600 border-purple-600 text-white'
                                : 'bg-rose-600 border-rose-600 text-white shadow-xs'
                              : 'bg-purple-50/40 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200'
                          }`}
                        >
                          <div className="text-[11px] font-extrabold leading-tight">{rm.label}</div>
                          <div
                            className={`text-[9px] mt-0.5 ${
                              redSheetMode === rm.id
                                ? 'text-white/85'
                                : 'text-[#6D5B8A] dark:text-purple-300/70'
                            }`}
                          >
                            {rm.sub}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Freely Toggleable Wordbook Content Fields */}
                <div className="space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                      4. 出力する内容・項目を自由に選択
                    </div>
                    {showMeanings && (
                      <div className="flex items-center gap-1 text-[10px]">
                        <span className="font-bold text-[#5D4B7A] dark:text-purple-300">意味数:</span>
                        {[1, 2, 3, 6].map(n => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setMaxMeanings(n)}
                            className={`px-1.5 py-0.5 rounded font-mono font-bold cursor-pointer ${
                              maxMeanings === n
                                ? 'bg-purple-600 text-white'
                                : 'bg-purple-100 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300'
                            }`}
                          >
                            {n === 6 ? '全' : n}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {[
                      { checked: showWordNumber, toggle: () => setShowWordNumber(v => !v), label: '単語番号 (No.)' },
                      { checked: showPhonetics, toggle: () => setShowPhonetics(v => !v), label: '発音記号 (IPA)' },
                      { checked: showCheckboxes, toggle: () => setShowCheckboxes(v => !v), label: '習得チェック欄' },
                      { checked: showPosTag, toggle: () => setShowPosTag(v => !v), label: '品詞タグ' },
                      { checked: showMeanings, toggle: () => setShowMeanings(v => !v), label: '日本語の意味' },
                      { checked: showExampleEn, toggle: () => setShowExampleEn(v => !v), label: '英語の例文' },
                      { checked: showExampleJp, toggle: () => setShowExampleJp(v => !v), label: '例文の和訳' },
                      { checked: showVerbConjugation, toggle: () => setShowVerbConjugation(v => !v), label: '動詞活用メモ' },
                      { checked: showMemoryTip, toggle: () => setShowMemoryTip(v => !v), label: '覚え方・語源' },
                      { checked: showGrammarNote, toggle: () => setShowGrammarNote(v => !v), label: '語法・備考' },
                      { checked: showDerivatives, toggle: () => setShowDerivatives(v => !v), label: '派生語' },
                      { checked: showIdioms, toggle: () => setShowIdioms(v => !v), label: '頻出熟語' },
                    ].map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={isGeneratingPdf}
                        onClick={opt.toggle}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-1 cursor-pointer transition ${
                          opt.checked
                            ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-900 dark:text-purple-100'
                            : 'bg-white dark:bg-[#161024] border-purple-200/80 dark:border-purple-800/60 text-[#6D5B8A] dark:text-purple-300/70'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                            opt.checked
                              ? 'bg-purple-600 text-white'
                              : 'bg-purple-100 dark:bg-purple-900/50 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Wordbook Live Preview Sample */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#241738] dark:text-white">
                    単語帳シート プレビュー（太字マーカーと赤字の連動イメージ）
                  </span>
                  <span className="font-mono text-[11px] text-[#5D4B7A] dark:text-purple-300">
                    {layoutMode === 'detailed_1col' ? '1列・詳細' : '2列・コンパクト'} /{' '}
                    {density === 'compact' ? 'コンパクト' : density === 'relaxed' ? 'ゆったり' : '標準'}
                  </span>
                </div>

                <div className="rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-slate-100 dark:bg-[#120D1D] p-3 sm:p-4 max-h-[220px] overflow-y-auto">
                  {targetWords.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      選択された範囲に単語がありません。
                    </div>
                  ) : (
                    <div
                      className={
                        layoutMode === 'detailed_1col'
                          ? 'space-y-2 max-w-2xl mx-auto'
                          : 'grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-3xl mx-auto'
                      }
                    >
                      {targetWords.slice(0, layoutMode === 'detailed_1col' ? 2 : 4).map(w => {
                        const entries = parseWordEntries(w);
                        const phonetic = showPhonetics ? getWordPhonetic(w) : '';
                        const insights = getWordInsights(w);
                        const conj = showVerbConjugation ? getVerbConjugation(w) : null;
                        const firstEx = entries.find(e => e.exampleEn || e.exampleJp);
                        return (
                          <div
                            key={w.id}
                            className="border border-gray-300 rounded-xl bg-white p-3 text-gray-900 space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-baseline gap-2 flex-wrap">
                                {showWordNumber && (
                                  <span className="font-mono text-[11px] font-bold text-gray-500">
                                    No.{w.id}
                                  </span>
                                )}
                                <span className="text-base font-extrabold text-gray-950">
                                  {stripWordMarkup(w.word)}
                                </span>
                                {phonetic && (
                                  <span className="font-ipa text-[11px] text-gray-600">{phonetic}</span>
                                )}
                              </div>
                              {showCheckboxes && (
                                <div className="flex items-center gap-1 shrink-0 pt-0.5">
                                  <CheckSquare className="w-3.5 h-3.5 text-gray-400" />
                                  <CheckSquare className="w-3.5 h-3.5 text-gray-400" />
                                  <CheckSquare className="w-3.5 h-3.5 text-gray-400" />
                                </div>
                              )}
                            </div>

                            {showMeanings && (
                              <div className="space-y-0.5">
                                {entries.slice(0, maxMeanings).map(entry => (
                                  <div
                                    key={entry.index}
                                    className={`text-xs leading-snug ${
                                      redSheetMode === 'all_meaning' ? 'text-[#e11d48] font-semibold' : 'text-gray-800'
                                    }`}
                                  >
                                    {entry.circledNum && <span className="font-bold mr-1">{entry.circledNum}</span>}
                                    {showPosTag && entry.posTag && (
                                      <span className="font-mono text-[10px] font-bold opacity-80 mr-1">
                                        {entry.posTag}
                                      </span>
                                    )}
                                    <RichBoldText
                                      text={entry.meaningText}
                                      boldClassName={
                                        redSheetMode === 'bold_markers' || redSheetMode === 'all_meaning'
                                          ? 'font-extrabold text-[#e11d48]'
                                          : 'font-extrabold text-gray-950'
                                      }
                                    />
                                  </div>
                                ))}
                              </div>
                            )}

                            {(showExampleEn || showExampleJp) && firstEx && (
                              <div className="pt-1 border-t border-gray-200 text-[11px] space-y-0.5">
                                {showExampleEn && firstEx.exampleEn && (
                                  <div className="text-gray-800">{stripWordMarkup(firstEx.exampleEn)}</div>
                                )}
                                {showExampleJp && firstEx.exampleJp && (
                                  <div className={redSheetMode === 'all_meaning' ? 'text-[#e11d48]' : 'text-gray-600'}>
                                    <RichBoldText
                                      text={firstEx.exampleJp}
                                      boldClassName={
                                        redSheetMode === 'bold_markers' || redSheetMode === 'all_meaning'
                                          ? 'font-bold text-[#e11d48]'
                                          : 'font-bold text-gray-900'
                                      }
                                    />
                                  </div>
                                )}
                              </div>
                            )}

                            {conj && (
                              <div className="text-[10px] font-mono text-gray-600">
                                活用: {conj.base} - {conj.past} - {conj.pp} - {conj.ing}
                              </div>
                            )}
                            {showMemoryTip && insights.memoryTip && (
                              <div className="text-[10px] text-gray-600">
                                覚え方: {insights.memoryTip}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* MODE B: MINI-QUIZ PDF GENERATOR */
            <div key="mode-quiz" className="animate-view-slide-in space-y-5">
              {/* 3. Test Format Selection */}
              <div className="space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>3. 小テストの出題形式を選択</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {QUIZ_FORMAT_CARDS.map(fmt => (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => handleSelectQuizFormat(fmt.id)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        quizFormat === fmt.id
                          ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                          : 'bg-purple-50/40 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 text-[#241738] dark:text-purple-100 hover:border-purple-400'
                      }`}
                    >
                      <div className="text-xs font-extrabold leading-tight">{fmt.label}</div>
                      <div
                        className={`text-[10px] mt-1 leading-snug ${
                          quizFormat === fmt.id
                            ? 'text-purple-100'
                            : 'text-[#5D4B7A] dark:text-purple-300/75'
                        }`}
                      >
                        {fmt.desc}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Comprehensive Test Sub-Format Selector */}
                {quizFormat === 'comprehensive' && (
                  <div className="mt-2 p-3 rounded-xl bg-purple-50/80 dark:bg-[#23193A] border border-purple-200 dark:border-purple-700/70 space-y-2">
                    <div className="text-[11px] font-bold text-purple-800 dark:text-purple-200">
                      総合小テストに組み合わせる形式（複数選択可）:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {COMPREHENSIVE_OPTIONS.map(sec => {
                        const active = comprehensiveSections.includes(sec.id);
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => toggleComprehensiveSection(sec.id)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition ${
                              active
                                ? 'bg-purple-600 border-purple-600 text-white'
                                : 'bg-white dark:bg-[#161024] border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200'
                            }`}
                          >
                            {active && <Check className="w-3 h-3" />}
                            <span>{sec.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 4. Question Count, Order & Cloze Hints */}
                <div className="space-y-3 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                  <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                    4. 問題設定 & 穴埋めヒント設定
                  </div>

                  {/* Count & Shuffle */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">出題数 (最大 {targetWords.length}問)</span>
                      <div className="flex items-center gap-1">
                        {[10, 20, 30, 50].map(cnt => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setQuizCountInput(cnt)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer ${
                              quizCountInput === cnt
                                ? 'bg-purple-600 text-white'
                                : 'bg-purple-100 dark:bg-[#251B3D] text-purple-700 dark:text-purple-200'
                            }`}
                          >
                            {cnt}
                          </button>
                        ))}
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, targetWords.length)}
                          value={quizCountInput}
                          onChange={e => setQuizCountInput(Math.max(1, Number(e.target.value) || 1))}
                          className="w-16 px-2 py-1 rounded-lg border border-purple-200 dark:border-purple-700 bg-purple-50 dark:bg-[#161024] text-xs font-mono font-bold text-center"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShuffleQuestions(v => !v)}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                          shuffleQuestions
                            ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-900 dark:text-purple-100'
                            : 'border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Shuffle className="w-3.5 h-3.5" />
                          <span>ランダム出題</span>
                        </span>
                        <span>{shuffleQuestions ? 'ON' : 'OFF'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowNameHeader(v => !v)}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                          showNameHeader
                            ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-900 dark:text-purple-100'
                            : 'border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300'
                        }`}
                      >
                        <span>クラス・氏名・得点欄</span>
                        <span>{showNameHeader ? 'ON' : 'OFF'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setQuizShowWordNumbers(v => !v)}
                      className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#23193A] flex items-center justify-between text-xs font-semibold cursor-pointer"
                    >
                      <span>問題文に単語帳の番号 (No.) を表示する</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          quizShowWordNumbers
                            ? 'bg-purple-600 text-white'
                            : 'bg-purple-200/70 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300'
                        }`}
                      >
                        {quizShowWordNumbers ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>

                  {/* Cloze Hints (always visible when cloze is active) */}
                  {isClozeActive && (
                    <div className="pt-2 border-t border-purple-100 dark:border-purple-900/50 space-y-1.5">
                      <div className="text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>例文穴埋めテストのヒント設定</span>
                      </div>
                      {[
                        {
                          checked: clozeShowJpHint,
                          toggle: () => setClozeShowJpHint(v => !v),
                          label: '例文の日本語訳ヒントを表示する',
                        },
                        {
                          checked: clozeShowInitialHint,
                          toggle: () => setClozeShowInitialHint(v => !v),
                          label: '空欄に頭文字・文字数ヒントを出す (例: a_____ / 6文字)',
                        },
                        {
                          checked: clozeShowWordBank,
                          toggle: () => setClozeShowWordBank(v => !v),
                          label: '語群 (WORD BANK) ボックスを表示する',
                        },
                      ].map((h, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={h.toggle}
                          className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#23193A] flex items-center justify-between text-xs font-semibold cursor-pointer"
                        >
                          <span className="text-left">{h.label}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              h.checked
                                ? 'bg-purple-600 text-white'
                                : 'bg-purple-200/70 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300'
                            }`}
                          >
                            {h.checked ? 'あり' : 'なし'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 5. Standalone Answer Key Page Options */}
                <div className="space-y-3 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                  <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                    5. 解答用紙ページの出力・工夫
                  </div>

                  <button
                    type="button"
                    onClick={() => setIncludeAnswerPage(v => !v)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs font-bold cursor-pointer transition ${
                      includeAnswerPage
                        ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-900 dark:text-purple-100'
                        : 'border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300'
                    }`}
                  >
                    <span>問題用紙と別の独立した解答用紙ページを出力</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        includeAnswerPage
                          ? 'bg-purple-600 text-white'
                          : 'bg-purple-200/70 dark:bg-purple-900/60'
                      }`}
                    >
                      {includeAnswerPage ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {includeAnswerPage && (
                    <div className="space-y-2 pl-2 border-l-2 border-purple-300 dark:border-purple-700">
                      <button
                        type="button"
                        onClick={() => setAnswerRedSheet(v => !v)}
                        className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#23193A] flex items-center justify-between text-xs font-semibold cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <EyeOff className="w-3.5 h-3.5 text-rose-500" />
                          <span>解答ページを赤シート対応 (朱色) にする</span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            answerRedSheet
                              ? 'bg-rose-600 text-white'
                              : 'bg-purple-200/70 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300'
                          }`}
                        >
                          {answerRedSheet ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAnswerIncludeExamples(v => !v)}
                        className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#23193A] flex items-center justify-between text-xs font-semibold cursor-pointer"
                      >
                        <span>解答ページに例文・和訳・覚え方補足をつける</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            answerIncludeExamples
                              ? 'bg-purple-600 text-white'
                              : 'bg-purple-200/70 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300'
                          }`}
                        >
                          {answerIncludeExamples ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Quick Sample Preview of Selected Quiz Format */}
                  {sampleWord && (
                    <div className="pt-2 border-t border-purple-100 dark:border-purple-900/50 space-y-1.5">
                      <div className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300">
                        出題イメージ（先頭単語サンプル）:
                      </div>
                      <div className="p-3 rounded-xl border border-gray-300 bg-white text-gray-900 text-xs space-y-1">
                        <div className="font-bold text-gray-950">
                          Q1.{' '}
                          {quizFormat === 'mcq_jp_to_en' ||
                          quizFormat === 'written_jp_to_en' ||
                          quizFormat === 'spelling_hint'
                            ? stripWordMarkup(parseWordEntries(sampleWord)[0]?.meaningText || sampleWord.meaning)
                            : quizFormat === 'example_cloze_bank' || quizFormat === 'example_cloze_write'
                            ? (() => {
                                const ex = parseWordEntries(sampleWord).find(e => e.exampleEn);
                                return ex?.exampleEn
                                  ? stripWordMarkup(ex.exampleEn).replace(
                                      new RegExp(stripWordMarkup(sampleWord.word), 'i'),
                                      clozeShowInitialHint
                                        ? `( ${stripWordMarkup(sampleWord.word)[0]}_____ )`
                                        : '(        )'
                                    )
                                  : `空欄補充: ${
                                      clozeShowInitialHint
                                        ? `( ${stripWordMarkup(sampleWord.word)[0]}_____ )`
                                        : '(        )'
                                    }`;
                              })()
                            : stripWordMarkup(sampleWord.word)}
                        </div>
                        {quizFormat === 'spelling_hint' && (
                          <div className="font-mono text-[11px] text-gray-600">
                            ヒント: {stripWordMarkup(sampleWord.word)[0]} _ _ _ _ ({stripWordMarkup(sampleWord.word).length}文字)
                          </div>
                        )}
                        {(quizFormat === 'example_cloze_bank' || quizFormat === 'example_cloze_write') &&
                          clozeShowJpHint && (
                            <div className="text-[11px] text-gray-600">
                              訳: {stripWordMarkup(parseWordEntries(sampleWord)[0]?.exampleJp || sampleWord.meaning)}
                            </div>
                          )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-purple-100 dark:border-purple-900/50 bg-purple-50/50 dark:bg-[#161024] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-[#5D4B7A] dark:text-purple-300/80">
            {pdfProgress
              ? `${pdfProgress.stage || 'PDFを作成中'}... (${pdfProgress.current} / ${pdfProgress.total} ページ)`
              : exportMode === 'wordbook'
              ? `高精細テキストPDFとして ${targetWords.length}語 の単語帳を直接保存します。`
              : `全 ${effectiveQuizCount}問の小テストPDF${includeAnswerPage ? '（大きめ解答欄・別紙解答付き）' : '（大きめ解答欄）'}を直接保存します。`}
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleClose}
              className="px-3.5 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isGeneratingPdf ? '中止して閉じる' : 'キャンセル'}
            </button>
            <button
              type="button"
              disabled={targetWords.length === 0 || isGeneratingPdf}
              onClick={() => setIsPreviewOpen(true)}
              className="px-4 py-2.5 rounded-xl border border-purple-400 dark:border-purple-600 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/60 disabled:opacity-45 text-purple-800 dark:text-purple-100 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              <span>ページ割りプレビュー</span>
            </button>
            <button
              type="button"
              disabled={targetWords.length === 0 || isGeneratingPdf}
              onClick={handleDownloadPdf}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer transition whitespace-nowrap"
            >
              {isGeneratingPdf ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {pdfProgress
                      ? `作成中 (${pdfProgress.current}/${pdfProgress.total})`
                      : '準備中...'}
                  </span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>
                    {exportMode === 'wordbook'
                      ? `単語帳PDFをダウンロード (${targetWords.length}語)`
                      : `小テストPDFをダウンロード (${effectiveQuizCount}問)`}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <PdfPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        mode={exportMode}
        title={exportMode === 'wordbook' ? scopeTitle : `${scopeTitle} 小テスト`}
        pages={previewPages}
        isBuilding={isBuildingPreview}
        isExporting={isGeneratingPdf}
        exportProgress={pdfProgress}
        itemSummaryLabel={
          exportMode === 'wordbook'
            ? `${targetWords.length}語`
            : `${effectiveQuizCount}問`
        }
        answerStartPageIndex={previewAnswerStartIdx}
        density={density}
        onChangeDensity={setDensity}
        wordbookLayout={layoutMode}
        onChangeWordbookLayout={setLayoutMode}
        wordbookRedSheetMode={redSheetMode}
        onChangeWordbookRedSheetMode={setRedSheetMode}
        quizIncludeAnswerPage={includeAnswerPage}
        onToggleQuizIncludeAnswerPage={() => setIncludeAnswerPage(v => !v)}
        quizAnswerRedSheet={answerRedSheet}
        onToggleQuizAnswerRedSheet={() => setAnswerRedSheet(v => !v)}
        onReshuffleQuiz={() => setQuizSeedVersion(v => v + 1)}
        onDownloadPdf={handleDownloadFromPreview}
      />
    </div>,
    document.body
  );
};
