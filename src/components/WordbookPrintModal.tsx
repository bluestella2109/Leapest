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
  BookOpenCheck,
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
import {
  WordItem,
  GrammarSentenceItem,
  CustomWordList,
  StudyDataset,
  getPartsForDataset,
} from '../types';
import {
  highlightIdiomInExample,
  highlightSyntaxInExample,
  parseWordEntries,
  RichBoldText,
  splitByBackslash,
  stripWordMarkup,
} from '../utils/wordFormat';
import { getWordPhonetic } from '../utils/phonetics';
import { getWordInsights, getVerbConjugation } from '../utils/wordInsights';
import { getIdiomInsights } from '../utils/idiomInsights';
import { getSyntaxInsights } from '../utils/syntaxInsights';
import { getWeakWords, getCustomWordLists } from '../utils/wordbook';
import {
  getInitialGrammarSentences,
  getGrammarMastered,
  getGrammarVague,
  getGrammarBookmarks,
  getGrammarMissCounts,
} from '../utils/grammarSheets';
import {
  GRAMMAR_TOPICS,
  GrammarTopicId,
  classifyGrammarTopic,
} from '../utils/grammarInsights';
import {
  PdfBuiltPage,
  PdfDensity,
  WordbookRedSheetMode,
  WordbookPdfOptions,
  QuizPdfFormat,
  ComprehensiveSectionType,
  QuizPdfOptions,
  GrammarRedSheetMode,
  GrammarListPdfOptions,
  GrammarQuizPdfFormat,
  GrammarComprehensiveSectionType,
  GrammarQuizPdfOptions,
  generateWordbookPdf,
  generateQuizPdf,
  generateGrammarListPdf,
  generateGrammarQuizPdf,
  buildWordbookPreviewPages,
  buildQuizPreviewPages,
  buildGrammarListPreviewPages,
  buildGrammarQuizPreviewPages,
  exportBuiltPagesToPdf,
  ensureBrowserPreviewFonts,
  prefetchPdfFonts,
} from '../utils/pdfExport';
import { PdfPreviewModal } from './PdfPreviewModal';

type DatasetTab = 'leap' | 'idioms' | 'syntax' | 'grammar';
type ExportMode = 'wordbook' | 'quiz';
type PrintScopeMode = 'filtered' | 'range' | 'part' | 'custom_list' | 'weak';
type GrammarScopeMode = 'filtered' | 'all' | 'topic' | 'range' | 'weak' | 'bookmarked';

interface WordbookPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  allWords: WordItem[];
  filteredWords: WordItem[];
  customLists: CustomWordList[];
  initialScopeLabel?: string;
  initialMode?: ExportMode;
  allIdioms?: WordItem[];
  filteredIdioms?: WordItem[];
  allSyntaxItems?: WordItem[];
  filteredSyntaxItems?: WordItem[];
  allGrammarItems?: GrammarSentenceItem[];
  filteredGrammarItems?: GrammarSentenceItem[];
  initialDataset?: DatasetTab;
  initialGrammarScopeLabel?: string;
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

const GRAMMAR_QUIZ_FORMAT_CARDS: Array<{
  id: GrammarQuizPdfFormat;
  label: string;
  desc: string;
}> = [
  {
    id: 'grammar_cloze_bank',
    label: '空欄補充 (語群)',
    desc: '**太字**・重要文法語を語群から選んで穴埋め',
  },
  {
    id: 'grammar_cloze_write',
    label: '空欄補充 (記述)',
    desc: '文脈と和訳ヒントから空欄の英語を記述',
  },
  {
    id: 'grammar_scramble',
    label: '語順整序・並び替え',
    desc: 'バラバラの語句を並べて英文を書き起こす',
  },
  {
    id: 'grammar_jp_to_en',
    label: '和文英訳テスト',
    desc: '日本語訳から英文全体を書く記述テスト',
  },
  {
    id: 'grammar_en_to_jp',
    label: '英文和訳テスト',
    desc: '英文の構造を読み取って自然な和訳を記述',
  },
  {
    id: 'grammar_comprehensive',
    label: '総合文法小テスト',
    desc: '空欄補充・並び替え・英訳などを1枚のテストに統合',
  },
];

const GRAMMAR_COMPREHENSIVE_OPTIONS: Array<{
  id: GrammarComprehensiveSectionType;
  label: string;
}> = [
  { id: 'grammar_cloze_bank', label: '空欄補充 (語群)' },
  { id: 'grammar_cloze_write', label: '空欄補充 (記述)' },
  { id: 'grammar_scramble', label: '語順整序・並び替え' },
  { id: 'grammar_jp_to_en', label: '和文英訳' },
  { id: 'grammar_en_to_jp', label: '英文和訳' },
];

export const WordbookPrintModal: React.FC<WordbookPrintModalProps> = ({
  isOpen,
  onClose,
  allWords,
  filteredWords,
  customLists,
  initialScopeLabel = '現在の表示範囲',
  initialMode = 'wordbook',
  allIdioms = [],
  filteredIdioms,
  allSyntaxItems = [],
  filteredSyntaxItems,
  allGrammarItems,
  filteredGrammarItems,
  initialDataset = 'leap',
  initialGrammarScopeLabel = '現在の絞り込み範囲',
}) => {
  const [datasetTab, setDatasetTab] = useState<DatasetTab>(initialDataset);
  const [exportMode, setExportMode] = useState<ExportMode>(initialMode);

  const isIdiomTab = datasetTab === 'idioms';
  const isSyntaxTab = datasetTab === 'syntax';
  const activeVocabDataset: StudyDataset = isSyntaxTab
    ? 'syntax'
    : isIdiomTab
    ? 'idioms'
    : 'words';
  const isVocabTab =
    datasetTab === 'leap' || datasetTab === 'idioms' || datasetTab === 'syntax';
  const vocabAll = useMemo(
    () => (isSyntaxTab ? allSyntaxItems : isIdiomTab ? allIdioms : allWords),
    [isSyntaxTab, allSyntaxItems, isIdiomTab, allIdioms, allWords]
  );
  const vocabFiltered = useMemo(
    () =>
      isSyntaxTab
        ? filteredSyntaxItems && filteredSyntaxItems.length > 0
          ? filteredSyntaxItems
          : allSyntaxItems
        : isIdiomTab
        ? filteredIdioms && filteredIdioms.length > 0
          ? filteredIdioms
          : allIdioms
        : filteredWords,
    [
      isSyntaxTab,
      filteredSyntaxItems,
      allSyntaxItems,
      isIdiomTab,
      filteredIdioms,
      allIdioms,
      filteredWords,
    ]
  );
  const vocabParts = useMemo(
    () => getPartsForDataset(activeVocabDataset, vocabAll.length),
    [activeVocabDataset, vocabAll.length]
  );
  const vocabCustomLists = useMemo(
    () =>
      isSyntaxTab
        ? getCustomWordLists('syntax')
        : isIdiomTab
        ? getCustomWordLists('idioms')
        : customLists,
    [isSyntaxTab, isIdiomTab, customLists]
  );
  const vocabUnit = isSyntaxTab ? '構文' : isIdiomTab ? '熟語' : '語';
  const vocabLabel = isSyntaxTab ? '英語構文' : isIdiomTab ? '英熟語' : '英単語';

  // ---------------- LEAP / IDIOM STATE ----------------
  const [scopeMode, setScopeMode] = useState<PrintScopeMode>('filtered');
  const [selectedPartId, setSelectedPartId] = useState<string>('part1');
  const [selectedListId, setSelectedListId] = useState<string>(customLists[0]?.id || '');
  const [rangeStartInput, setRangeStartInput] = useState<string>('1');
  const [rangeEndInput, setRangeEndInput] = useState<string>('100');

  // Shared 3-stage layout density
  const [density, setDensity] = useState<PdfDensity>('standard');

  // Wordbook / Idiombook Options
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
  const [showSynAnt, setShowSynAnt] = useState<boolean>(true);

  // LEAP Mini-Quiz Options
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

  // ---------------- GRAMMAR (論表例文データ) STATE ----------------
  const fallbackGrammarItems = useMemo(() => {
    if (allGrammarItems && allGrammarItems.length > 0) return allGrammarItems;
    return getInitialGrammarSentences();
  }, [allGrammarItems]);

  const effectiveFilteredGrammar = useMemo(() => {
    if (filteredGrammarItems && filteredGrammarItems.length > 0) return filteredGrammarItems;
    return fallbackGrammarItems;
  }, [filteredGrammarItems, fallbackGrammarItems]);

  const [grammarScopeMode, setGrammarScopeMode] = useState<GrammarScopeMode>(
    filteredGrammarItems && filteredGrammarItems.length < fallbackGrammarItems.length
      ? 'filtered'
      : 'all'
  );
  const [grammarTopicId, setGrammarTopicId] = useState<GrammarTopicId>('ch07_infinitives');
  const [grammarRangeStart, setGrammarRangeStart] = useState<string>('1');
  const [grammarRangeEnd, setGrammarRangeEnd] = useState<string>('100');

  // Grammar List PDF options
  const [grammarLayoutMode, setGrammarLayoutMode] = useState<'detailed_1col' | 'compact_2col'>(
    'detailed_1col'
  );
  const [grammarRedSheetMode, setGrammarRedSheetMode] =
    useState<GrammarRedSheetMode>('bold_markers');
  const [grammarShowNumber, setGrammarShowNumber] = useState<boolean>(true);
  const [grammarShowCheckboxes, setGrammarShowCheckboxes] = useState<boolean>(true);
  const [grammarShowTopicTag, setGrammarShowTopicTag] = useState<boolean>(true);
  const [grammarShowMeaning, setGrammarShowMeaning] = useState<boolean>(true);
  const [grammarShowSyntax, setGrammarShowSyntax] = useState<boolean>(true);
  const [grammarShowNote, setGrammarShowNote] = useState<boolean>(true);

  // Grammar Quiz PDF options
  const [grammarQuizFormat, setGrammarQuizFormat] =
    useState<GrammarQuizPdfFormat>('grammar_cloze_bank');
  const [grammarQuizCount, setGrammarQuizCount] = useState<number>(15);
  const [grammarShuffle, setGrammarShuffle] = useState<boolean>(true);
  const [grammarShowNameHeader, setGrammarShowNameHeader] = useState<boolean>(true);
  const [grammarShowSentenceNumbers, setGrammarShowSentenceNumbers] = useState<boolean>(false);
  const [grammarClozeShowJpHint, setGrammarClozeShowJpHint] = useState<boolean>(true);
  const [grammarClozeShowInitialHint, setGrammarClozeShowInitialHint] = useState<boolean>(true);
  const [grammarClozeShowWordBank, setGrammarClozeShowWordBank] = useState<boolean>(true);
  const [grammarCompSections, setGrammarCompSections] = useState<
    GrammarComprehensiveSectionType[]
  >(['grammar_cloze_bank', 'grammar_scramble', 'grammar_jp_to_en']);
  const [grammarIncludeAnswerPage, setGrammarIncludeAnswerPage] = useState<boolean>(true);
  const [grammarAnswerRedSheet, setGrammarAnswerRedSheet] = useState<boolean>(true);
  const [grammarAnswerIncludeNotes, setGrammarAnswerIncludeNotes] = useState<boolean>(true);

  // Generation & Preview Modal state
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [pdfProgress, setPdfProgress] = useState<{
    current: number;
    total: number;
    stage?: string;
  } | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const cancelRequestedRef = useRef<boolean>(false);

  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);
  const [isBuildingPreview, setIsBuildingPreview] = useState<boolean>(false);
  const [previewPages, setPreviewPages] = useState<PdfBuiltPage[]>([]);
  const [previewAnswerStartIdx, setPreviewAnswerStartIdx] = useState<number | null>(null);
  const [quizSeedVersion, setQuizSeedVersion] = useState<number>(0);

  useEffect(() => {
    if (isOpen) {
      setDatasetTab(initialDataset);
      setExportMode(initialMode);
      if (initialDataset === 'syntax') {
        setSelectedPartId('syn1');
      } else if (initialDataset === 'idioms') {
        setSelectedPartId('sec1');
      } else if (initialDataset === 'leap') {
        setSelectedPartId('part1');
      }
      if (
        initialDataset === 'grammar' &&
        filteredGrammarItems &&
        filteredGrammarItems.length > 0 &&
        filteredGrammarItems.length < fallbackGrammarItems.length
      ) {
        setGrammarScopeMode('filtered');
      }
      prefetchPdfFonts();
    } else {
      setIsPreviewOpen(false);
    }
  }, [isOpen, initialMode, initialDataset, filteredGrammarItems, fallbackGrammarItems.length]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // ---------------- LEAP TARGET COMPUTATION ----------------
  const handleSelectQuizFormat = (fmt: QuizPdfFormat) => {
    setQuizFormat(fmt);
    if (fmt === 'example_cloze_bank') {
      setClozeShowWordBank(true);
    } else if (fmt === 'example_cloze_write') {
      setClozeShowWordBank(false);
    }
  };

  const parsedRange = useMemo(() => {
    const maxId = Math.max(vocabAll.length, 1);
    const s = Math.max(1, Math.min(Number(rangeStartInput) || 1, maxId));
    const e = Math.max(s, Math.min(Number(rangeEndInput) || maxId, maxId));
    return { start: s, end: e };
  }, [rangeStartInput, rangeEndInput, vocabAll.length]);

  const targetWords = useMemo(() => {
    if (scopeMode === 'filtered') return vocabFiltered;
    if (scopeMode === 'part') {
      if (selectedPartId === 'all') return vocabAll;
      const p = vocabParts.find(item => item.id === selectedPartId);
      if (!p) return vocabAll;
      return vocabAll.filter(w => w.id >= p.start && w.id <= p.end);
    }
    if (scopeMode === 'range') {
      return vocabAll.filter(w => w.id >= parsedRange.start && w.id <= parsedRange.end);
    }
    if (scopeMode === 'custom_list') {
      const list = vocabCustomLists.find(l => l.id === selectedListId);
      if (!list) return [];
      const set = new Set(list.wordIds);
      return vocabAll.filter(w => set.has(w.id));
    }
    if (scopeMode === 'weak') {
      return getWeakWords(vocabAll, undefined, activeVocabDataset);
    }
    return vocabFiltered;
  }, [
    scopeMode,
    vocabFiltered,
    vocabAll,
    vocabParts,
    selectedPartId,
    parsedRange,
    vocabCustomLists,
    selectedListId,
    activeVocabDataset,
  ]);

  const wordsWithExamplesCount = useMemo(() => {
    return targetWords.filter(w =>
      parseWordEntries(w).some(e => e.exampleEn && e.exampleEn.trim().length > 4)
    ).length;
  }, [targetWords]);

  const scopeTitle = useMemo(() => {
    if (scopeMode === 'filtered') {
      return isSyntaxTab
        ? `英語構文 (${initialScopeLabel})`
        : isIdiomTab
        ? `英熟語 (${initialScopeLabel})`
        : initialScopeLabel;
    }
    if (scopeMode === 'part') {
      if (selectedPartId === 'all') {
        return isSyntaxTab
          ? `全英語構文 (1〜${vocabAll.length})`
          : isIdiomTab
          ? `全英熟語 (1〜${vocabAll.length})`
          : `全単語 (1〜${vocabAll.length})`;
      }
      return vocabParts.find(p => p.id === selectedPartId)?.name || 'セクション別';
    }
    if (scopeMode === 'range') return `${vocabLabel} No.${parsedRange.start}〜${parsedRange.end}`;
    if (scopeMode === 'custom_list') {
      return vocabCustomLists.find(l => l.id === selectedListId)?.name || 'マイリスト';
    }
    return isSyntaxTab ? '苦手・要注意構文' : isIdiomTab ? '苦手・要注意熟語' : '苦手・要注意単語';
  }, [
    scopeMode,
    initialScopeLabel,
    isSyntaxTab,
    isIdiomTab,
    vocabAll.length,
    vocabParts,
    vocabLabel,
    selectedPartId,
    parsedRange,
    vocabCustomLists,
    selectedListId,
  ]);

  const effectiveQuizCount = Math.min(targetWords.length, Math.max(1, quizCountInput));

  // ---------------- GRAMMAR TARGET COMPUTATION ----------------
  const maxGrammarId = useMemo(() => {
    if (fallbackGrammarItems.length === 0) return 1;
    return Math.max(...fallbackGrammarItems.map(it => it.id));
  }, [fallbackGrammarItems]);

  const parsedGrammarRange = useMemo(() => {
    const s = Math.max(1, Math.min(Number(grammarRangeStart) || 1, maxGrammarId));
    const e = Math.max(s, Math.min(Number(grammarRangeEnd) || maxGrammarId, maxGrammarId));
    return { start: s, end: e };
  }, [grammarRangeStart, grammarRangeEnd, maxGrammarId]);

  const targetGrammarItems = useMemo(() => {
    if (grammarScopeMode === 'filtered') return effectiveFilteredGrammar;
    if (grammarScopeMode === 'topic') {
      return fallbackGrammarItems.filter(it => classifyGrammarTopic(it).id === grammarTopicId);
    }
    if (grammarScopeMode === 'range') {
      return fallbackGrammarItems.filter(
        it => it.id >= parsedGrammarRange.start && it.id <= parsedGrammarRange.end
      );
    }
    if (grammarScopeMode === 'weak') {
      const masteredSet = getGrammarMastered();
      const vagueSet = getGrammarVague();
      const missMap = getGrammarMissCounts();
      return fallbackGrammarItems.filter(
        it => !masteredSet.has(it.id) || vagueSet.has(it.id) || (missMap[it.id] || 0) > 0
      );
    }
    if (grammarScopeMode === 'bookmarked') {
      const bm = getGrammarBookmarks();
      return fallbackGrammarItems.filter(it => bm.has(it.id));
    }
    return fallbackGrammarItems;
  }, [
    grammarScopeMode,
    effectiveFilteredGrammar,
    fallbackGrammarItems,
    grammarTopicId,
    parsedGrammarRange,
  ]);

  const grammarScopeTitle = useMemo(() => {
    if (grammarScopeMode === 'filtered') return initialGrammarScopeLabel;
    if (grammarScopeMode === 'topic') {
      return GRAMMAR_TOPICS.find(t => t.id === grammarTopicId)?.shortLabel || '文法単元別';
    }
    if (grammarScopeMode === 'range') {
      return `論表例文 No.${parsedGrammarRange.start}〜${parsedGrammarRange.end}`;
    }
    if (grammarScopeMode === 'weak') return '未習得・ミスあり例文';
    if (grammarScopeMode === 'bookmarked') return 'ブックマーク例文';
    return `全論表例文 (${fallbackGrammarItems.length}文)`;
  }, [
    grammarScopeMode,
    initialGrammarScopeLabel,
    grammarTopicId,
    parsedGrammarRange,
    fallbackGrammarItems.length,
  ]);

  const effectiveGrammarQuizCount = Math.min(
    targetGrammarItems.length,
    Math.max(1, grammarQuizCount)
  );

  const handleSelectGrammarQuizFormat = (fmt: GrammarQuizPdfFormat) => {
    setGrammarQuizFormat(fmt);
    if (fmt === 'grammar_cloze_bank') {
      setGrammarClozeShowWordBank(true);
    } else if (fmt === 'grammar_cloze_write') {
      setGrammarClozeShowWordBank(false);
    }
  };

  // Real-time preview page builder
  useEffect(() => {
    if (!isOpen || !isPreviewOpen) return;
    const activeCount = isVocabTab ? targetWords.length : targetGrammarItems.length;
    if (activeCount === 0) {
      setPreviewPages([]);
      return;
    }

    let cancelled = false;
    setIsBuildingPreview(true);

    (async () => {
      try {
        await ensureBrowserPreviewFonts();
        if (cancelled) return;

        if (isVocabTab) {
          if (exportMode === 'wordbook') {
            const opts: WordbookPdfOptions = {
              title: scopeTitle,
              dataset: activeVocabDataset,
              layout: layoutMode,
              density,
              redSheetMode,
              showWordNumber,
              showCheckboxes,
              showPhonetics: !isIdiomTab && !isSyntaxTab && showPhonetics,
              showPosTag,
              showMeanings,
              maxMeanings,
              showExampleEn,
              showExampleJp,
              showMemoryTip,
              showGrammarNote,
              showVerbConjugation: !isIdiomTab && !isSyntaxTab && showVerbConjugation,
              showDerivatives: !isIdiomTab && !isSyntaxTab && showDerivatives,
              showIdioms: !isIdiomTab && !isSyntaxTab && showIdioms,
              showSynAnt: (isIdiomTab || isSyntaxTab) && showSynAnt,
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
              dataset: activeVocabDataset,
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
            const res = await buildQuizPreviewPages(targetWords, vocabAll, opts, {
              isCancelled: () => cancelled,
            });
            if (!cancelled) {
              setPreviewPages(res.pages);
              setPreviewAnswerStartIdx(res.answerStartPageIndex);
            }
          }
        } else {
          // Grammar Dataset Tab
          if (exportMode === 'wordbook') {
            const opts: GrammarListPdfOptions = {
              title: grammarScopeTitle,
              layout: grammarLayoutMode,
              density,
              redSheetMode: grammarRedSheetMode,
              showNumber: grammarShowNumber,
              showCheckboxes: grammarShowCheckboxes,
              showTopicTag: grammarShowTopicTag,
              showMeaning: grammarShowMeaning,
              showSyntax: grammarShowSyntax,
              showNote: grammarShowNote,
            };
            const res = await buildGrammarListPreviewPages(targetGrammarItems, opts, {
              isCancelled: () => cancelled,
            });
            if (!cancelled) {
              setPreviewPages(res.pages);
              setPreviewAnswerStartIdx(null);
            }
          } else {
            const opts: GrammarQuizPdfOptions = {
              title: `${grammarScopeTitle} 小テスト`,
              format: grammarQuizFormat,
              questionCount: effectiveGrammarQuizCount,
              shuffleQuestions: grammarShuffle,
              density,
              showNameHeader: grammarShowNameHeader,
              showSentenceNumbers: grammarShowSentenceNumbers,
              clozeShowJpHint: grammarClozeShowJpHint,
              clozeShowInitialHint: grammarClozeShowInitialHint,
              clozeShowWordBank: grammarClozeShowWordBank,
              comprehensiveSections: grammarCompSections,
              includeAnswerPage: grammarIncludeAnswerPage,
              answerRedSheet: grammarAnswerRedSheet,
              answerIncludeNotes: grammarAnswerIncludeNotes,
            };
            const res = await buildGrammarQuizPreviewPages(
              targetGrammarItems,
              fallbackGrammarItems,
              opts,
              { isCancelled: () => cancelled }
            );
            if (!cancelled) {
              setPreviewPages(res.pages);
              setPreviewAnswerStartIdx(res.answerStartPageIndex);
            }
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
    datasetTab,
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
    isVocabTab,
    isIdiomTab,
    isSyntaxTab,
    activeVocabDataset,
    vocabAll,
    showSynAnt,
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
    targetGrammarItems,
    fallbackGrammarItems,
    grammarScopeTitle,
    grammarLayoutMode,
    grammarRedSheetMode,
    grammarShowNumber,
    grammarShowCheckboxes,
    grammarShowTopicTag,
    grammarShowMeaning,
    grammarShowSyntax,
    grammarShowNote,
    grammarQuizFormat,
    effectiveGrammarQuizCount,
    grammarShuffle,
    grammarShowNameHeader,
    grammarShowSentenceNumbers,
    grammarClozeShowJpHint,
    grammarClozeShowInitialHint,
    grammarClozeShowWordBank,
    grammarCompSections,
    grammarIncludeAnswerPage,
    grammarAnswerRedSheet,
    grammarAnswerIncludeNotes,
    quizSeedVersion,
  ]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isClozeActive =
    quizFormat === 'example_cloze_bank' ||
    quizFormat === 'example_cloze_write' ||
    (quizFormat === 'comprehensive' &&
      (comprehensiveSections.includes('example_cloze_bank') ||
        comprehensiveSections.includes('example_cloze_write')));

  const isGrammarClozeActive =
    grammarQuizFormat === 'grammar_cloze_bank' ||
    grammarQuizFormat === 'grammar_cloze_write' ||
    (grammarQuizFormat === 'grammar_comprehensive' &&
      (grammarCompSections.includes('grammar_cloze_bank') ||
        grammarCompSections.includes('grammar_cloze_write')));

  const toggleComprehensiveSection = (sec: ComprehensiveSectionType) => {
    setComprehensiveSections(prev => {
      if (prev.includes(sec)) {
        if (prev.length <= 1) return prev;
        return prev.filter(item => item !== sec);
      }
      return [...prev, sec];
    });
  };

  const toggleGrammarComprehensiveSection = (sec: GrammarComprehensiveSectionType) => {
    setGrammarCompSections(prev => {
      if (prev.includes(sec)) {
        if (prev.length <= 1) return prev;
        return prev.filter(item => item !== sec);
      }
      return [...prev, sec];
    });
  };

  const currentScopeHasItems = isVocabTab
    ? targetWords.length > 0
    : targetGrammarItems.length > 0;

  const handleDownloadPdf = async () => {
    if (!currentScopeHasItems || isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    setPdfError(null);
    setPdfProgress(null);
    cancelRequestedRef.current = false;

    try {
      if (isVocabTab) {
        if (exportMode === 'wordbook') {
          const opts: WordbookPdfOptions = {
            title: scopeTitle,
            dataset: activeVocabDataset,
            layout: layoutMode,
            density,
            redSheetMode,
            showWordNumber,
            showCheckboxes,
            showPhonetics: !isIdiomTab && !isSyntaxTab && showPhonetics,
            showPosTag,
            showMeanings,
            maxMeanings,
            showExampleEn,
            showExampleJp,
            showMemoryTip,
            showGrammarNote,
            showVerbConjugation: !isIdiomTab && !isSyntaxTab && showVerbConjugation,
            showDerivatives: !isIdiomTab && !isSyntaxTab && showDerivatives,
            showIdioms: !isIdiomTab && !isSyntaxTab && showIdioms,
            showSynAnt: (isIdiomTab || isSyntaxTab) && showSynAnt,
          };
          await generateWordbookPdf(targetWords, opts, {
            onProgress: (current, total, stage) => setPdfProgress({ current, total, stage }),
            isCancelled: () => cancelRequestedRef.current,
          });
        } else {
          const opts: QuizPdfOptions = {
            title: `${scopeTitle} 小テスト`,
            dataset: activeVocabDataset,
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
          await generateQuizPdf(targetWords, vocabAll, opts, {
            onProgress: (current, total, stage) => setPdfProgress({ current, total, stage }),
            isCancelled: () => cancelRequestedRef.current,
          });
        }
      } else {
        if (exportMode === 'wordbook') {
          const opts: GrammarListPdfOptions = {
            title: grammarScopeTitle,
            layout: grammarLayoutMode,
            density,
            redSheetMode: grammarRedSheetMode,
            showNumber: grammarShowNumber,
            showCheckboxes: grammarShowCheckboxes,
            showTopicTag: grammarShowTopicTag,
            showMeaning: grammarShowMeaning,
            showSyntax: grammarShowSyntax,
            showNote: grammarShowNote,
          };
          await generateGrammarListPdf(targetGrammarItems, opts, {
            onProgress: (current, total, stage) => setPdfProgress({ current, total, stage }),
            isCancelled: () => cancelRequestedRef.current,
          });
        } else {
          const opts: GrammarQuizPdfOptions = {
            title: `${grammarScopeTitle} 小テスト`,
            format: grammarQuizFormat,
            questionCount: effectiveGrammarQuizCount,
            shuffleQuestions: grammarShuffle,
            density,
            showNameHeader: grammarShowNameHeader,
            showSentenceNumbers: grammarShowSentenceNumbers,
            clozeShowJpHint: grammarClozeShowJpHint,
            clozeShowInitialHint: grammarClozeShowInitialHint,
            clozeShowWordBank: grammarClozeShowWordBank,
            comprehensiveSections: grammarCompSections,
            includeAnswerPage: grammarIncludeAnswerPage,
            answerRedSheet: grammarAnswerRedSheet,
            answerIncludeNotes: grammarAnswerIncludeNotes,
          };
          await generateGrammarQuizPdf(targetGrammarItems, fallbackGrammarItems, opts, {
            onProgress: (current, total, stage) => setPdfProgress({ current, total, stage }),
            isCancelled: () => cancelRequestedRef.current,
          });
        }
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
      const filename = isVocabTab
        ? exportMode === 'wordbook'
          ? `leapest_${isSyntaxTab ? 'syntax' : isIdiomTab ? 'idioms' : 'wordbook'}_${stamp}.pdf`
          : `leapest_${isSyntaxTab ? 'syntax_quiz' : isIdiomTab ? 'idioms_quiz' : 'quiz'}_${stamp}.pdf`
        : exportMode === 'wordbook'
        ? `leapest_grammar_list_${stamp}.pdf`
        : `leapest_grammar_quiz_${stamp}.pdf`;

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
  const sampleGrammar = targetGrammarItems[0] || null;

  const previewModalMode: 'wordbook' | 'quiz' | 'grammar_list' | 'grammar_quiz' = isVocabTab
    ? exportMode
    : exportMode === 'wordbook'
    ? 'grammar_list'
    : 'grammar_quiz';

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-2.5 sm:p-4 bg-black/55 backdrop-blur-sm animate-backdrop-fade"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-5xl max-h-[93vh] bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-[#241738] dark:text-white animate-modal-enter"
        onClick={e => e.stopPropagation()}
      >
        {/* Header with Separate Dataset Tabs (英単語 vs 論表例文データ) + Document Sub-Mode */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-purple-100 dark:border-purple-900/50 space-y-3 shrink-0 bg-[#FAF7FF]/85 dark:bg-[#150E24]/95">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-purple-600 text-white shadow-xs shrink-0">
                <Download className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold truncate">
                  高速 PDF作成 · リスト & 小テストジェネレーター
                </h2>
                <p className="text-[11px] text-[#5D4B7A] dark:text-purple-300/75 truncate">
                  英単語・英熟語・英語構文・論表例文データを切り替えて、PDFリスト・小テストを即座に作成
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer shrink-0"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Separate Dataset Tab Row + Output Type Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Top-Level Dataset Tabs: 英単語 / 英熟語 / 英語構文 / 論表例文 */}
            <div className="flex items-center flex-wrap p-1 rounded-xl bg-purple-100/90 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/70">
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => {
                  setDatasetTab('leap');
                  setSelectedPartId('part1');
                  setIsPreviewOpen(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                  datasetTab === 'leap'
                    ? 'bg-[#2D1F4B] dark:bg-purple-500 text-white shadow-xs'
                    : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-200/50 dark:hover:bg-purple-900/40'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>英単語</span>
              </button>
              {allIdioms.length > 0 && (
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => {
                    setDatasetTab('idioms');
                    setSelectedPartId('sec1');
                    setIsPreviewOpen(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    datasetTab === 'idioms'
                      ? 'bg-[#2D1F4B] dark:bg-purple-500 text-white shadow-xs'
                      : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-200/50 dark:hover:bg-purple-900/40'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>英熟語</span>
                </button>
              )}
              {allSyntaxItems.length > 0 && (
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => {
                    setDatasetTab('syntax');
                    setSelectedPartId('syn1');
                    setIsPreviewOpen(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    datasetTab === 'syntax'
                      ? 'bg-[#2D1F4B] dark:bg-purple-500 text-white shadow-xs'
                      : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-200/50 dark:hover:bg-purple-900/40'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>英語構文</span>
                </button>
              )}
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => {
                  setDatasetTab('grammar');
                  setIsPreviewOpen(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                  datasetTab === 'grammar'
                    ? 'bg-[#2D1F4B] dark:bg-purple-500 text-white shadow-xs'
                    : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-200/50 dark:hover:bg-purple-900/40'
                }`}
              >
                <BookOpenCheck className="w-3.5 h-3.5" />
                <span>論表例文</span>
              </button>
            </div>

            {/* Sub-Mode Tabs: List PDF vs Quiz PDF */}
            <div className="flex items-center p-1 rounded-xl bg-purple-100/90 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/70 ml-auto">
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => setExportMode('wordbook')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                  exportMode === 'wordbook'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-200/50 dark:hover:bg-purple-900/40'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>
                  {datasetTab === 'leap'
                    ? '単語帳PDF'
                    : datasetTab === 'idioms'
                    ? '英熟語帳PDF'
                    : datasetTab === 'syntax'
                    ? '構文帳PDF'
                    : '例文リストPDF'}
                </span>
              </button>
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => setExportMode('quiz')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                  exportMode === 'quiz'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-200/50 dark:hover:bg-purple-900/40'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>
                  {datasetTab === 'leap'
                    ? '単語小テストPDF'
                    : datasetTab === 'idioms'
                    ? '熟語小テストPDF'
                    : datasetTab === 'syntax'
                    ? '構文小テストPDF'
                    : '文法小テストPDF'}
                </span>
              </button>
            </div>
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

          {/* ==================== DATASET TAB 1 & 2: 英単語 / 英熟語 ==================== */}
          {isVocabTab && (
            <div key={`dataset-${datasetTab}`} className="space-y-5 animate-view-slide-in">
              {/* 1. Scope & 3-Stage Layout Density */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#211838]/60">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>1. 対象の{vocabLabel}範囲</span>
                    </label>
                    <span className="text-[11px] font-mono font-bold text-[#5D4B7A] dark:text-purple-300 tabular-nums">
                      対象 {targetWords.length}{vocabUnit}（例文あり {wordsWithExamplesCount}{vocabUnit}）
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(
                      [
                        { id: 'filtered', label: `表示中 (${vocabFiltered.length})` },
                        {
                          id: 'part',
                          label: isSyntaxTab
                            ? '章・テーマ別'
                            : isIdiomTab
                            ? 'セクション別'
                            : 'パート別',
                        },
                        { id: 'range', label: '番号指定' },
                        { id: 'custom_list', label: 'マイリスト' },
                        {
                          id: 'weak',
                          label: isSyntaxTab
                            ? '苦手構文'
                            : isIdiomTab
                            ? '苦手熟語'
                            : '苦手単語',
                        },
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={
                          isGeneratingPdf || (opt.id === 'custom_list' && vocabCustomLists.length === 0)
                        }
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
                        ...vocabParts.map(p => ({ id: p.id, label: p.name })),
                        { id: 'all', label: `全${vocabLabel} (${vocabAll.length})` },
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
                        max={vocabAll.length}
                        disabled={isGeneratingPdf}
                        value={rangeStartInput}
                        onChange={e => setRangeStartInput(e.target.value)}
                        className="w-24 px-3 py-1.5 rounded-xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-700 text-sm font-mono font-bold tabular-nums"
                      />
                      <span className="text-xs font-bold">〜</span>
                      <input
                        type="number"
                        min={1}
                        max={vocabAll.length}
                        disabled={isGeneratingPdf}
                        value={rangeEndInput}
                        onChange={e => setRangeEndInput(e.target.value)}
                        className="w-24 px-3 py-1.5 rounded-xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-700 text-sm font-mono font-bold tabular-nums"
                      />
                    </div>
                  )}

                  {scopeMode === 'custom_list' && vocabCustomLists.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {vocabCustomLists.map(list => (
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
                          {list.name} ({list.wordIds.length}{vocabUnit})
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3-Stage Layout Density Control */}
                <div className="lg:col-span-4 space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#211838]/60">
                  <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    <span>2. 文字サイズ・余白バランス</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'compact', label: 'コンパクト', sub: '文字小・密', Icon: Minimize2 },
                        { id: 'standard', label: '標準', sub: 'バランス', Icon: FileText },
                        { id: 'relaxed', label: 'ゆったり', sub: '文字大・広', Icon: Maximize2 },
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
                            density === d.id
                              ? 'text-purple-100'
                              : 'text-[#6D5B8A] dark:text-purple-300/70'
                          }`}
                        >
                          {d.sub}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* LEAP MODE A: WORDBOOK CUSTOMIZATION */}
              {exportMode === 'wordbook' ? (
                <div key="leap-wordbook" className="animate-view-slide-in space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                              <div className="text-[11px] font-extrabold leading-tight">
                                {rm.label}
                              </div>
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

                    <div className="space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                          4. 出力する内容・項目を自由に選択
                        </div>
                        {showMeanings && (
                          <div className="flex items-center gap-1 text-[10px]">
                            <span className="font-bold text-[#5D4B7A] dark:text-purple-300">
                              意味数:
                            </span>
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
                        {(isSyntaxTab
                          ? [
                              { checked: showWordNumber, toggle: () => setShowWordNumber(v => !v), label: '構文番号 (No.)' },
                              { checked: showCheckboxes, toggle: () => setShowCheckboxes(v => !v), label: '習得チェック欄' },
                              { checked: showMeanings, toggle: () => setShowMeanings(v => !v), label: '日本語の意味' },
                              { checked: showExampleEn, toggle: () => setShowExampleEn(v => !v), label: '英語の例文' },
                              { checked: showExampleJp, toggle: () => setShowExampleJp(v => !v), label: '例文の和訳' },
                              { checked: showSynAnt, toggle: () => setShowSynAnt(v => !v), label: '似た構文・対義構文' },
                              { checked: showMemoryTip, toggle: () => setShowMemoryTip(v => !v), label: '構造・覚え方' },
                              { checked: showGrammarNote, toggle: () => setShowGrammarNote(v => !v), label: '分類・入試ポイント' },
                            ]
                          : isIdiomTab
                          ? [
                              { checked: showWordNumber, toggle: () => setShowWordNumber(v => !v), label: '熟語番号 (No.)' },
                              { checked: showCheckboxes, toggle: () => setShowCheckboxes(v => !v), label: '習得チェック欄' },
                              { checked: showMeanings, toggle: () => setShowMeanings(v => !v), label: '日本語の意味' },
                              { checked: showExampleEn, toggle: () => setShowExampleEn(v => !v), label: '英語の例文' },
                              { checked: showExampleJp, toggle: () => setShowExampleJp(v => !v), label: '例文の和訳' },
                              { checked: showSynAnt, toggle: () => setShowSynAnt(v => !v), label: '類義・対義熟語' },
                              { checked: showMemoryTip, toggle: () => setShowMemoryTip(v => !v), label: 'イメージ・覚え方' },
                              { checked: showGrammarNote, toggle: () => setShowGrammarNote(v => !v), label: '語法・形のパターン' },
                            ]
                          : [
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
                            ]
                        ).map((opt, idx) => (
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

                  {/* Wordbook Live Sample */}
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

                    <div className="rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-slate-100 dark:bg-[#120D1D] p-3 sm:p-4 max-h-[210px] overflow-y-auto">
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
                            const phonetic = !isIdiomTab && !isSyntaxTab && showPhonetics ? getWordPhonetic(w) : '';
                            const insights = !isIdiomTab && !isSyntaxTab ? getWordInsights(w) : null;
                            const idiomIns = isIdiomTab ? getIdiomInsights(w) : null;
                            const syntaxIns = isSyntaxTab ? getSyntaxInsights(w) : null;
                            const conj = !isIdiomTab && !isSyntaxTab && showVerbConjugation ? getVerbConjugation(w) : null;
                            const firstEx = entries.find(e => e.exampleEn || e.exampleJp);
                            const highlightedExEn =
                              firstEx?.exampleEn
                                ? isSyntaxTab
                                  ? highlightSyntaxInExample(firstEx.exampleEn, w.word)
                                  : isIdiomTab
                                  ? highlightIdiomInExample(firstEx.exampleEn, w.word)
                                  : firstEx.exampleEn
                                : '';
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
                                          redSheetMode === 'all_meaning'
                                            ? 'text-[#e11d48] font-semibold'
                                            : 'text-gray-800'
                                        }`}
                                      >
                                        {entry.circledNum && (
                                          <span className="font-bold mr-1">{entry.circledNum}</span>
                                        )}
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
                                    {showExampleEn && highlightedExEn && (
                                      <div className="text-gray-800">
                                        {isIdiomTab || isSyntaxTab ? (
                                          <RichBoldText
                                            text={highlightedExEn}
                                            boldClassName="font-extrabold text-purple-800 bg-purple-100/80 px-0.5 rounded"
                                          />
                                        ) : (
                                          stripWordMarkup(highlightedExEn)
                                        )}
                                      </div>
                                    )}
                                    {showExampleJp && firstEx.exampleJp && (
                                      <div
                                        className={
                                          redSheetMode === 'all_meaning' ? 'text-[#e11d48]' : 'text-gray-600'
                                        }
                                      >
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
                                {isSyntaxTab && syntaxIns ? (
                                  <>
                                    {showSynAnt && syntaxIns.synonyms.length > 0 && (
                                      <div className="text-[10px] text-emerald-800">
                                        似た構文・言い換え:{' '}
                                        {syntaxIns.synonyms
                                          .slice(0, 3)
                                          .map(s => s.phrase)
                                          .join(' / ')}
                                      </div>
                                    )}
                                    {showSynAnt && syntaxIns.antonyms.length > 0 && (
                                      <div className="text-[10px] text-rose-800">
                                        対義・対比構文:{' '}
                                        {syntaxIns.antonyms
                                          .slice(0, 3)
                                          .map(a => a.phrase)
                                          .join(' / ')}
                                      </div>
                                    )}
                                    {showMemoryTip && syntaxIns.memoryTip && (
                                      <div className="text-[10px] text-gray-600">
                                        構造・覚え方: {syntaxIns.memoryTip}
                                      </div>
                                    )}
                                  </>
                                ) : isIdiomTab && idiomIns ? (
                                  <>
                                    {showSynAnt && idiomIns.synonyms.length > 0 && (
                                      <div className="text-[10px] text-emerald-800">
                                        言い換え・類義:{' '}
                                        {idiomIns.synonyms
                                          .slice(0, 3)
                                          .map(s => s.phrase)
                                          .join(' / ')}
                                      </div>
                                    )}
                                    {showSynAnt && idiomIns.antonyms.length > 0 && (
                                      <div className="text-[10px] text-rose-800">
                                        対義・対比:{' '}
                                        {idiomIns.antonyms
                                          .slice(0, 3)
                                          .map(a => a.phrase)
                                          .join(' / ')}
                                      </div>
                                    )}
                                    {showMemoryTip && idiomIns.memoryTip && (
                                      <div className="text-[10px] text-gray-600">
                                        イメージ: {idiomIns.memoryTip}
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  showMemoryTip &&
                                  insights?.memoryTip && (
                                    <div className="text-[10px] text-gray-600">
                                      覚え方: {insights.memoryTip}
                                    </div>
                                  )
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
                /* LEAP MODE B: MINI-QUIZ PDF GENERATOR */
                <div key="leap-quiz" className="animate-view-slide-in space-y-5">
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
                    <div className="space-y-3 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                      <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                        4. 問題設定 & 穴埋めヒント設定
                      </div>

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
                                ? stripWordMarkup(
                                    parseWordEntries(sampleWord)[0]?.meaningText || sampleWord.meaning
                                  )
                                : quizFormat === 'example_cloze_bank' ||
                                  quizFormat === 'example_cloze_write'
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
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== DATASET TAB 2: 論表例文データ ==================== */}
          {datasetTab === 'grammar' && (
            <div key="dataset-grammar" className="space-y-5 animate-view-slide-in">
              {/* 1. Grammar Scope & 3-Stage Layout Density */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#211838]/60">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>1. 対象の論表例文範囲</span>
                    </label>
                    <span className="text-[11px] font-mono font-bold text-[#5D4B7A] dark:text-purple-300 tabular-nums">
                      対象 {targetGrammarItems.length} 文 / 全 {fallbackGrammarItems.length} 文
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
                    {(
                      [
                        { id: 'filtered', label: `表示中 (${effectiveFilteredGrammar.length})` },
                        { id: 'all', label: `全例文 (${fallbackGrammarItems.length})` },
                        { id: 'topic', label: '文法項目別' },
                        { id: 'range', label: '番号指定' },
                        { id: 'weak', label: '未習得・苦手' },
                        { id: 'bookmarked', label: 'ブックマーク' },
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isGeneratingPdf}
                        onClick={() => setGrammarScopeMode(opt.id)}
                        className={`px-2 py-2 rounded-xl border text-[11px] font-bold transition cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                          grammarScopeMode === opt.id
                            ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                            : 'bg-white dark:bg-[#161024] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {grammarScopeMode === 'topic' && (
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <select
                        value={grammarTopicId}
                        onChange={e => setGrammarTopicId(e.target.value as GrammarTopicId)}
                        disabled={isGeneratingPdf}
                        className="w-full sm:w-auto px-3 py-2 rounded-xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-700 text-xs font-bold cursor-pointer"
                      >
                        {GRAMMAR_TOPICS.map(t => (
                          <option key={t.id} value={t.id}>
                            {t.label} (No.{t.rangeText})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {grammarScopeMode === 'range' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs font-bold">No.</span>
                      <input
                        type="number"
                        min={1}
                        max={maxGrammarId}
                        disabled={isGeneratingPdf}
                        value={grammarRangeStart}
                        onChange={e => setGrammarRangeStart(e.target.value)}
                        className="w-24 px-3 py-1.5 rounded-xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-700 text-sm font-mono font-bold tabular-nums"
                      />
                      <span className="text-xs font-bold">〜 No.</span>
                      <input
                        type="number"
                        min={1}
                        max={maxGrammarId}
                        disabled={isGeneratingPdf}
                        value={grammarRangeEnd}
                        onChange={e => setGrammarRangeEnd(e.target.value)}
                        className="w-24 px-3 py-1.5 rounded-xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-700 text-sm font-mono font-bold tabular-nums"
                      />
                    </div>
                  )}
                </div>

                {/* 3-Stage Layout Density Control */}
                <div className="lg:col-span-4 space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#211838]/60">
                  <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    <span>2. 文字サイズ・余白バランス</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'compact', label: 'コンパクト', sub: '文字小・密', Icon: Minimize2 },
                        { id: 'standard', label: '標準', sub: 'バランス', Icon: FileText },
                        { id: 'relaxed', label: 'ゆったり', sub: '文字大・広', Icon: Maximize2 },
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
                            density === d.id
                              ? 'text-purple-100'
                              : 'text-[#6D5B8A] dark:text-purple-300/70'
                          }`}
                        >
                          {d.sub}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* GRAMMAR MODE A: SENTENCE LIST PDF */}
              {exportMode === 'wordbook' ? (
                <div key="grammar-list" className="animate-view-slide-in space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Layout & Red-Sheet */}
                    <div className="space-y-3 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                      <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                        3. 列レイアウト & 赤シート連動
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isGeneratingPdf}
                          onClick={() => setGrammarLayoutMode('detailed_1col')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                            grammarLayoutMode === 'detailed_1col'
                              ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500'
                              : 'border-purple-200 dark:border-purple-800/60'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <FileText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                            <span>1列・標準版</span>
                          </div>
                          <p className="text-[10px] text-[#5D4B7A] dark:text-purple-300/75 mt-1">
                            英文・和訳・構文を読みやすく配置
                          </p>
                        </button>
                        <button
                          type="button"
                          disabled={isGeneratingPdf}
                          onClick={() => setGrammarLayoutMode('compact_2col')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                            grammarLayoutMode === 'compact_2col'
                              ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500'
                              : 'border-purple-200 dark:border-purple-800/60'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <Columns2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                            <span>2列・コンパクト</span>
                          </div>
                          <p className="text-[10px] text-[#5D4B7A] dark:text-purple-300/75 mt-1">
                            多くの例文を1枚に並べて確認
                          </p>
                        </button>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <div className="text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5">
                          <EyeOff className="w-3.5 h-3.5 text-rose-500" />
                          <span>赤シート対応 (赤字にする範囲)</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {(
                            [
                              { id: 'bold_markers', label: '**太字**箇所', sub: 'マーカー連動' },
                              { id: 'all_meaning', label: '和訳すべて', sub: '英→日練習用' },
                              { id: 'all_english', label: '英文すべて', sub: '日→英練習用' },
                              { id: 'off', label: '赤字なし', sub: '黒文字印刷' },
                            ] as const
                          ).map(rm => (
                            <button
                              key={rm.id}
                              type="button"
                              disabled={isGeneratingPdf}
                              onClick={() => setGrammarRedSheetMode(rm.id)}
                              className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                                grammarRedSheetMode === rm.id
                                  ? rm.id === 'off'
                                    ? 'bg-purple-600 border-purple-600 text-white'
                                    : 'bg-rose-600 border-rose-600 text-white shadow-xs'
                                  : 'bg-purple-50/40 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200'
                              }`}
                            >
                              <div className="text-[11px] font-extrabold leading-tight">
                                {rm.label}
                              </div>
                              <div
                                className={`text-[9px] mt-0.5 ${
                                  grammarRedSheetMode === rm.id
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

                    {/* Toggleable Grammar List Fields */}
                    <div className="space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                      <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                        4. 出力する項目を選択
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { checked: grammarShowNumber, toggle: () => setGrammarShowNumber(v => !v), label: '例文番号 (No.)' },
                          { checked: grammarShowTopicTag, toggle: () => setGrammarShowTopicTag(v => !v), label: '文法単元名' },
                          { checked: grammarShowCheckboxes, toggle: () => setGrammarShowCheckboxes(v => !v), label: '習得チェック欄' },
                          { checked: grammarShowMeaning, toggle: () => setGrammarShowMeaning(v => !v), label: '日本語訳' },
                          { checked: grammarShowSyntax, toggle: () => setGrammarShowSyntax(v => !v), label: '構文メモ' },
                          { checked: grammarShowNote, toggle: () => setGrammarShowNote(v => !v), label: '備考・補足' },
                        ].map((opt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={isGeneratingPdf}
                            onClick={opt.toggle}
                            className={`px-2.5 py-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-1 cursor-pointer transition ${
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

                  {/* Grammar List Sample Preview */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#241738] dark:text-white">
                        論表例文シート プレビュー（**太字**マーカーと赤シート連動イメージ）
                      </span>
                      <span className="font-mono text-[11px] text-[#5D4B7A] dark:text-purple-300">
                        {grammarLayoutMode === 'detailed_1col' ? '1列' : '2列'} /{' '}
                        {density === 'compact' ? 'コンパクト' : density === 'relaxed' ? 'ゆったり' : '標準'}
                      </span>
                    </div>

                    <div className="rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-slate-100 dark:bg-[#120D1D] p-3 sm:p-4 max-h-[210px] overflow-y-auto">
                      {targetGrammarItems.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-500">
                          選択された範囲に例文がありません。
                        </div>
                      ) : (
                        <div
                          className={
                            grammarLayoutMode === 'detailed_1col'
                              ? 'space-y-2 max-w-2xl mx-auto'
                              : 'grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-3xl mx-auto'
                          }
                        >
                          {targetGrammarItems
                            .slice(0, grammarLayoutMode === 'detailed_1col' ? 2 : 4)
                            .map(g => {
                              const topic = classifyGrammarTopic(g);
                              const enParts = splitByBackslash(g.exampleEn);
                              const jpParts = splitByBackslash(g.meaningJp);
                              return (
                                <div
                                  key={g.id}
                                  className="border border-gray-300 rounded-xl bg-white p-3 text-gray-900 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 text-[11px] font-mono text-gray-600">
                                      {grammarShowNumber && (
                                        <span className="font-bold text-purple-800">No.{g.id}</span>
                                      )}
                                      {grammarShowTopicTag && (
                                        <span>
                                          {grammarShowNumber ? '· ' : ''}
                                          {topic.shortLabel}
                                        </span>
                                      )}
                                    </div>
                                    {grammarShowCheckboxes && (
                                      <div className="flex items-center gap-1">
                                        <CheckSquare className="w-3.5 h-3.5 text-gray-400" />
                                        <CheckSquare className="w-3.5 h-3.5 text-gray-400" />
                                        <CheckSquare className="w-3.5 h-3.5 text-gray-400" />
                                      </div>
                                    )}
                                  </div>

                                  <div className="space-y-0.5">
                                    {enParts.map((part, pIdx) => (
                                      <div
                                        key={pIdx}
                                        className={`text-sm font-bold leading-snug ${
                                          grammarRedSheetMode === 'all_english'
                                            ? 'text-[#e11d48]'
                                            : 'text-gray-950'
                                        }`}
                                      >
                                        <RichBoldText
                                          text={part}
                                          boldClassName={
                                            grammarRedSheetMode === 'bold_markers' ||
                                            grammarRedSheetMode === 'all_english'
                                              ? 'font-black text-[#e11d48]'
                                              : 'font-black text-gray-950'
                                          }
                                        />
                                      </div>
                                    ))}
                                  </div>

                                  {grammarShowMeaning && (
                                    <div className="pt-1 border-t border-gray-200 space-y-0.5">
                                      {jpParts.map((part, pIdx) => (
                                        <div
                                          key={pIdx}
                                          className={`text-xs leading-snug ${
                                            grammarRedSheetMode === 'all_meaning'
                                              ? 'text-[#e11d48] font-semibold'
                                              : 'text-gray-700'
                                          }`}
                                        >
                                          <RichBoldText
                                            text={part}
                                            boldClassName={
                                              grammarRedSheetMode === 'bold_markers' ||
                                              grammarRedSheetMode === 'all_meaning'
                                                ? 'font-extrabold text-[#e11d48]'
                                                : 'font-extrabold text-gray-950'
                                            }
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {(grammarShowSyntax && g.syntax) || (grammarShowNote && g.note) ? (
                                    <div className="pt-1 border-t border-dashed border-gray-200 text-[10px] text-gray-600 space-y-0.5">
                                      {grammarShowSyntax && g.syntax && (
                                        <div>構文: {stripWordMarkup(g.syntax)}</div>
                                      )}
                                      {grammarShowNote && g.note && (
                                        <div>備考: {stripWordMarkup(g.note)}</div>
                                      )}
                                    </div>
                                  ) : null}
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* GRAMMAR MODE B: GRAMMAR MINI-QUIZ PDF GENERATOR */
                <div key="grammar-quiz" className="animate-view-slide-in space-y-5">
                  <div className="space-y-2.5 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                    <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>3. 文法小テストの出題形式を選択</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {GRAMMAR_QUIZ_FORMAT_CARDS.map(fmt => (
                        <button
                          key={fmt.id}
                          type="button"
                          disabled={isGeneratingPdf}
                          onClick={() => handleSelectGrammarQuizFormat(fmt.id)}
                          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                            grammarQuizFormat === fmt.id
                              ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                              : 'bg-purple-50/40 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 text-[#241738] dark:text-purple-100 hover:border-purple-400'
                          }`}
                        >
                          <div className="text-xs font-extrabold leading-tight">{fmt.label}</div>
                          <div
                            className={`text-[10px] mt-1 leading-snug ${
                              grammarQuizFormat === fmt.id
                                ? 'text-purple-100'
                                : 'text-[#5D4B7A] dark:text-purple-300/75'
                            }`}
                          >
                            {fmt.desc}
                          </div>
                        </button>
                      ))}
                    </div>

                    {grammarQuizFormat === 'grammar_comprehensive' && (
                      <div className="mt-2 p-3 rounded-xl bg-purple-50/80 dark:bg-[#23193A] border border-purple-200 dark:border-purple-700/70 space-y-2">
                        <div className="text-[11px] font-bold text-purple-800 dark:text-purple-200">
                          総合文法テストに組み合わせる形式（複数選択可）:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {GRAMMAR_COMPREHENSIVE_OPTIONS.map(sec => {
                            const active = grammarCompSections.includes(sec.id);
                            return (
                              <button
                                key={sec.id}
                                type="button"
                                onClick={() => toggleGrammarComprehensiveSection(sec.id)}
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
                    <div className="space-y-3 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                      <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                        4. 問題設定 & 空欄補充ヒント設定
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">
                            出題数 (最大 {targetGrammarItems.length}問)
                          </span>
                          <div className="flex items-center gap-1">
                            {[10, 15, 20, 30].map(cnt => (
                              <button
                                key={cnt}
                                type="button"
                                onClick={() => setGrammarQuizCount(cnt)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer ${
                                  grammarQuizCount === cnt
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
                              max={Math.max(1, targetGrammarItems.length)}
                              value={grammarQuizCount}
                              onChange={e =>
                                setGrammarQuizCount(Math.max(1, Number(e.target.value) || 1))
                              }
                              className="w-16 px-2 py-1 rounded-lg border border-purple-200 dark:border-purple-700 bg-purple-50 dark:bg-[#161024] text-xs font-mono font-bold text-center"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setGrammarShuffle(v => !v)}
                            className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                              grammarShuffle
                                ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-900 dark:text-purple-100'
                                : 'border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <Shuffle className="w-3.5 h-3.5" />
                              <span>ランダム出題</span>
                            </span>
                            <span>{grammarShuffle ? 'ON' : 'OFF'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setGrammarShowNameHeader(v => !v)}
                            className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                              grammarShowNameHeader
                                ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-900 dark:text-purple-100'
                                : 'border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300'
                            }`}
                          >
                            <span>クラス・氏名・得点欄</span>
                            <span>{grammarShowNameHeader ? 'ON' : 'OFF'}</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setGrammarShowSentenceNumbers(v => !v)}
                          className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#23193A] flex items-center justify-between text-xs font-semibold cursor-pointer"
                        >
                          <span>問題文に例文番号 (No.) を表示する</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              grammarShowSentenceNumbers
                                ? 'bg-purple-600 text-white'
                                : 'bg-purple-200/70 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300'
                            }`}
                          >
                            {grammarShowSentenceNumbers ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      </div>

                      {isGrammarClozeActive && (
                        <div className="pt-2 border-t border-purple-100 dark:border-purple-900/50 space-y-1.5">
                          <div className="text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>空欄補充テストのヒント設定</span>
                          </div>
                          {[
                            {
                              checked: grammarClozeShowJpHint,
                              toggle: () => setGrammarClozeShowJpHint(v => !v),
                              label: '日本文の和訳ヒントを表示する',
                            },
                            {
                              checked: grammarClozeShowInitialHint,
                              toggle: () => setGrammarClozeShowInitialHint(v => !v),
                              label: '空欄に頭文字・文字数ヒントを出す',
                            },
                            {
                              checked: grammarClozeShowWordBank,
                              toggle: () => setGrammarClozeShowWordBank(v => !v),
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

                    <div className="space-y-3 p-4 rounded-2xl border border-purple-200/85 dark:border-purple-800/60 bg-white dark:bg-[#181128]">
                      <div className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                        5. 解答用紙ページの出力・工夫
                      </div>

                      <button
                        type="button"
                        onClick={() => setGrammarIncludeAnswerPage(v => !v)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs font-bold cursor-pointer transition ${
                          grammarIncludeAnswerPage
                            ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-900 dark:text-purple-100'
                            : 'border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300'
                        }`}
                      >
                        <span>問題用紙と別の独立した解答用紙ページを出力</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            grammarIncludeAnswerPage
                              ? 'bg-purple-600 text-white'
                              : 'bg-purple-200/70 dark:bg-purple-900/60'
                          }`}
                        >
                          {grammarIncludeAnswerPage ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      {grammarIncludeAnswerPage && (
                        <div className="space-y-2 pl-2 border-l-2 border-purple-300 dark:border-purple-700">
                          <button
                            type="button"
                            onClick={() => setGrammarAnswerRedSheet(v => !v)}
                            className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#23193A] flex items-center justify-between text-xs font-semibold cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5">
                              <EyeOff className="w-3.5 h-3.5 text-rose-500" />
                              <span>解答ページを赤シート対応 (朱色) にする</span>
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                grammarAnswerRedSheet
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-purple-200/70 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300'
                              }`}
                            >
                              {grammarAnswerRedSheet ? 'ON' : 'OFF'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setGrammarAnswerIncludeNotes(v => !v)}
                            className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#23193A] flex items-center justify-between text-xs font-semibold cursor-pointer"
                          >
                            <span>解答ページに全文・和訳・構文解説をつける</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                grammarAnswerIncludeNotes
                                  ? 'bg-purple-600 text-white'
                                  : 'bg-purple-200/70 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300'
                              }`}
                            >
                              {grammarAnswerIncludeNotes ? 'ON' : 'OFF'}
                            </span>
                          </button>
                        </div>
                      )}

                      {sampleGrammar && (
                        <div className="pt-2 border-t border-purple-100 dark:border-purple-900/50 space-y-1.5">
                          <div className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300">
                            出題イメージ（先頭例文サンプル）:
                          </div>
                          <div className="p-3 rounded-xl border border-gray-300 bg-white text-gray-900 text-xs space-y-1">
                            <div className="font-bold text-gray-950">
                              Q1.{' '}
                              {grammarQuizFormat === 'grammar_en_to_jp'
                                ? stripWordMarkup(splitByBackslash(sampleGrammar.exampleEn)[0])
                                : stripWordMarkup(splitByBackslash(sampleGrammar.meaningJp)[0])}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-purple-100 dark:border-purple-900/50 bg-purple-50/50 dark:bg-[#161024] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-[#5D4B7A] dark:text-purple-300/80">
            {pdfProgress
              ? `${pdfProgress.stage || 'PDFを作成中'}... (${pdfProgress.current} / ${pdfProgress.total} ページ)`
              : isVocabTab
              ? exportMode === 'wordbook'
                ? `高精細テキストPDFとして ${targetWords.length}${vocabUnit} の${isSyntaxTab ? '英語構文帳' : isIdiomTab ? '英熟語帳' : '単語帳'}を直接保存します。`
                : `全 ${effectiveQuizCount}問の${isSyntaxTab ? '構文' : isIdiomTab ? '熟語' : '単語'}小テストPDF${includeAnswerPage ? '（独立解答ページ付き）' : ''}を直接保存します。`
              : exportMode === 'wordbook'
              ? `高精細テキストPDFとして ${targetGrammarItems.length}文 の論表例文リストを直接保存します。`
              : `全 ${effectiveGrammarQuizCount}問の文法小テストPDF${grammarIncludeAnswerPage ? '（独立解答ページ付き）' : ''}を直接保存します。`}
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
              disabled={!currentScopeHasItems || isGeneratingPdf}
              onClick={() => setIsPreviewOpen(true)}
              className="px-4 py-2.5 rounded-xl border border-purple-400 dark:border-purple-600 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/60 disabled:opacity-45 text-purple-800 dark:text-purple-100 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              <span>ページ割りプレビュー</span>
            </button>
            <button
              type="button"
              disabled={!currentScopeHasItems || isGeneratingPdf}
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
                    {isVocabTab
                      ? exportMode === 'wordbook'
                        ? `${isSyntaxTab ? '英語構文帳' : isIdiomTab ? '英熟語帳' : '単語帳'}PDFをダウンロード (${targetWords.length}${vocabUnit})`
                        : `${isSyntaxTab ? '構文' : isIdiomTab ? '熟語' : ''}小テストPDFをダウンロード (${effectiveQuizCount}問)`
                      : exportMode === 'wordbook'
                      ? `論表リストPDFをダウンロード (${targetGrammarItems.length}文)`
                      : `文法テストPDFをダウンロード (${effectiveGrammarQuizCount}問)`}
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
        mode={previewModalMode}
        title={
          isVocabTab
            ? exportMode === 'wordbook'
              ? scopeTitle
              : `${scopeTitle} 小テスト`
            : exportMode === 'wordbook'
            ? grammarScopeTitle
            : `${grammarScopeTitle} 小テスト`
        }
        pages={previewPages}
        isBuilding={isBuildingPreview}
        isExporting={isGeneratingPdf}
        exportProgress={pdfProgress}
        itemSummaryLabel={
          isVocabTab
            ? exportMode === 'wordbook'
              ? `${targetWords.length}${vocabUnit}`
              : `${effectiveQuizCount}問`
            : exportMode === 'wordbook'
            ? `${targetGrammarItems.length}文`
            : `${effectiveGrammarQuizCount}問`
        }
        answerStartPageIndex={previewAnswerStartIdx}
        density={density}
        onChangeDensity={setDensity}
        wordbookLayout={isVocabTab ? layoutMode : grammarLayoutMode}
        onChangeWordbookLayout={isVocabTab ? setLayoutMode : setGrammarLayoutMode}
        wordbookRedSheetMode={redSheetMode}
        onChangeWordbookRedSheetMode={setRedSheetMode}
        grammarRedSheetMode={grammarRedSheetMode}
        onChangeGrammarRedSheetMode={setGrammarRedSheetMode}
        quizIncludeAnswerPage={
          isVocabTab ? includeAnswerPage : grammarIncludeAnswerPage
        }
        onToggleQuizIncludeAnswerPage={() =>
          isVocabTab
            ? setIncludeAnswerPage(v => !v)
            : setGrammarIncludeAnswerPage(v => !v)
        }
        quizAnswerRedSheet={isVocabTab ? answerRedSheet : grammarAnswerRedSheet}
        onToggleQuizAnswerRedSheet={() =>
          isVocabTab
            ? setAnswerRedSheet(v => !v)
            : setGrammarAnswerRedSheet(v => !v)
        }
        onReshuffleQuiz={() => setQuizSeedVersion(v => v + 1)}
        onDownloadPdf={handleDownloadFromPreview}
      />
    </div>,
    document.body
  );
};
