import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ArrowLeft,
  ArrowRight,
  Volume2,
  Star,
  Lightbulb,
  Tag,
  FileText,
  BookOpen,
  PenLine,
  Save,
  Sparkles,
  AlertTriangle,
  Circle,
  CheckCircle2,
  ArrowLeftRight,
  Layers,
  ChevronRight,
  Target,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import { GrammarSentenceItem, GrammarStatus, WordItem } from '../types';
import { RichBoldText, stripWordMarkup } from '../utils/wordFormat';
import {
  GRAMMAR_PATTERNS,
  classifyGrammarTopic,
  getGrammarInsights,
} from '../utils/grammarInsights';
import { extractWordsFromSentence, getWordInsights } from '../utils/wordInsights';
import { getWordPhonetic } from '../utils/phonetics';
import { speakWord } from '../utils/audio';
import { SpeechRateControl } from './SpeechRateControl';
import { RpgArcaneRing, RpgSigilDivider } from './RpgDecorations';

interface GrammarDetailFullscreenModalProps {
  item: GrammarSentenceItem | null;
  itemsList: GrammarSentenceItem[];
  allWords?: WordItem[];
  status: GrammarStatus;
  missCount: number;
  correctCount?: number;
  isBookmarked: boolean;
  customNote?: string;
  onClose: () => void;
  onSelectItemId: (id: number) => void;
  onSelectStatus: (id: number, status: GrammarStatus) => void;
  onResetUnmemorized?: (id: number) => void;
  onToggleBookmark: (id: number) => void;
  onSaveNote: (id: number, note: string) => void;
}

const PATTERN_LABEL_MAP = new Map(GRAMMAR_PATTERNS.map(p => [p.id, p.label]));

export const GrammarDetailFullscreenModal: React.FC<GrammarDetailFullscreenModalProps> = ({
  item,
  itemsList,
  allWords = [],
  status,
  missCount,
  correctCount = 0,
  isBookmarked,
  customNote,
  onClose,
  onSelectItemId,
  onSelectStatus,
  onResetUnmemorized,
  onToggleBookmark,
  onSaveNote,
}) => {
  const [noteInput, setNoteInput] = useState(customNote || '');
  const [noteSavedFlash, setNoteSavedFlash] = useState(false);
  const [expandedWordId, setExpandedWordId] = useState<number | null>(null);
  const mainScrollRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setNoteInput(customNote || '');
    setNoteSavedFlash(false);
    setExpandedWordId(null);
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [item?.id, customNote]);

  useEffect(() => {
    if (!item || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [item !== null]);

  const currentIdx = item ? itemsList.findIndex(it => it.id === item.id) : -1;
  const prevItem = currentIdx > 0 ? itemsList[currentIdx - 1] : null;
  const nextItem =
    currentIdx >= 0 && currentIdx < itemsList.length - 1 ? itemsList[currentIdx + 1] : null;

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        if (e.key === 'Escape') {
          target.blur();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && prevItem) {
        e.preventDefault();
        onSelectItemId(prevItem.id);
      } else if (e.key === 'ArrowRight' && nextItem) {
        e.preventDefault();
        onSelectItemId(nextItem.id);
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        speakWord(stripWordMarkup(item.exampleEn.replace(/\\/g, ' ')));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, prevItem, nextItem, onClose, onSelectItemId]);

  const insights = useMemo(() => (item ? getGrammarInsights(item) : null), [item]);

  const relatedItems = useMemo(() => {
    if (!item || !insights) return [];
    const sameTopic = itemsList.filter(
      it => it.id !== item.id && classifyGrammarTopic(it).id === insights.topic.id
    );
    const nearby = sameTopic.sort(
      (a, b) => Math.abs(a.id - item.id) - Math.abs(b.id - item.id)
    );
    return nearby.slice(0, 4);
  }, [item, insights, itemsList]);

  const sentenceVocab = useMemo(
    () => (item && allWords.length > 0 ? extractWordsFromSentence(item.exampleEn, allWords, 8) : []),
    [item, allWords]
  );

  const selectedVocabWord = useMemo(
    () => sentenceVocab.find(w => w.id === expandedWordId) || null,
    [sentenceVocab, expandedWordId]
  );

  if (!item || !insights || typeof document === 'undefined') return null;

  const fullSpeechText = insights.variations.map(v => stripWordMarkup(v.en)).join('. ');

  const handleSave = () => {
    onSaveNote(item.id, noteInput);
    setNoteSavedFlash(true);
    setTimeout(() => setNoteSavedFlash(false), 1800);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[85] w-screen h-dvh flex flex-col warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] overflow-hidden animate-modal-enter"
      role="dialog"
      aria-modal="true"
      aria-label={`論表例文 No.${item.id} の詳細・解説`}
    >
      {/* Fullscreen Top Bar */}
      <header className="shrink-0 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span className="hidden sm:inline">例文リストへ戻る</span>
              <span className="sm:hidden">戻る</span>
            </button>

            <div className="hidden md:flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest ロゴ"
                className="w-7 h-7 rounded-full object-cover border border-purple-300/80 dark:border-purple-600/70 shrink-0"
              />
              <span className="font-mono text-xs font-extrabold text-purple-700 dark:text-purple-300 whitespace-nowrap tabular-nums">
                No. {item.id}
              </span>
              <span className="text-purple-300 dark:text-purple-700">·</span>
              <span className="text-xs font-semibold text-[#594E78] dark:text-purple-200/80 truncate">
                {insights.topic.shortLabel}
              </span>
            </div>
          </div>

          {/* Center Prev / Next Navigation */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!prevItem}
              onClick={() => prevItem && onSelectItemId(prevItem.id)}
              className="px-2 sm:px-3 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 disabled:opacity-35 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
              title="前の例文 (左矢印キー)"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">前へ</span>
            </button>
            <span className="px-1 sm:px-2 text-[11px] font-mono font-bold text-[#594E78] dark:text-purple-300/80 tabular-nums whitespace-nowrap">
              {currentIdx >= 0 ? `${currentIdx + 1}/${itemsList.length}` : `No.${item.id}`}
            </span>
            <button
              type="button"
              disabled={!nextItem}
              onClick={() => nextItem && onSelectItemId(nextItem.id)}
              className="px-2 sm:px-3 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 disabled:opacity-35 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
              title="次の例文 (右矢印キー)"
            >
              <span className="hidden sm:inline">次へ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <SpeechRateControl variant="compact" />
            <button
              type="button"
              onClick={() => speakWord(fullSpeechText)}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer"
              title="英文を読み上げ (R)"
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onToggleBookmark(item.id)}
              className={`p-2 rounded-xl border transition cursor-pointer ${
                isBookmarked
                  ? 'bg-amber-100 dark:bg-amber-900/45 border-amber-400 text-amber-600 dark:text-amber-300'
                  : 'border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-400 dark:text-purple-500'
              }`}
              title="ブックマーク"
            >
              <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#594E78] dark:text-purple-300 transition cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Fullscreen Content Area */}
      <main
        ref={mainScrollRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-6 lg:px-8 py-4 sm:py-7"
      >
        <div key={item.id} className="max-w-6xl mx-auto space-y-5 sm:space-y-6 animate-card-enter">
          {/* Hero Grammar Sentence Banner */}
          <section
            className={`relative rounded-3xl border p-5 sm:p-8 shadow-xl overflow-hidden ${
              missCount >= 2
                ? 'border-rose-300 dark:border-rose-700/80 bg-rose-50/45 dark:bg-[#231420]/95'
                : 'border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md'
            }`}
          >
            <div className="pointer-events-none absolute -right-10 -top-10 opacity-30 dark:opacity-25">
              <RpgArcaneRing />
            </div>

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-5">
              <div className="space-y-3 sm:space-y-4 min-w-0 flex-1">
                {/* Unboxed Metadata Line */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-extrabold text-purple-700 dark:text-purple-300 tabular-nums">
                    No. {item.id}
                  </span>
                  <span className="text-purple-300 dark:text-purple-700">·</span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#4B386B] dark:text-purple-200">
                    <Tag className="w-3.5 h-3.5 text-purple-500" />
                    <span>{insights.topic.label}</span>
                  </span>
                  <span className="text-purple-300 dark:text-purple-700">·</span>
                  <span className="inline-flex items-center gap-2 font-mono font-bold tabular-nums">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>正解 {correctCount}</span>
                    </span>
                    <span className="text-purple-300 dark:text-purple-700">/</span>
                    <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                      <X className="w-3.5 h-3.5" />
                      <span>誤答 {missCount}</span>
                    </span>
                  </span>
                  {missCount >= 2 && (
                    <>
                      <span className="text-purple-300 dark:text-purple-700">·</span>
                      <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 font-extrabold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>要注意例文</span>
                      </span>
                    </>
                  )}
                </div>

                {/* Primary English Sentence(s) */}
                <div className="space-y-2.5">
                  {insights.variations.map((v, vIdx) => (
                    <div key={vIdx} className="flex items-start gap-2.5">
                      {insights.variations.length > 1 && (
                        <button
                          type="button"
                          onClick={() => speakWord(stripWordMarkup(v.en))}
                          className="mt-1.5 p-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer shrink-0"
                          title="この文を読み上げ"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      )}
                      <h1 className="text-xl sm:text-3xl lg:text-[34px] font-semibold tracking-tight text-[#1E1033] dark:text-white leading-snug break-words">
                        <RichBoldText
                          text={v.en}
                          boldClassName="font-black text-purple-800 dark:text-purple-200 bg-purple-100 dark:bg-purple-500/30 px-1.5 py-0.5 rounded underline decoration-purple-500 decoration-2 underline-offset-4"
                        />
                      </h1>
                    </div>
                  ))}
                </div>

                {/* Primary Japanese Meaning(s) */}
                <div className="pt-3 border-t border-purple-100 dark:border-purple-400/15 space-y-1.5">
                  {insights.variations.map((v, vIdx) =>
                    v.jp ? (
                      <p
                        key={vIdx}
                        className="text-base sm:text-xl font-bold text-[#4B386B] dark:text-purple-100/95 leading-relaxed"
                      >
                        <RichBoldText
                          text={v.jp}
                          boldClassName="font-black text-purple-800 dark:text-purple-200 bg-purple-100/90 dark:bg-purple-500/25 px-1 rounded"
                        />
                      </p>
                    ) : null
                  )}
                </div>
              </div>

              {/* Action Controls Column */}
              <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => speakWord(fullSpeechText)}
                  className="px-4 py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>英文を読み上げ (R)</span>
                </button>

                <div className="inline-flex rounded-xl border border-purple-200 dark:border-purple-800 overflow-hidden bg-white dark:bg-[#130D21]">
                  <button
                    type="button"
                    onClick={() => onSelectStatus(item.id, 'unmemorized')}
                    className={`px-3 py-2 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      status === 'unmemorized'
                        ? 'bg-rose-600 text-white'
                        : 'text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                    }`}
                  >
                    <Circle className="w-3.5 h-3.5" />
                    <span>未習得</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStatus(item.id, 'vague')}
                    className={`px-3 py-2 text-xs font-bold flex items-center gap-1 border-l border-purple-200 dark:border-purple-800 cursor-pointer whitespace-nowrap ${
                      status === 'vague'
                        ? 'bg-amber-500 text-white'
                        : 'text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>あいまい</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStatus(item.id, 'mastered')}
                    className={`px-3 py-2 text-xs font-bold flex items-center gap-1 border-l border-purple-200 dark:border-purple-800 cursor-pointer whitespace-nowrap ${
                      status === 'mastered'
                        ? 'bg-emerald-600 text-white'
                        : 'text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>習得</span>
                  </button>
                  {onResetUnmemorized && (missCount > 0 || status !== 'unmemorized') && (
                    <button
                      type="button"
                      onClick={() => onResetUnmemorized(item.id)}
                      title="この例文の未暗記回数・状態をリセット"
                      aria-label="未暗記回数・状態をリセット"
                      className="px-2.5 py-2 text-xs font-bold flex items-center gap-1 border-l border-purple-200 dark:border-purple-800 text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/30 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          <RpgSigilDivider label="GRAMMAR BREAKDOWN · CHECKPOINTS · PERSONAL MEMO" />

          {/* Two-Column Fullscreen Detail Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Grammar Breakdown & Variations */}
            <section className="lg:col-span-7 space-y-5">
              {/* Formula & Grammar Guide */}
              <div className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4">
                <div className="flex items-center justify-between border-b border-purple-100 dark:border-purple-400/15 pb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                    <h2 className="text-base sm:text-lg font-extrabold text-[#1E1638] dark:text-white">
                      文法構造・詳細解説
                    </h2>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#645785] dark:text-purple-300/80">
                    {insights.topic.shortLabel}
                  </span>
                </div>

                {/* Pattern Formula */}
                <div className="rounded-2xl bg-purple-50 dark:bg-[#251B3D] border border-purple-200/65 dark:border-purple-400/18 p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <Layers className="w-4 h-4" />
                    <span>構文の型・公式</span>
                  </div>
                  <p className="text-sm sm:text-base font-extrabold text-[#1E1638] dark:text-white leading-relaxed">
                    {insights.patternFormula}
                  </p>
                </div>

                {/* Explanation */}
                <div className="rounded-2xl bg-purple-50/65 dark:bg-[#261F47]/85 border border-purple-200/75 dark:border-purple-400/15 p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-purple-800 dark:text-purple-200">
                    <FileText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span>解説・ニュアンスのポイント</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#362552] dark:text-purple-100/90 leading-relaxed font-medium">
                    {insights.explanation}
                  </p>
                </div>

                {/* Sheet Syntax / Note if both or extra present */}
                {(item.syntax || item.note) && (
                  <div className="rounded-2xl border border-[#C9A45C]/55 bg-amber-50/50 dark:bg-[#241B29] p-4 space-y-1.5 text-xs sm:text-sm">
                    <div className="font-extrabold text-[#7C5D24] dark:text-[#E4C988]">
                      スプレッドシート登録情報
                    </div>
                    {item.syntax && (
                      <div>
                        <span className="font-bold text-[#7C5D24] dark:text-[#E4C988] mr-1.5">
                          構文:
                        </span>
                        <RichBoldText text={item.syntax} />
                      </div>
                    )}
                    {item.note && (
                      <div>
                        <span className="font-bold text-[#594E78] dark:text-purple-300 mr-1.5">
                          備考:
                        </span>
                        <RichBoldText text={item.note} />
                      </div>
                    )}
                  </div>
                )}

                {/* Focus Bold Tokens */}
                {insights.focusTokens.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-bold text-purple-700 dark:text-purple-300">
                      注目表現（**太字**マーカー箇所 · タップで発音）
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {insights.focusTokens.map((tok, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => speakWord(tok)}
                          className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-[#251B3D] hover:bg-purple-100 dark:hover:bg-purple-900/50 text-xs sm:text-sm font-extrabold text-purple-900 dark:text-purple-100 inline-flex items-center gap-1.5 cursor-pointer transition"
                          title={`「${tok}」を発音`}
                        >
                          <Volume2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                          <span>{tok}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Key Checkpoints */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <Lightbulb className="w-4 h-4" />
                    <span>テストで問われるチェックポイント</span>
                  </div>
                  <ul className="space-y-1.5">
                    {insights.keyPoints.map((pt, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs sm:text-sm text-[#3D2B5A] dark:text-purple-100/90 leading-relaxed"
                      >
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-purple-600 dark:bg-purple-400 shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Memory Anchor & Exam Trap */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-2xl bg-purple-50/75 dark:bg-[#251B3D] border border-purple-200/60 dark:border-purple-400/16 p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-violet-700 dark:text-purple-300">
                      <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                      <span>覚え方・イメージ</span>
                    </div>
                    <p className="text-xs text-[#362552] dark:text-purple-100/90 leading-relaxed">
                      {insights.memoryAnchor}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-amber-50/70 dark:bg-[#281F26] border border-amber-200/80 dark:border-amber-800/60 p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                      <Target className="w-3.5 h-3.5 shrink-0" />
                      <span>よくあるミス・注意</span>
                    </div>
                    <p className="text-xs text-[#4B386B] dark:text-purple-100/85 leading-relaxed">
                      {insights.examTrap}
                    </p>
                  </div>
                </div>

                {/* Pattern Tags line */}
                {insights.patterns.length > 0 && (
                  <div className="pt-2 border-t border-purple-100 dark:border-purple-400/15 text-xs text-[#645785] dark:text-purple-300/80">
                    <span className="font-bold mr-1.5">含まれる文法パターン:</span>
                    <span>
                      {insights.patterns
                        .map(pid => PATTERN_LABEL_MAP.get(pid) || pid)
                        .join(' · ')}
                    </span>
                  </div>
                )}
              </div>

              {/* Variations / Comparisons */}
              {insights.variations.length > 1 && (
                <div className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-3.5">
                  <div className="flex items-center gap-2 border-b border-purple-100 dark:border-purple-400/15 pb-3">
                    <ArrowLeftRight className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                    <h2 className="text-base sm:text-lg font-extrabold text-[#1E1638] dark:text-white">
                      対比・書き換え・バリエーション比較
                    </h2>
                  </div>

                  <div className="space-y-3">
                    {insights.variations.map((v, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl border border-purple-200/55 dark:border-purple-400/15 bg-purple-50/60 dark:bg-[#261F47]/85 p-4 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono font-extrabold text-purple-700 dark:text-purple-300">
                            {v.tag}
                          </span>
                          <button
                            type="button"
                            onClick={() => speakWord(stripWordMarkup(v.en))}
                            className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#1F183B] text-purple-700 dark:text-purple-300 hover:bg-purple-100 transition cursor-pointer"
                            title="読み上げ"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="text-sm sm:text-base font-medium text-[#1E1638] dark:text-white leading-relaxed">
                          <RichBoldText
                            text={v.en}
                            boldClassName="font-extrabold text-purple-800 dark:text-purple-200 bg-purple-100 dark:bg-purple-500/25 px-1 rounded"
                          />
                        </div>
                        {v.jp && (
                          <div className="text-xs sm:text-sm text-[#594E78] dark:text-purple-200/85 leading-relaxed">
                            <RichBoldText text={v.jp} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Right Column: Personal Note & Same-Topic Related Examples */}
            <aside className="lg:col-span-5 space-y-5">
              {/* Editable Personal Study Memo */}
              <div className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PenLine className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <h3 className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                      自分用マイメモ（授業ノート・注意点）
                    </h3>
                  </div>
                  {noteSavedFlash && (
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      保存しました
                    </span>
                  )}
                </div>
                <textarea
                  rows={4}
                  value={noteInput}
                  onChange={e => setNoteInput(e.target.value)}
                  placeholder="授業で言われた注意点・並び替えのコツ・似た例文との違いなどを記録..."
                  className="w-full rounded-2xl bg-purple-50/70 dark:bg-[#251B3D] border border-purple-200/65 dark:border-purple-400/18 focus:border-purple-500 p-3 text-xs sm:text-sm text-[#1E1638] dark:text-white placeholder-[#7D6B99] dark:placeholder-purple-200/40 outline-none resize-none"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>マイメモを保存</span>
                  </button>
                </div>
              </div>

              {/* Key LEAP Vocabulary Found in This Sentence */}
              {sentenceVocab.length > 0 && (
                <div className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-3.5">
                  <div className="flex items-center justify-between border-b border-purple-100 dark:border-purple-400/15 pb-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <h3 className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                        例文内の重要単語（タップで意味・覚え方）
                      </h3>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {sentenceVocab.map(w => {
                      const active = selectedVocabWord?.id === w.id;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setExpandedWordId(prev => (prev === w.id ? null : w.id))}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                            active
                              ? 'bg-purple-600 border-purple-500 text-white shadow-sm'
                              : 'bg-purple-50/75 dark:bg-[#261F47] border-purple-200/65 dark:border-purple-400/18 text-[#1E1638] dark:text-white hover:border-purple-400'
                          }`}
                        >
                          <span className="font-mono text-[10px] opacity-75">No.{w.id}</span>
                          <span>{stripWordMarkup(w.word)}</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${active ? 'rotate-180' : ''}`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {selectedVocabWord && (
                    <div className="rounded-2xl border border-purple-300/80 dark:border-purple-700/70 bg-purple-50/80 dark:bg-[#261F47] p-3.5 space-y-2 animate-card-enter">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-base font-extrabold text-[#1E1638] dark:text-white">
                            {stripWordMarkup(selectedVocabWord.word)}
                          </span>
                          <span className="font-ipa text-xs text-purple-700 dark:text-purple-300">
                            {getWordPhonetic(selectedVocabWord)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakWord(selectedVocabWord.word)}
                          className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#1F183B] text-purple-700 dark:text-purple-300 cursor-pointer"
                          title="発音する"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs font-bold text-[#362552] dark:text-purple-100 leading-relaxed">
                        {stripWordMarkup(selectedVocabWord.meaning)}
                      </p>
                      <p className="text-[11px] text-[#594E78] dark:text-purple-200/80 leading-relaxed pt-1 border-t border-purple-200/70 dark:border-purple-400/18">
                        <strong className="text-violet-700 dark:text-purple-300 mr-1">覚え方:</strong>
                        {getWordInsights(selectedVocabWord).memoryTip}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Related Examples from Same Topic */}
              {relatedItems.length > 0 && (
                <div className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-3.5">
                  <div className="flex items-center justify-between border-b border-purple-100 dark:border-purple-400/15 pb-3">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <h3 className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                        同じ単元（{insights.topic.shortLabel}）の関連例文
                      </h3>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {relatedItems.map(rel => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => onSelectItemId(rel.id)}
                        className="w-full text-left rounded-2xl border border-purple-200/60 dark:border-purple-400/16 bg-purple-50/55 dark:bg-[#261F47]/80 hover:border-purple-500 p-3.5 space-y-1 transition cursor-pointer group"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono font-bold text-purple-700 dark:text-purple-300">
                          <span>No.{rel.id}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-purple-400 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white leading-snug">
                          {stripWordMarkup(rel.exampleEn.replace(/\\/g, ' / '))}
                        </div>
                        <div className="text-[11px] text-[#594E78] dark:text-purple-200/80 line-clamp-2">
                          {stripWordMarkup(rel.meaningJp.replace(/\\/g, ' / '))}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </div>
      </main>

      {/* Bottom Sticky Navigation Bar */}
      <footer className="shrink-0 border-t border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl pb-[env(safe-area-inset-bottom,0px)]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-3">
          <div className="hidden md:block text-xs font-mono text-[#645785] dark:text-purple-300/75">
            左右矢印キー: 前後の例文 · R: 読み上げ · Esc: リストに戻る
          </div>
          <div className="flex items-center justify-between md:justify-end gap-2 w-full md:w-auto">
            <button
              type="button"
              disabled={!prevItem}
              onClick={() => prevItem && onSelectItemId(prevItem.id)}
              className="flex-1 md:flex-none min-w-0 px-3 sm:px-4 py-2.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] disabled:opacity-35 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {prevItem ? `前: No.${prevItem.id}` : '先頭です'}
              </span>
            </button>
            <button
              type="button"
              disabled={!nextItem}
              onClick={() => nextItem && onSelectItemId(nextItem.id)}
              className="flex-1 md:flex-none min-w-0 px-3 sm:px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-35 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition"
            >
              <span className="truncate">
                {nextItem ? `次: No.${nextItem.id}` : '最後です'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </footer>
    </div>,
    document.body
  );
};
