import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, FileText, Columns2, CheckSquare, EyeOff, SlidersHorizontal } from 'lucide-react';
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

  // Pair rows for 2-column print so no pair ever splits awkwardly across page breaks
  const pairedRows = useMemo(() => {
    const pairs: WordItem[][] = [];
    for (let i = 0; i < targetWords.length; i += 2) {
      pairs.push(targetWords.slice(i, i + 2));
    }
    return pairs;
  }, [targetWords]);

  if (!isOpen) return null;

  const estimatedPages =
    layoutMode === 'detailed_1col'
      ? Math.max(1, Math.ceil(targetWords.length / 7))
      : Math.max(1, Math.ceil(targetWords.length / 18));

  const handlePrint = () => {
    if (targetWords.length === 0) return;
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const renderCardContent = (w: WordItem, compact: boolean) => {
    const entries = parseWordEntries(w);
    const phonetic = getWordPhonetic(w);
    const insights = getWordInsights(w);
    const firstEx = entries.find(e => e.exampleEn);
    const meaningColorClass = redSheetInk ? 'text-[#e11d48]' : 'text-gray-900';

    return (
      <div className="border border-gray-300 rounded-xl bg-white p-3.5 text-gray-900 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-mono text-[11px] font-bold text-gray-500 tabular-nums">
                No.{w.id}
              </span>
              <span className={`${compact ? 'text-base' : 'text-lg'} font-extrabold tracking-tight text-gray-950`}>
                {stripWordMarkup(w.word)}
              </span>
              {showPhonetics && phonetic && (
                <span className="font-ipa text-[11px] text-gray-600">{phonetic}</span>
              )}
            </div>
          </div>
          {showCheckboxes && (
            <div className="flex items-center gap-1 shrink-0 text-[10px] font-mono text-gray-400 pt-0.5">
              <span className="inline-block w-3.5 h-3.5 border border-gray-400 rounded-[2px]" />
              <span className="inline-block w-3.5 h-3.5 border border-gray-400 rounded-[2px]" />
              <span className="inline-block w-3.5 h-3.5 border border-gray-400 rounded-[2px]" />
            </div>
          )}
        </div>

        <div className={`space-y-1 ${meaningColorClass}`}>
          {entries.slice(0, compact ? 2 : 4).map(entry => (
            <div key={entry.index} className="text-xs leading-relaxed flex items-start gap-1.5">
              {entry.circledNum && (
                <span className="font-bold shrink-0">{entry.circledNum}</span>
              )}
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
  };

  const printDocument = (
    <div id="leapest-print-root" aria-hidden="true">
      <div className="space-y-4">
        <div className="border-b-2 border-gray-800 pb-2.5 flex items-end justify-between">
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500">
              LEAPEST VOCABULARY WORKSHEET
            </div>
            <h1 className="text-xl font-extrabold text-gray-950">{scopeTitle}</h1>
          </div>
          <div className="text-right text-xs font-mono text-gray-600 tabular-nums">
            全 {targetWords.length} 語 · {new Date().toLocaleDateString('ja-JP')}
          </div>
        </div>

        {layoutMode === 'detailed_1col' ? (
          <div className="space-y-3">
            {targetWords.map(w => (
              <div key={w.id} className="print-word-card">
                {renderCardContent(w, false)}
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            {pairedRows.map((pair, idx) => (
              <div key={idx} className="print-word-card grid grid-cols-2 gap-2.5 items-stretch">
                {pair.map(w => (
                  <div key={w.id}>{renderCardContent(w, true)}</div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {typeof document !== 'undefined' && createPortal(printDocument, document.body)}

      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="relative w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-[#241738] dark:text-white"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-purple-100 dark:border-purple-900/50 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
                <Printer className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold truncate">
                  単語帳 PDF出力・印刷
                </h2>
                <p className="text-[11px] text-[#5D4B7A] dark:text-purple-300/75">
                  A4複数ページ対応 · カード途中で切れないゆったりレイアウト
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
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
                    disabled={opt.id === 'custom_list' && customLists.length === 0}
                    onClick={() => setScopeMode(opt.id)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-40 ${
                      scopeMode === opt.id
                        ? 'bg-gradient-to-r from-purple-500 to-violet-600 border-purple-500 text-white shadow-sm'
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
                    value={rangeStartInput}
                    onChange={e => setRangeStartInput(e.target.value)}
                    className="w-24 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-700 text-sm font-mono font-bold tabular-nums"
                  />
                  <span className="text-xs font-bold">〜</span>
                  <input
                    type="number"
                    min={1}
                    max={allWords.length}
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
                      例文・覚え方付きでゆったり印刷
                    </p>
                  </button>
                  <button
                    type="button"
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
                      単語・発音記号・意味を効率よく配置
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
                  印刷プレビュー（先頭サンプル）
                </span>
                <span className="font-mono text-[#5D4B7A] dark:text-purple-300 tabular-nums">
                  対象 {targetWords.length}語 · A4 約{estimatedPages}ページ
                </span>
              </div>

              <div className="rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-slate-100 dark:bg-[#120D1D] p-3 sm:p-5 max-h-[270px] overflow-y-auto">
                {targetWords.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    選択された範囲に出力できる単語がありません。
                  </div>
                ) : layoutMode === 'detailed_1col' ? (
                  <div className="space-y-2.5 max-w-2xl mx-auto">
                    {targetWords.slice(0, 6).map(w => (
                      <div key={w.id}>{renderCardContent(w, false)}</div>
                    ))}
                    {targetWords.length > 6 && (
                      <div className="text-center text-[11px] font-mono text-slate-500 py-2">
                        ...他 {targetWords.length - 6} 語（PDF出力時にすべて印字されます）
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-3xl mx-auto">
                    {targetWords.slice(0, 8).map(w => (
                      <div key={w.id}>{renderCardContent(w, true)}</div>
                    ))}
                    {targetWords.length > 8 && (
                      <div className="sm:col-span-2 text-center text-[11px] font-mono text-slate-500 py-2">
                        ...他 {targetWords.length - 8} 語（PDF出力時にすべて印字されます）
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
              印刷ダイアログが開いたら「送信先：PDFに保存」を選ぶとPDFファイルとして保存できます。
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="button"
                disabled={targetWords.length === 0}
                onClick={handlePrint}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:opacity-95 disabled:opacity-40 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>PDF出力 / 印刷 ({targetWords.length}語)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
