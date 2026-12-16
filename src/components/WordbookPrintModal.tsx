import React, { useState, useMemo, useRef } from 'react';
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
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { WordItem, CustomWordList, LEAP_PARTS } from '../types';
import { parseWordEntries, stripWordMarkup } from '../utils/wordFormat';
import { getWordPhonetic } from '../utils/phonetics';
import { getWordInsights } from '../utils/wordInsights';
import { getWeakWords } from '../utils/wordbook';

type PrintScopeMode = 'filtered' | 'range' | 'part' | 'custom_list' | 'weak';
type PrintLayoutMode = 'detailed_1col' | 'compact_2col';

interface WordbookPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  allWords: WordItem[];
  filteredWords: WordItem[];
  customLists: CustomWordList[];
  initialScopeLabel?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const WordbookPrintModal: React.FC<WordbookPrintModalProps> = ({
  isOpen,
  onClose,
  allWords,
  filteredWords,
  customLists,
  initialScopeLabel = '現在の表示範囲',
}) => {
  const [scopeMode, setScopeMode] = useState<PrintScopeMode>('filtered');
  const [selectedPartId, setSelectedPartId] = useState<string>('part1');
  const [selectedListId, setSelectedListId] = useState<string>(customLists[0]?.id || '');
  const [rangeStartInput, setRangeStartInput] = useState<string>('1');
  const [rangeEndInput, setRangeEndInput] = useState<string>('100');

  const [layoutMode, setLayoutMode] = useState<PrintLayoutMode>('detailed_1col');
  const [showCheckboxes, setShowCheckboxes] = useState<boolean>(true);
  const [showPhonetics, setShowPhonetics] = useState<boolean>(true);
  const [redSheetInk, setRedSheetInk] = useState<boolean>(false);

  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [pdfProgress, setPdfProgress] = useState<{ current: number; total: number } | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const cancelRequestedRef = useRef<boolean>(false);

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

  if (!isOpen) return null;

  const estimatedPages =
    layoutMode === 'detailed_1col'
      ? Math.max(1, Math.ceil(targetWords.length / 6))
      : Math.max(1, Math.ceil(targetWords.length / 14));

  const buildWordCardHtml = (w: WordItem, compact: boolean): string => {
    const entries = parseWordEntries(w);
    const phonetic = getWordPhonetic(w);
    const insights = getWordInsights(w);
    const firstEx = entries.find(e => e.exampleEn);
    const meaningHex = redSheetInk ? '#e11d48' : '#111827';
    const jpExHex = redSheetInk ? '#e11d48' : '#4b5563';
    const cardPad = compact ? '10px 12px' : '12px 14px';

    const checkboxesHtml = showCheckboxes
      ? `<div style="display:flex;align-items:center;gap:4px;flex-shrink:0;padding-top:2px;">
          <span style="display:inline-block;width:12px;height:12px;border:1px solid #9ca3af;border-radius:2px;background:#ffffff;"></span>
          <span style="display:inline-block;width:12px;height:12px;border:1px solid #9ca3af;border-radius:2px;background:#ffffff;"></span>
          <span style="display:inline-block;width:12px;height:12px;border:1px solid #9ca3af;border-radius:2px;background:#ffffff;"></span>
        </div>`
      : '';

    const phoneticHtml =
      showPhonetics && phonetic
        ? `<span style="font-size:11px;color:#4b5563;font-family:'Noto Sans','DejaVu Sans',sans-serif;">${escapeHtml(phonetic)}</span>`
        : '';

    const entriesHtml = entries
      .slice(0, compact ? 2 : 4)
      .map(entry => {
        const numHtml = entry.circledNum
          ? `<span style="font-weight:700;flex-shrink:0;margin-right:4px;">${escapeHtml(entry.circledNum)}</span>`
          : '';
        const posHtml = entry.posTag
          ? `<span style="font-family:monospace;font-size:10px;font-weight:700;opacity:0.85;margin-right:4px;">${escapeHtml(entry.posTag)}</span>`
          : '';
        return `<div style="font-size:${compact ? '11px' : '12px'};line-height:1.45;display:flex;align-items:flex-start;color:${meaningHex};margin-top:2px;">
          ${numHtml}
          <span>${posHtml}<span style="font-weight:600;">${escapeHtml(stripWordMarkup(entry.meaningText))}</span></span>
        </div>`;
      })
      .join('');

    const exampleHtml =
      !compact && firstEx?.exampleEn
        ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #e5e7eb;font-size:11px;line-height:1.45;">
            <div style="color:#1f2937;font-weight:500;">${escapeHtml(stripWordMarkup(firstEx.exampleEn))}</div>
            ${
              firstEx.exampleJp
                ? `<div style="color:${jpExHex};margin-top:2px;">${escapeHtml(stripWordMarkup(firstEx.exampleJp))}</div>`
                : ''
            }
          </div>`
        : '';

    const tipHtml =
      !compact && insights.memoryTip
        ? `<div style="font-size:10px;color:#4b5563;margin-top:4px;line-height:1.4;">
            ポイント: <span style="color:${jpExHex};">${escapeHtml(insights.memoryTip)}</span>
          </div>`
        : '';

    return `<div style="border:1px solid #d1d5db;border-radius:10px;background-color:#ffffff;padding:${cardPad};color:#111827;box-sizing:border-box;width:100%;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:4px;">
        <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;min-width:0;flex:1;">
          <span style="font-family:monospace;font-size:11px;font-weight:700;color:#6b7280;">No.${w.id}</span>
          <span style="font-size:${compact ? '15px' : '17px'};font-weight:800;color:#030712;letter-spacing:-0.01em;">${escapeHtml(stripWordMarkup(w.word))}</span>
          ${phoneticHtml}
        </div>
        ${checkboxesHtml}
      </div>
      <div>${entriesHtml}</div>
      ${exampleHtml}
      ${tipHtml}
    </div>`;
  };

  const handleDownloadPdf = async () => {
    if (targetWords.length === 0 || isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    setPdfError(null);
    setPdfProgress(null);
    cancelRequestedRef.current = false;

    const stage = document.createElement('div');
    stage.setAttribute('aria-hidden', 'true');
    stage.style.position = 'fixed';
    stage.style.left = '-12000px';
    stage.style.top = '0';
    stage.style.width = '794px';
    stage.style.backgroundColor = '#ffffff';
    stage.style.color = '#111827';
    stage.style.fontFamily = "'Plus Jakarta Sans', 'Noto Sans JP', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif";
    stage.style.boxSizing = 'border-box';
    stage.style.zIndex = '-1';
    document.body.appendChild(stage);

    try {
      // 1. Build measurement units (1 card per row in 1-col, 2 cards per row in 2-col)
      const units: { html: string }[] = [];
      if (layoutMode === 'detailed_1col') {
        for (const w of targetWords) {
          units.push({ html: buildWordCardHtml(w, false) });
        }
      } else {
        for (let i = 0; i < targetWords.length; i += 2) {
          const left = buildWordCardHtml(targetWords[i], true);
          const right = targetWords[i + 1]
            ? buildWordCardHtml(targetWords[i + 1], true)
            : '<div></div>';
          units.push({
            html: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:stretch;width:100%;">${left}${right}</div>`,
          });
        }
      }

      // 2. Measure every unit at exact printable width (794 - 36*2 = 722px) to paginate cleanly across A4 pages
      const measureBox = document.createElement('div');
      measureBox.style.width = '722px';
      measureBox.style.boxSizing = 'border-box';
      measureBox.style.backgroundColor = '#ffffff';
      stage.appendChild(measureBox);

      const gapPx = layoutMode === 'detailed_1col' ? 10 : 8;
      const firstPageMaxHeight = 935;
      const nextPageMaxHeight = 975;

      const pages: string[][] = [];
      let currentPageUnits: string[] = [];
      let currentHeight = 0;

      for (let i = 0; i < units.length; i++) {
        measureBox.innerHTML = units[i].html;
        const unitHeight = Math.ceil(measureBox.getBoundingClientRect().height || 80);
        const pageLimit = pages.length === 0 ? firstPageMaxHeight : nextPageMaxHeight;
        const addedHeight = currentPageUnits.length === 0 ? unitHeight : unitHeight + gapPx;

        if (currentPageUnits.length > 0 && currentHeight + addedHeight > pageLimit) {
          pages.push(currentPageUnits);
          currentPageUnits = [units[i].html];
          currentHeight = unitHeight;
        } else {
          currentPageUnits.push(units[i].html);
          currentHeight += addedHeight;
        }
      }
      if (currentPageUnits.length > 0) {
        pages.push(currentPageUnits);
      }

      stage.removeChild(measureBox);

      // 3. Render each A4 page (794 x 1123 px) individually and append to jsPDF
      const totalPages = pages.length;
      const dateLabel = new Date().toLocaleDateString('ja-JP');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });
      const renderScale = targetWords.length > 600 ? 1.5 : 2;

      for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
        if (cancelRequestedRef.current) {
          break;
        }
        setPdfProgress({ current: pageIdx + 1, total: totalPages });

        const pageEl = document.createElement('div');
        pageEl.style.width = '794px';
        pageEl.style.height = '1123px';
        pageEl.style.padding = '36px';
        pageEl.style.boxSizing = 'border-box';
        pageEl.style.backgroundColor = '#ffffff';
        pageEl.style.color = '#111827';
        pageEl.style.display = 'flex';
        pageEl.style.flexDirection = 'column';
        pageEl.style.justifyContent = 'space-between';

        const headerHtml =
          pageIdx === 0
            ? `<div style="border-bottom:2px solid #1f2937;padding-bottom:10px;margin-bottom:14px;display:flex;align-items:flex-end;justify-content:space-between;">
                <div>
                  <div style="font-family:monospace;font-size:10px;font-weight:700;letter-spacing:0.14em;color:#6b7280;text-transform:uppercase;">
                    LEAPEST VOCABULARY WORKSHEET
                  </div>
                  <div style="font-size:20px;font-weight:800;color:#030712;margin-top:2px;">${escapeHtml(scopeTitle)}</div>
                </div>
                <div style="text-align:right;font-family:monospace;font-size:11px;color:#4b5563;">
                  全 ${targetWords.length} 語 / ${dateLabel}
                </div>
              </div>`
            : `<div style="border-bottom:1px solid #d1d5db;padding-bottom:6px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#4b5563;">
                <span style="font-weight:700;color:#111827;">LEAPEST · ${escapeHtml(scopeTitle)}</span>
                <span style="font-family:monospace;">${dateLabel}</span>
              </div>`;

        const bodyHtml = `<div style="display:flex;flex-direction:column;gap:${gapPx}px;">${pages[pageIdx].join('')}</div>`;
        const footerHtml = `<div style="border-top:1px solid #e5e7eb;padding-top:8px;margin-top:10px;display:flex;align-items:center;justify-content:space-between;font-family:monospace;font-size:10px;color:#6b7280;">
          <span>Leapest Vocabulary Sheet</span>
          <span>Page ${pageIdx + 1} / ${totalPages}</span>
        </div>`;

        pageEl.innerHTML = `<div>${headerHtml}${bodyHtml}</div>${footerHtml}`;
        stage.innerHTML = '';
        stage.appendChild(pageEl);

        const canvas = await html2canvas(pageEl, {
          scale: renderScale,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
          width: 794,
          height: 1123,
          onclone: clonedDoc => {
            // Prevent Tailwind v4 oklch() tokens from breaking html2canvas CSS parser
            clonedDoc.querySelectorAll('style').forEach(styleEl => {
              const txt = styleEl.textContent || '';
              if (txt.includes('oklch') || txt.includes('--color-purple')) {
                styleEl.remove();
              }
            });
            clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach(linkEl => {
              const href = linkEl.getAttribute('href') || '';
              if (!href.includes('fonts.googleapis.com')) {
                linkEl.remove();
              }
            });
          },
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.92);
        if (pageIdx > 0) {
          pdf.addPage();
        }
        pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

        // Yield to browser so progress UI updates smoothly
        await new Promise(resolve => setTimeout(resolve, 15));
      }

      if (!cancelRequestedRef.current) {
        const stamp = new Date().toISOString().slice(0, 10);
        pdf.save(`leapest_wordbook_${stamp}.pdf`);
      }
    } catch (err) {
      console.error('PDF generation failed:', err);
      setPdfError('PDFの生成中にエラーが発生しました。単語数を絞って再度お試しください。');
    } finally {
      if (stage.parentNode) {
        stage.parentNode.removeChild(stage);
      }
      setIsGeneratingPdf(false);
      setPdfProgress(null);
    }
  };

  const handleClose = () => {
    if (isGeneratingPdf) {
      cancelRequestedRef.current = true;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-backdrop-fade"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-[#241738] dark:text-white animate-modal-enter"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-purple-100 dark:border-purple-900/50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold truncate">
                単語帳 PDFダウンロード
              </h2>
              <p className="text-[11px] text-[#5D4B7A] dark:text-purple-300/75">
                A4複数ページ自動分割 · カード途中で切れないPDFファイルを直接保存
              </p>
            </div>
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {pdfError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{pdfError}</span>
            </div>
          )}

          {/* Scope Selection */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>1. 出力する単語の範囲</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(
                [
                  { id: 'filtered', label: `現在の絞り込み (${filteredWords.length})` },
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
                  className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-40 ${
                    scopeMode === opt.id
                      ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                      : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200'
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
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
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
                  className="w-24 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-700 text-sm font-mono font-bold tabular-nums"
                />
                <span className="text-xs font-bold">〜</span>
                <input
                  type="number"
                  min={1}
                  max={allWords.length}
                  disabled={isGeneratingPdf}
                  value={rangeEndInput}
                  onChange={e => setRangeEndInput(e.target.value)}
                  className="w-24 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-700 text-sm font-mono font-bold tabular-nums"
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
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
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

          {/* Layout & Options */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                2. 紙面レイアウト
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => setLayoutMode('detailed_1col')}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    layoutMode === 'detailed_1col'
                      ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500'
                      : 'border-purple-200 dark:border-purple-800/60'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <FileText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span>1列・詳細版</span>
                  </div>
                  <p className="text-[11px] text-[#5D4B7A] dark:text-purple-300/75 mt-1">
                    例文・覚え方付きでA4複数ページ出力
                  </p>
                </button>
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => setLayoutMode('compact_2col')}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    layoutMode === 'compact_2col'
                      ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500'
                      : 'border-purple-200 dark:border-purple-800/60'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Columns2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span>2列・コンパクト</span>
                  </div>
                  <p className="text-[11px] text-[#5D4B7A] dark:text-purple-300/75 mt-1">
                    単語・発音記号・意味を見やすく配置
                  </p>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                3. オプション
              </div>
              <div className="space-y-1.5">
                {[
                  {
                    checked: showCheckboxes,
                    toggle: () => setShowCheckboxes(v => !v),
                    label: '習得チェック欄を印字',
                    Icon: CheckSquare,
                  },
                  {
                    checked: redSheetInk,
                    toggle: () => setRedSheetInk(v => !v),
                    label: '日本語訳を赤シート対応カラー (朱色) にする',
                    Icon: EyeOff,
                  },
                  {
                    checked: showPhonetics,
                    toggle: () => setShowPhonetics(v => !v),
                    label: '発音記号を印字する',
                    Icon: FileText,
                  },
                ].map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isGeneratingPdf}
                    onClick={opt.toggle}
                    className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#23193A] flex items-center justify-between text-xs font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <opt.Icon className="w-3.5 h-3.5 text-purple-500" />
                      <span>{opt.label}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        opt.checked
                          ? 'bg-purple-600 text-white'
                          : 'bg-purple-200/70 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300'
                      }`}
                    >
                      {opt.checked ? 'ON' : 'OFF'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Paper Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#241738] dark:text-white">
                PDFプレビュー（先頭サンプル）
              </span>
              <span className="font-mono text-[#5D4B7A] dark:text-purple-300 tabular-nums">
                対象 {targetWords.length}語 · A4 約{estimatedPages}ページ
              </span>
            </div>

            <div className="rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-slate-100 dark:bg-[#120D1D] p-3 sm:p-5 max-h-[260px] overflow-y-auto">
              {targetWords.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  選択された範囲に出力できる単語がありません。
                </div>
              ) : (
                <div
                  className={
                    layoutMode === 'detailed_1col'
                      ? 'space-y-2.5 max-w-2xl mx-auto'
                      : 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-3xl mx-auto'
                  }
                >
                  {targetWords.slice(0, layoutMode === 'detailed_1col' ? 4 : 6).map(w => {
                    const entries = parseWordEntries(w);
                    const phonetic = getWordPhonetic(w);
                    const insights = getWordInsights(w);
                    const firstEx = entries.find(e => e.exampleEn);
                    const compact = layoutMode === 'compact_2col';
                    return (
                      <div
                        key={w.id}
                        className="border border-gray-300 rounded-xl bg-white p-3.5 text-gray-900 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 flex items-baseline gap-2 flex-wrap">
                            <span className="font-mono text-[11px] font-bold text-gray-500 tabular-nums">
                              No.{w.id}
                            </span>
                            <span className={`${compact ? 'text-base' : 'text-lg'} font-extrabold text-gray-950`}>
                              {stripWordMarkup(w.word)}
                            </span>
                            {showPhonetics && phonetic && (
                              <span className="font-ipa text-[11px] text-gray-600">{phonetic}</span>
                            )}
                          </div>
                          {showCheckboxes && (
                            <div className="flex items-center gap-1 shrink-0 pt-0.5">
                              <span className="inline-block w-3.5 h-3.5 border border-gray-400 rounded-[2px]" />
                              <span className="inline-block w-3.5 h-3.5 border border-gray-400 rounded-[2px]" />
                              <span className="inline-block w-3.5 h-3.5 border border-gray-400 rounded-[2px]" />
                            </div>
                          )}
                        </div>
                        <div className={`space-y-1 ${redSheetInk ? 'text-[#e11d48]' : 'text-gray-900'}`}>
                          {entries.slice(0, compact ? 2 : 4).map(entry => (
                            <div key={entry.index} className="text-xs leading-relaxed flex items-start gap-1.5">
                              {entry.circledNum && <span className="font-bold shrink-0">{entry.circledNum}</span>}
                              <span>
                                {entry.posTag && (
                                  <span className="font-mono text-[10px] font-bold opacity-80 mr-1">
                                    {entry.posTag}
                                  </span>
                                )}
                                <span className="font-semibold">{stripWordMarkup(entry.meaningText)}</span>
                              </span>
                            </div>
                          ))}
                        </div>
                        {!compact && firstEx?.exampleEn && (
                          <div className="pt-1.5 border-t border-gray-200 space-y-0.5 text-[11px] leading-relaxed">
                            <div className="text-gray-800 font-medium">{stripWordMarkup(firstEx.exampleEn)}</div>
                            {firstEx.exampleJp && (
                              <div className={redSheetInk ? 'text-[#e11d48]' : 'text-gray-600'}>
                                {stripWordMarkup(firstEx.exampleJp)}
                              </div>
                            )}
                          </div>
                        )}
                        {!compact && insights.memoryTip && (
                          <div className="text-[10px] text-gray-600 pt-0.5">
                            ポイント: <span className={redSheetInk ? 'text-[#e11d48]' : ''}>{insights.memoryTip}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {targetWords.length > (layoutMode === 'detailed_1col' ? 4 : 6) && (
                    <div
                      className={`${
                        layoutMode === 'compact_2col' ? 'sm:col-span-2' : ''
                      } text-center text-[11px] font-mono text-slate-500 py-2`}
                    >
                      ...他 {targetWords.length - (layoutMode === 'detailed_1col' ? 4 : 6)} 語（複数ページのA4 PDFにすべて収録されます）
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-purple-100 dark:border-purple-900/50 bg-purple-50/50 dark:bg-[#161024] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-[#5D4B7A] dark:text-purple-300/80">
            {pdfProgress
              ? `PDFを作成中... (${pdfProgress.current} / ${pdfProgress.total} ページ)`
              : 'ボタンを押すと印刷画面を開かずにA4複数ページのPDFを直接ダウンロードします。'}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold cursor-pointer"
            >
              {isGeneratingPdf ? '中止して閉じる' : 'キャンセル'}
            </button>
            <button
              type="button"
              disabled={targetWords.length === 0 || isGeneratingPdf}
              onClick={handleDownloadPdf}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer transition"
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
                  <span>PDFをダウンロード ({targetWords.length}語)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
