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
  GitBranch,
  MessageSquareQuote,
  ArrowLeftRight,
  Puzzle,
  AlertTriangle,
  Circle,
  Target,
  Link2,
} from 'lucide-react';
import { WordItem, WordStatus, WordPriority, StudyDataset, getLeapPart, getIdiomPart, getSyntaxPart } from '../types';
import { parseWordEntries, RichBoldText, stripWordMarkup, highlightIdiomInExample, highlightSyntaxInExample } from '../utils/wordFormat';
import { getWordInsights, getVerbConjugation, findRelatedWordsInDeck } from '../utils/wordInsights';
import { getIdiomInsights, findRelatedIdiomsInDeck, findIdiomIdByPhrase } from '../utils/idiomInsights';
import { getSyntaxInsights, findRelatedSyntaxInDeck, findSyntaxIdByPhrase } from '../utils/syntaxInsights';
import { getWordPhonetic } from '../utils/phonetics';
import { speakWord } from '../utils/audio';
import { ListeningSpeedToggle } from './ListeningSpeedToggle';
import { WordStatusButtons } from './WordStatusButtons';
import { WordPriorityControl } from './WordPriorityControl';
import { RpgArcaneRing, RpgSigilDivider } from './RpgDecorations';

interface WordDetailFullscreenModalProps {
  word: WordItem | null;
  wordsList: WordItem[];
  allWords?: WordItem[];
  dataset?: StudyDataset;
  wordStatus: WordStatus;
  priority?: WordPriority;
  missCount: number;
  correctCount?: number;
  isBookmarked: boolean;
  customNote?: string;
  onClose: () => void;
  onSelectWordId: (id: number) => void;
  onSelectStatus: (id: number, status: WordStatus) => void;
  onResetUnmemorized?: (id: number) => void;
  onChangePriority?: (id: number, priority: WordPriority) => void;
  onToggleBookmark: (id: number) => void;
  onSaveNote: (id: number, note: string) => void;
}

export const WordDetailFullscreenModal: React.FC<WordDetailFullscreenModalProps> = ({
  word,
  wordsList,
  allWords,
  dataset = 'words',
  wordStatus,
  priority = 'none',
  missCount,
  correctCount = 0,
  isBookmarked,
  customNote,
  onClose,
  onSelectWordId,
  onSelectStatus,
  onResetUnmemorized,
  onChangePriority,
  onToggleBookmark,
  onSaveNote,
}) => {
  const isIdiom = dataset === 'idioms';
  const isSyntax = dataset === 'syntax';
  const [noteInput, setNoteInput] = useState(customNote || '');
  const [noteSavedFlash, setNoteSavedFlash] = useState(false);
  const mainScrollRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setNoteInput(customNote || '');
    setNoteSavedFlash(false);
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [word?.id, customNote]);

  useEffect(() => {
    if (!word || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [word !== null]);

  const currentIdx = word ? wordsList.findIndex(w => w.id === word.id) : -1;
  const prevWord = currentIdx > 0 ? wordsList[currentIdx - 1] : null;
  const nextWord = currentIdx >= 0 && currentIdx < wordsList.length - 1 ? wordsList[currentIdx + 1] : null;

  useEffect(() => {
    if (!word) return;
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
      } else if (e.key === 'ArrowLeft' && prevWord) {
        e.preventDefault();
        onSelectWordId(prevWord.id);
      } else if (e.key === 'ArrowRight' && nextWord) {
        e.preventDefault();
        onSelectWordId(nextWord.id);
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        speakWord(word.word);
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        onSelectStatus(word.id, wordStatus === 'mastered' ? 'unmemorized' : 'mastered');
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        onSelectStatus(word.id, 'vague');
      } else if (e.code === 'KeyX') {
        e.preventDefault();
        onSelectStatus(word.id, 'unmemorized');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [word, wordStatus, prevWord, nextWord, onClose, onSelectWordId, onSelectStatus]);

  const searchPool = allWords && allWords.length > 0 ? allWords : wordsList;
  const relatedWords = useMemo(
    () =>
      word
        ? isSyntax
          ? findRelatedSyntaxInDeck(word, searchPool, 6)
          : isIdiom
          ? findRelatedIdiomsInDeck(word, searchPool, 6)
          : findRelatedWordsInDeck(word, searchPool, 6)
        : [],
    [word, searchPool, isIdiom, isSyntax]
  );

  if (!word || typeof document === 'undefined') return null;

  const entries = parseWordEntries(word);
  const insights = isIdiom || isSyntax ? null : getWordInsights(word);
  const idiomInsights = isIdiom ? getIdiomInsights(word) : null;
  const syntaxInsights = isSyntax ? getSyntaxInsights(word) : null;
  const partDef = isSyntax ? getSyntaxPart(word.id) : isIdiom ? getIdiomPart(word.id) : getLeapPart(word.id);
  const verbConjugation = isIdiom || isSyntax ? null : getVerbConjugation(word);
  const displayTopic = isSyntax ? syntaxInsights!.topic : isIdiom ? idiomInsights!.topic : insights!.topic;
  const displayLevelLabel = isSyntax ? syntaxInsights!.levelLabel : isIdiom ? idiomInsights!.levelLabel : insights!.levelLabel;
  const displayMemoryTip = isSyntax ? syntaxInsights!.memoryTip : isIdiom ? idiomInsights!.memoryTip : insights!.memoryTip;
  const displayGrammarNote = isSyntax ? syntaxInsights!.grammarNote : isIdiom ? idiomInsights!.grammarNote : insights!.grammarNote;
  const displayExamTip = isSyntax ? syntaxInsights!.examTip : isIdiom ? idiomInsights!.examTip : insights!.examTip;
  const backLabel = isSyntax ? '構文帳へ戻る' : isIdiom ? '熟語帳へ戻る' : '単語帳へ戻る';
  const speakableHead = stripWordMarkup(word.word)
    .replace(/(?:感情を表す)?(?:過去分詞|比較級|形容詞|名詞|動詞|金額|時間|人|前置詞句|数詞)/g, ' ')
    .replace(/[～〜…・()（）《》+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const handleSave = () => {
    onSaveNote(word.id, noteInput);
    setNoteSavedFlash(true);
    setTimeout(() => setNoteSavedFlash(false), 1800);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[85] w-screen h-dvh flex flex-col warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] overflow-hidden animate-modal-enter"
      role="dialog"
      aria-modal="true"
      aria-label={`${stripWordMarkup(word.word)} の詳細`}
    >
      {/* Fullscreen Top Bar */}
      <header className="shrink-0 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span className="hidden sm:inline">{backLabel}</span>
              <span className="sm:hidden">戻る</span>
            </button>

            <div className="hidden md:flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest ロゴ"
                className="w-7 h-7 rounded-full object-cover border border-purple-300/80 dark:border-purple-600/70 shrink-0"
              />
              <span className="font-mono text-xs font-extrabold text-purple-700 dark:text-purple-300 whitespace-nowrap">
                No. {word.id}
              </span>
              {partDef && (
                <>
                  <span className="text-purple-300 dark:text-purple-700">·</span>
                  <span className="text-xs font-semibold text-[#594E78] dark:text-purple-200/75 truncate">
                    {partDef.shortName}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Center Prev/Next Navigation */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!prevWord}
              onClick={() => prevWord && onSelectWordId(prevWord.id)}
              className="px-2 sm:px-3 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 disabled:opacity-35 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 transition cursor-pointer"
              title="前の単語 (左矢印キー)"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">前へ</span>
            </button>
            <span className="px-1 sm:px-2 text-[11px] font-mono font-bold text-[#594E78] dark:text-purple-300/80 tabular-nums">
              {currentIdx >= 0 ? `${currentIdx + 1}/${wordsList.length}` : `No.${word.id}`}
            </span>
            <button
              type="button"
              disabled={!nextWord}
              onClick={() => nextWord && onSelectWordId(nextWord.id)}
              className="px-2 sm:px-3 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 disabled:opacity-35 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 transition cursor-pointer"
              title="次の単語 (右矢印キー)"
            >
              <span className="hidden sm:inline">次へ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <ListeningSpeedToggle compact includeNormal={false} className="hidden sm:inline-flex" />
            <button
              type="button"
              onClick={() => speakWord(word.word)}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer"
              title="英語を発音 (R)"
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onToggleBookmark(word.id)}
              className={`p-2 rounded-xl border transition cursor-pointer ${
                isBookmarked
                  ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                  : 'border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-400 dark:text-purple-500'
              }`}
              title="要復習スター"
            >
              <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
            <div className="hidden sm:flex">
              <WordStatusButtons
                wordId={word.id}
                status={wordStatus}
                missCount={missCount}
                correctCount={correctCount}
                onSelectStatus={onSelectStatus}
                onResetUnmemorized={onResetUnmemorized}
                size="xs"
                showLabels={false}
              />
            </div>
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
        <div key={word.id} className="max-w-6xl mx-auto space-y-5 sm:space-y-6 animate-card-enter">
          {/* Hero Word Banner */}
          <section
            className={`relative rounded-3xl border p-4 sm:p-8 shadow-xl overflow-hidden ${
              missCount >= 2
                ? 'border-rose-300 dark:border-rose-700/80 bg-rose-50/45 dark:bg-[#231420]/95'
                : 'border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md'
            }`}
          >
            <div className="pointer-events-none absolute -right-10 -top-10 opacity-30 dark:opacity-25">
              <RpgArcaneRing />
            </div>

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 sm:gap-6">
              <div className="space-y-2 sm:space-y-2.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-extrabold text-purple-700 dark:text-purple-300">
                    No. {word.id}
                  </span>
                  <span className="text-purple-300 dark:text-purple-700">·</span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#4B386B] dark:text-purple-200">
                    <Tag className="w-3.5 h-3.5 text-purple-500" />
                    <span>{displayTopic}</span>
                  </span>
                  <span className="text-purple-300 dark:text-purple-700">·</span>
                  <span className="font-mono text-[#645785] dark:text-purple-300/75">
                    {displayLevelLabel}
                  </span>
                  <span className="text-purple-300 dark:text-purple-700">·</span>
                  <span className="inline-flex items-center gap-2 font-mono font-bold tabular-nums">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <Circle className="w-3 h-3" />
                      <span>正解 {correctCount}</span>
                    </span>
                    <span className="text-purple-300 dark:text-purple-700">/</span>
                    <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                      <X className="w-3 h-3" />
                      <span>誤答 {missCount}</span>
                    </span>
                  </span>
                  {missCount >= 2 && (
                    <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 font-extrabold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{isSyntax ? '要注意構文' : isIdiom ? '要注意熟語' : '要注意単語'}</span>
                    </span>
                  )}
                  {word.isCustomEdited && (
                    <span className="text-purple-700 dark:text-purple-300 font-bold">
                      · 管理者編集済
                    </span>
                  )}
                </div>

                <h1 className={`${isIdiom || isSyntax ? 'text-2xl sm:text-4xl lg:text-5xl' : 'text-3xl sm:text-5xl lg:text-6xl'} font-extrabold leading-tight tracking-tight text-[#1E1638] dark:text-white break-words`}>
                  <RichBoldText
                    text={word.word}
                    boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-4"
                  />
                </h1>
                {isSyntax ? (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-purple-700 dark:text-purple-300 bg-purple-100/80 dark:bg-purple-900/50 border border-purple-200 dark:border-purple-700/60 px-2.5 py-0.5 rounded-lg">
                      <Puzzle className="w-3.5 h-3.5" />
                      <span>{syntaxInsights!.patternLabel}</span>
                    </span>
                  </div>
                ) : isIdiom ? (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-purple-700 dark:text-purple-300 bg-purple-100/80 dark:bg-purple-900/50 border border-purple-200 dark:border-purple-700/60 px-2.5 py-0.5 rounded-lg">
                      <Puzzle className="w-3.5 h-3.5" />
                      <span>{idiomInsights!.patternLabel}</span>
                    </span>
                    {idiomInsights!.corePreposition && (
                      <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-mono font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-700/60 px-2.5 py-0.5 rounded-lg">
                        コア前置詞: {idiomInsights!.corePreposition}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="font-ipa text-base sm:text-xl font-medium text-purple-700/90 dark:text-purple-300/90 tracking-wide">
                    {getWordPhonetic(word)}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 lg:justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => speakWord(speakableHead || word.word)}
                  className="px-4 py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-md transition cursor-pointer shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>発音を聞く (R)</span>
                </button>
                <WordStatusButtons
                  wordId={word.id}
                  status={wordStatus}
                  missCount={missCount}
                  correctCount={correctCount}
                  onSelectStatus={onSelectStatus}
                  onResetUnmemorized={onResetUnmemorized}
                  size="md"
                  showLabels={true}
                />
                {onChangePriority && (
                  <WordPriorityControl
                    wordId={word.id}
                    priority={priority}
                    onChangePriority={onChangePriority}
                    size="sm"
                  />
                )}
              </div>
            </div>
          </section>

          <RpgSigilDivider label="MEANING · EXAMPLES · GRIMOIRE INSIGHTS" />

          {/* Two-Column Fullscreen Detail Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Meanings & Matching Example Sentences */}
            <section className="lg:col-span-7 space-y-5">
              {verbConjugation && (
                (() => {
                  const isIrregular = Boolean(verbConjugation.pattern && verbConjugation.pattern !== '規則変化 (Regular)');
                  if (!isIrregular) {
                    return (
                      <div className="rounded-2xl border border-purple-200/55 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#201736]/60 px-3.5 py-2 text-xs text-[#594E78] dark:text-purple-200/80 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300">
                            活用メモ
                          </span>
                          <span className="font-mono text-xs">
                            原形: <strong className="font-semibold text-[#1E1638] dark:text-white">{verbConjugation.base}</strong>
                          </span>
                          <span className="text-purple-300 dark:text-purple-700">·</span>
                          <span className="font-mono text-xs">
                            過去/分詞: <strong className="font-semibold text-[#1E1638] dark:text-white">{verbConjugation.past}</strong>
                          </span>
                          <span className="text-purple-300 dark:text-purple-700">·</span>
                          <span className="font-mono text-xs">
                            -ing: <strong className="font-semibold text-[#1E1638] dark:text-white">{verbConjugation.ing}</strong>
                          </span>
                          <span className="text-purple-300 dark:text-purple-700">·</span>
                          <span className="font-mono text-xs">
                            三単現: <strong className="font-semibold text-[#1E1638] dark:text-white">{verbConjugation.third}</strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakWord(`${verbConjugation.base}. ${verbConjugation.past}. ${verbConjugation.ing}`)}
                          className="px-2 py-0.5 rounded-lg border border-purple-200/65 dark:border-purple-400/18 bg-white/80 dark:bg-[#1F183B] text-[10px] font-bold text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 inline-flex items-center gap-1 cursor-pointer shrink-0 transition"
                          title="活用形を発音"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>発音</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="rounded-2xl border-2 border-amber-300/90 dark:border-amber-600/70 bg-amber-50/90 dark:bg-[#2B1B22] p-3.5 sm:p-4 shadow-sm space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 font-black text-xs sm:text-sm text-amber-900 dark:text-amber-200 tracking-wide">
                            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>要暗記 不規則活用動詞</span>
                          </span>
                          <span className="px-2 py-0.5 rounded-md font-mono text-xs font-black bg-amber-200/90 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
                            {verbConjugation.pattern}型
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakWord(`${verbConjugation.base}. ${verbConjugation.past}. ${verbConjugation.pp}. ${verbConjugation.ing}`)}
                          className="px-2.5 py-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shadow-xs transition shrink-0"
                          title="原形・過去形・過去分詞・ing形を連続発音"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>連続発音</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                        <div className="rounded-xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-amber-200/80 dark:border-amber-800/60 p-2 space-y-0.5">
                          <div className="text-[10px] font-bold text-[#645785] dark:text-purple-300/75">原形 (Base)</div>
                          <div className="font-mono text-sm sm:text-base font-bold text-[#1E1638] dark:text-white">{verbConjugation.base}</div>
                        </div>
                        <div className="rounded-xl bg-amber-100/90 dark:bg-amber-950/80 border-2 border-amber-400 dark:border-amber-500 p-2 space-y-0.5 shadow-xs">
                          <div className="text-[10px] font-black text-amber-900 dark:text-amber-300 uppercase tracking-wider">過去形 (Past)</div>
                          <div className="font-mono text-lg sm:text-xl font-black text-amber-950 dark:text-amber-100 tracking-tight">{verbConjugation.past}</div>
                        </div>
                        <div className="rounded-xl bg-amber-100/90 dark:bg-amber-950/80 border-2 border-amber-400 dark:border-amber-500 p-2 space-y-0.5 shadow-xs">
                          <div className="text-[10px] font-black text-amber-900 dark:text-amber-300 uppercase tracking-wider">過去分詞 (P.P.)</div>
                          <div className="font-mono text-lg sm:text-xl font-black text-amber-950 dark:text-amber-100 tracking-tight">{verbConjugation.pp}</div>
                        </div>
                        <div className="rounded-xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-amber-200/80 dark:border-amber-800/60 p-2 space-y-0.5">
                          <div className="text-[10px] font-bold text-[#645785] dark:text-purple-300/75">-ing形</div>
                          <div className="font-mono text-sm sm:text-base font-bold text-[#1E1638] dark:text-white">{verbConjugation.ing}</div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-[#594E78] dark:text-purple-200/80 pt-0.5">
                        <span>三単現: <strong className="font-mono text-[#1E1638] dark:text-white">{verbConjugation.third}</strong></span>
                        {verbConjugation.note && (
                          <span className="text-[11px] font-medium text-amber-900 dark:text-amber-200/90 truncate max-w-xs">
                            {verbConjugation.note}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()
              )}

              <div className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-7 shadow-lg space-y-4">
                <div className="flex items-center justify-between border-b border-purple-100 dark:border-purple-400/15 pb-3">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                    <h2 className="text-base sm:text-lg font-extrabold text-[#1E1638] dark:text-white">
                      意味・対応例文まとめ
                    </h2>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#645785] dark:text-purple-300/75">
                    全 {entries.length} 意味
                  </span>
                </div>

              <div className="space-y-4">
                {entries.map(entry => (
                  <div
                    key={entry.index}
                    className="rounded-2xl border border-purple-200/55 dark:border-purple-400/15 bg-purple-50/60 dark:bg-[#261F47]/85 p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-start gap-2.5">
                      {entry.posTag && (
                        <span className="shrink-0 text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-purple-100 dark:bg-purple-950/90 text-purple-800 dark:text-purple-200 border border-purple-200/65 dark:border-purple-400/20 mt-0.5">
                          {entry.posTag}
                        </span>
                      )}
                      {entry.circledNum && (
                        <span className="shrink-0 text-base font-extrabold text-purple-600 dark:text-purple-400">
                          {entry.circledNum}
                        </span>
                      )}
                      <div className="text-base sm:text-lg font-bold text-[#1E1638] dark:text-[#F5F3FF] leading-relaxed">
                        <RichBoldText
                          text={entry.meaningText}
                          boldClassName="font-extrabold text-purple-900 dark:text-purple-200 bg-purple-200/75 dark:bg-purple-500/25 px-1 rounded"
                        />
                      </div>
                    </div>

                    {(entry.exampleEn || entry.exampleJp) && (
                      <div className="pt-3 border-t border-purple-200/70 dark:border-purple-400/15 space-y-2">
                        {entry.exampleEn && (
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm sm:text-base text-[#362552] dark:text-purple-100 leading-relaxed font-semibold">
                              {entry.circledNum && (
                                <span className="text-purple-600 dark:text-purple-400 font-bold mr-1.5">
                                  {entry.circledNum}
                                </span>
                              )}
                              <RichBoldText
                                text={
                                  isIdiom
                                    ? highlightIdiomInExample(entry.exampleEn, word.word)
                                    : isSyntax
                                    ? highlightSyntaxInExample(entry.exampleEn, word.word)
                                    : entry.exampleEn
                                }
                                boldClassName={
                                  isIdiom || isSyntax
                                    ? 'font-extrabold text-violet-900 dark:text-amber-100 bg-amber-200/80 dark:bg-amber-400/25 px-1 rounded underline decoration-amber-500/85 dark:decoration-amber-400/75 decoration-2 underline-offset-2'
                                    : 'font-extrabold text-violet-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-500/20 px-1 rounded underline decoration-purple-400/70 decoration-2 underline-offset-2'
                                }
                              />
                            </p>
                            <button
                              type="button"
                              onClick={() => speakWord(entry.exampleEn || '')}
                              className="shrink-0 p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1F183B] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                              title="例文を発音"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                        {entry.exampleJp && (
                          <p className="text-xs sm:text-sm text-[#594E78] dark:text-purple-200/80 leading-relaxed pl-0.5">
                            {entry.circledNum && (
                              <span className="text-purple-700/80 dark:text-purple-400/80 font-semibold mr-1.5">
                                {entry.circledNum}
                              </span>
                            )}
                            <RichBoldText
                              text={entry.exampleJp}
                              boldClassName="font-extrabold text-purple-800 dark:text-purple-200 bg-purple-100/90 dark:bg-purple-500/20 px-0.5 rounded"
                            />
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>

            {/* Right: Memory Tip, Topic, Grammar Notes, Personal Note */}
            <aside className="lg:col-span-5 space-y-5">
              {/* Memory Tip & Grammar Insights */}
              <div className="relative bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4 overflow-hidden">
                <div className="relative z-10 flex items-center gap-2 border-b border-purple-100 dark:border-purple-400/15 pb-3">
                  <Sparkles className="w-5 h-5 text-violet-600 dark:text-purple-400" />
                  <h2 className="text-base sm:text-lg font-extrabold text-[#1E1638] dark:text-white">
                    覚え方・トピック・備考
                  </h2>
                </div>

                <div className="relative z-10 space-y-4">
                  {/* Topic & Level */}
                  <div className="rounded-2xl bg-purple-50/75 dark:bg-[#261F47] border border-purple-200/75 dark:border-purple-400/15 p-4 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                      <Tag className="w-3.5 h-3.5" />
                      <span>トピック・分類</span>
                    </div>
                    <div className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                      {displayTopic}
                    </div>
                    <div className="text-xs text-[#594E78] dark:text-purple-200/75">
                      {displayLevelLabel}
                    </div>
                  </div>

                  {/* Memory Tip */}
                  <div className="rounded-2xl bg-purple-50 dark:bg-[#261B3E] border border-purple-200/65 dark:border-purple-400/18 p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-violet-700 dark:text-purple-300">
                      <Lightbulb className="w-4 h-4" />
                      <span>{isSyntax ? '構文の構造・覚え方' : isIdiom ? '前置詞コアイメージ・覚え方' : '覚え方・語源攻略'}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#1E1638] dark:text-purple-100 leading-relaxed font-medium">
                      {displayMemoryTip}
                    </p>
                  </div>

                  {/* Grammar & Notes */}
                  <div className="rounded-2xl bg-purple-50/70 dark:bg-[#261F47] border border-purple-200/75 dark:border-purple-400/15 p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-purple-800 dark:text-purple-200">
                      <FileText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <span>{isSyntax ? '構文ルール・語法ポイント' : isIdiom ? '語法・形のパターン' : '備考・語法ポイント'}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#4B386B] dark:text-purple-200/85 leading-relaxed">
                      {displayGrammarNote}
                    </p>
                  </div>

                  {/* Exam Trap & Scoring Tip */}
                  <div className="rounded-2xl bg-amber-50/70 dark:bg-[#281F26] border border-amber-200/80 dark:border-amber-800/60 p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                      <Target className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>入試・テスト攻略ポイント</span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#4B386B] dark:text-purple-100/85 leading-relaxed">
                      {displayExamTip}
                    </p>
                  </div>
                </div>
              </div>

              {/* Editable Personal Study Memo */}
              <div className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PenLine className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <h3 className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                      自分用マイメモ（語呂合わせ・試験メモ）
                    </h3>
                  </div>
                  {noteSavedFlash && (
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      保存しました
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={noteInput}
                  onChange={e => setNoteInput(e.target.value)}
                  placeholder="自分だけの覚え方・関連語・模試で間違えたポイントを記録..."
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
            </aside>
          </div>

          {/* Full-Width Lexical Family & Idioms / Syntax / Contrasts / Morphology Grid */}
          {(isIdiom && idiomInsights) || (isSyntax && syntaxInsights) ? (
            (() => {
              const activeRel = (isSyntax ? syntaxInsights : idiomInsights)!;
              const jumpLookup = isSyntax ? findSyntaxIdByPhrase : findIdiomIdByPhrase;
              const bookTitlePrefix = isSyntax ? '構文帳' : '熟語帳';
              return (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Synonyms / Paraphrases */}
              <div className="min-w-0 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-emerald-200/90 dark:border-emerald-800/60 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-emerald-100 dark:border-emerald-900/50 pb-3">
                  <div className="flex items-center gap-2">
                    <MessageSquareQuote className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    <h2 className="text-base sm:text-lg font-extrabold text-[#1E1638] dark:text-white">
                      {isSyntax ? '似た構文・言い換え表現' : '言い換え熟語・類義表現'}
                    </h2>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300">
                    {activeRel.synonyms.length} 件
                  </span>
                </div>

                {activeRel.synonyms.length > 0 ? (
                  <div className="space-y-2.5">
                    {activeRel.synonyms.map((syn, idx) => {
                      const jumpId = jumpLookup(syn.phrase, searchPool);
                      const speakable = syn.phrase
                        .replace(/(?:感情を表す)?(?:過去分詞|比較級|形容詞|名詞|動詞|金額|時間|人|前置詞句|数詞)/g, ' ')
                        .replace(/[～〜…・+()（）]/g, ' ')
                        .replace(/\s+/g, ' ')
                        .trim();
                      return (
                        <div
                          key={idx}
                          className="flex items-start justify-between gap-3 rounded-2xl bg-emerald-50/65 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 px-3.5 py-2.5"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {jumpId ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectWordId(jumpId)}
                                  className="text-sm sm:text-base font-extrabold text-emerald-800 dark:text-emerald-200 hover:underline inline-flex items-center gap-1 cursor-pointer text-left"
                                  title={`${bookTitlePrefix} No.${jumpId} を開く`}
                                >
                                  <span>{syn.phrase}</span>
                                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                                </button>
                              ) : (
                                <span className="text-sm sm:text-base font-extrabold text-[#1E1638] dark:text-white">
                                  {syn.phrase}
                                </span>
                              )}
                              {jumpId && (
                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200">
                                  No.{jumpId}
                                </span>
                              )}
                            </div>
                            <div className="text-xs sm:text-sm text-[#3E4C46] dark:text-emerald-100/85">
                              {syn.meaning}
                            </div>
                            {syn.nuance && (
                              <div className="text-[11px] font-medium text-emerald-800/85 dark:text-emerald-300/85 pt-0.5">
                                {syn.nuance}
                              </div>
                            )}
                          </div>
                          {/[a-zA-Z]{2,}/.test(speakable) && (
                            <button
                              type="button"
                              onClick={() => speakWord(speakable)}
                              className="shrink-0 p-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-[#1F183B] text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition cursor-pointer"
                              title="言い換え表現を発音"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs sm:text-sm text-[#594E78] dark:text-purple-200/75 leading-relaxed">
                    {isSyntax
                      ? 'この構文は単文・接続詞・同義表現との書き換えパターンが問われます。'
                      : 'この熟語は文脈に応じた単一動詞・前置詞句との言い換えが問われます。'}
                  </p>
                )}
              </div>

              {/* Antonyms / Contrastive Idioms or Syntax */}
              <div className="min-w-0 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-rose-200/90 dark:border-rose-800/60 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-rose-100 dark:border-rose-900/50 pb-3">
                  <div className="flex items-center gap-2">
                    <ArrowLeftRight className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                    <h2 className="text-base sm:text-lg font-extrabold text-[#1E1638] dark:text-white">
                      {isSyntax ? '対義構文・対比表現' : '反対の意味の熟語・対比表現'}
                    </h2>
                  </div>
                  <span className="text-xs font-mono font-bold text-rose-700 dark:text-rose-300">
                    {activeRel.antonyms.length} 件
                  </span>
                </div>

                {activeRel.antonyms.length > 0 ? (
                  <div className="space-y-2.5">
                    {activeRel.antonyms.map((ant, idx) => {
                      const jumpId = jumpLookup(ant.phrase, searchPool);
                      const speakable = ant.phrase
                        .replace(/(?:感情を表す)?(?:過去分詞|比較級|形容詞|名詞|動詞|金額|時間|人|前置詞句|数詞)/g, ' ')
                        .replace(/[～〜…・+()（）]/g, ' ')
                        .replace(/\s+/g, ' ')
                        .trim();
                      return (
                        <div
                          key={idx}
                          className="flex items-start justify-between gap-3 rounded-2xl bg-rose-50/65 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/50 px-3.5 py-2.5"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {jumpId ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectWordId(jumpId)}
                                  className="text-sm sm:text-base font-extrabold text-rose-800 dark:text-rose-200 hover:underline inline-flex items-center gap-1 cursor-pointer text-left"
                                  title={`${bookTitlePrefix} No.${jumpId} を開く`}
                                >
                                  <span>{ant.phrase}</span>
                                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                                </button>
                              ) : (
                                <span className="text-sm sm:text-base font-extrabold text-[#1E1638] dark:text-white">
                                  {ant.phrase}
                                </span>
                              )}
                              {jumpId && (
                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/70 text-rose-800 dark:text-rose-200">
                                  No.{jumpId}
                                </span>
                              )}
                            </div>
                            <div className="text-xs sm:text-sm text-[#4F3B46] dark:text-rose-100/85">
                              {ant.meaning}
                            </div>
                            {ant.nuance && (
                              <div className="text-[11px] font-medium text-rose-700/90 dark:text-rose-300/85 pt-0.5">
                                {ant.nuance}
                              </div>
                            )}
                          </div>
                          {/[a-zA-Z]{2,}/.test(speakable) && (
                            <button
                              type="button"
                              onClick={() => speakWord(speakable)}
                              className="shrink-0 p-2 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-[#1F183B] text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition cursor-pointer"
                              title="対義・対比表現を発音"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-purple-50/70 dark:bg-[#261F47] border border-purple-200/75 dark:border-purple-400/15 px-3.5 py-3 text-xs sm:text-sm text-[#594E78] dark:text-purple-200/80 leading-relaxed">
                    {isSyntax
                      ? '明確な1対1の反対構文は登録されていません。下の関連構文ネットワークや似た構文・言い換え表現とあわせて構造の対比を整理しましょう。'
                      : '明確な1対1の反対熟語は登録されていません。下の関連熟語ネットワークや前置詞のイメージ（例: in⇔out, on⇔off, up⇔down）と合わせて対比して覚えましょう。'}
                  </div>
                )}
              </div>
            </section>
              );
            })()
          ) : (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Derivatives + Affix Breakdown */}
              <div className="min-w-0 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4">
                <div className="flex items-center gap-2 border-b border-purple-100 dark:border-purple-400/15 pb-3">
                  <GitBranch className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  <h2 className="text-base sm:text-lg font-extrabold text-[#1E1638] dark:text-white">
                    派生語・接頭辞・語根・接尾辞
                  </h2>
                </div>

                {/* Affix / Morphology */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <Puzzle className="w-4 h-4" />
                    <span>語構成（接頭辞・語根・接尾辞）</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {insights!.affixes.map((ax, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center gap-2 rounded-2xl bg-purple-50/75 dark:bg-[#261F47] border border-purple-200/75 dark:border-purple-400/15 px-3.5 py-2.5"
                      >
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/70 text-purple-800 dark:text-purple-200">
                          {ax.kind}
                        </span>
                        <span className="font-mono text-sm font-extrabold text-[#1E1638] dark:text-white">
                          {ax.token}
                        </span>
                        <span className="text-xs sm:text-sm text-[#4B386B] dark:text-purple-200/85">
                          {ax.meaning}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Derivatives */}
                <div className="space-y-2 pt-2 border-t border-purple-100 dark:border-purple-400/15">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <GitBranch className="w-4 h-4" />
                    <span>派生語・品詞展開</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {insights!.derivatives.map((d, idx) => {
                      const speakable = d.word.replace(/（[^）]*）/g, '').trim();
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-3 rounded-2xl bg-purple-50/70 dark:bg-[#261F47] border border-purple-200/75 dark:border-purple-400/15 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/90 text-purple-800 dark:text-purple-200 border border-purple-200/65 dark:border-purple-400/20">
                                {d.pos}
                              </span>
                              <span className="text-sm sm:text-base font-extrabold text-[#1E1638] dark:text-white">
                                {d.word}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-[#594E78] dark:text-purple-200/85 mt-0.5">
                              {d.meaning}
                            </p>
                          </div>
                          {/[a-zA-Z]{2,}/.test(speakable) && (
                            <button
                              type="button"
                              onClick={() => speakWord(speakable.split('/')[0].trim())}
                              className="shrink-0 p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1F183B] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                              title="派生語を発音"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Idioms & Contrasts */}
              <div className="min-w-0 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4">
                <div className="flex items-center gap-2 border-b border-purple-100 dark:border-purple-400/15 pb-3">
                  <MessageSquareQuote className="w-5 h-5 text-violet-600 dark:text-purple-400" />
                  <h2 className="text-base sm:text-lg font-extrabold text-[#1E1638] dark:text-white">
                    よく使われる熟語・慣用語・対比表現
                  </h2>
                </div>

                {/* Idioms & Collocations */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <MessageSquareQuote className="w-4 h-4" />
                    <span>頻出熟語・慣用表現・コロケーション</span>
                  </div>
                  <div className="space-y-2">
                    {insights!.idioms.map((idItem, idx) => {
                      const speakable = idItem.phrase.replace(/[～〜+()（）]/g, ' ').replace(/\s+/g, ' ').trim();
                      return (
                        <div
                          key={idx}
                          className="flex items-start justify-between gap-3 rounded-2xl bg-purple-50/75 dark:bg-[#261F47] border border-purple-200/75 dark:border-purple-400/15 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="text-sm sm:text-base font-extrabold text-purple-900 dark:text-purple-100">
                              {idItem.phrase}
                            </div>
                            <div className="text-xs sm:text-sm text-[#4B386B] dark:text-purple-200/85 mt-0.5">
                              {idItem.meaning}
                            </div>
                          </div>
                          {/[a-zA-Z]{2,}/.test(speakable) && !speakable.includes('目的語') && !speakable.includes('名詞') && (
                            <button
                              type="button"
                              onClick={() => speakWord(speakable)}
                              className="shrink-0 p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1F183B] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                              title="熟語・表現を発音"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Contrasts */}
                <div className="space-y-2 pt-2 border-t border-purple-100 dark:border-purple-400/15">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <ArrowLeftRight className="w-4 h-4" />
                    <span>対比表現・混同注意ポイント</span>
                  </div>
                  <div className="space-y-2">
                    {insights!.contrasts.map((ct, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl bg-purple-50 dark:bg-[#261B3E] border border-purple-200/60 dark:border-purple-400/16 px-3.5 py-2.5 space-y-1"
                      >
                        <div className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                          {ct.pair}
                        </div>
                        <p className="text-xs sm:text-sm text-[#4B386B] dark:text-purple-200/85 leading-relaxed">
                          {ct.note}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Clickable Related Words Across LEAP Deck */}
          {relatedWords.length > 0 && (
            <section className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-6 shadow-lg space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-purple-100 dark:border-purple-400/15 pb-3">
                <div className="flex items-center gap-2">
                  <Link2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  <h2 className="text-base sm:text-lg font-extrabold text-[#1E1638] dark:text-white">
                    {isSyntax ? '構文帳内の関連構文・対比ネットワーク' : isIdiom ? '熟語帳内の関連熟語・対比ネットワーク' : '単語帳内の関連語・比較語ネットワーク'}
                  </h2>
                </div>
                <span className="text-[11px] font-bold text-[#645785] dark:text-purple-300/80">
                  タップして詳細を開く
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {relatedWords.map(rel => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectWordId(rel.id)}
                    className="text-left rounded-2xl border border-purple-200/60 dark:border-purple-400/16 bg-purple-50/60 dark:bg-[#261F47]/85 hover:border-purple-500 p-3.5 space-y-1 transition cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-purple-700 dark:text-purple-300">
                        No.{rel.id} · {rel.relation}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-purple-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                    </div>
                    <div className="text-base font-extrabold text-[#1E1638] dark:text-white truncate">
                      {rel.word}
                    </div>
                    <div className="text-xs text-[#594E78] dark:text-purple-200/80 line-clamp-1">
                      {rel.meaning}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Bottom Sticky Navigation Bar */}
      <footer className="shrink-0 border-t border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl pb-[env(safe-area-inset-bottom,0px)]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-3">
          <div className="hidden lg:block text-xs font-mono text-[#645785] dark:text-purple-300/75 whitespace-nowrap">
            {isSyntax
              ? '左右矢印キー: 前後の構文 · R: 発音 · K: 習得 · C: 微妙 · X: 未暗記(+1) · Esc: 構文帳に戻る'
              : isIdiom
              ? '左右矢印キー: 前後の熟語 · R: 発音 · K: 習得 · C: 微妙 · X: 未暗記(+1) · Esc: 熟語帳に戻る'
              : '左右矢印キー: 前後の単語 · R: 発音 · K: 習得 · C: 微妙 · X: 未暗記(+1) · Esc: 単語帳に戻る'}
          </div>
          <div className="flex items-center justify-between lg:justify-end gap-2 w-full lg:w-auto">
            <button
              type="button"
              disabled={!prevWord}
              onClick={() => prevWord && onSelectWordId(prevWord.id)}
              className="flex-1 lg:flex-none min-w-0 px-3 sm:px-4 py-2.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] disabled:opacity-35 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="truncate">{prevWord ? `前: ${stripWordMarkup(prevWord.word)}` : '先頭です'}</span>
            </button>
            <button
              type="button"
              disabled={!nextWord}
              onClick={() => nextWord && onSelectWordId(nextWord.id)}
              className="flex-1 lg:flex-none min-w-0 px-3 sm:px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-35 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition"
            >
              <span className="truncate">{nextWord ? `次: ${stripWordMarkup(nextWord.word)}` : '最後です'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </footer>
    </div>,
    document.body
  );
};
