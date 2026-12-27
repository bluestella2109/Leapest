import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  Gamepad2,
  Highlighter,
  Languages,
  Link2,
  List,
  Menu,
  Moon,
  Pause,
  Pencil,
  Play,
  Repeat,
  RotateCcw,
  Scissors,
  ScrollText,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Sun,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { StudyDataset, ThemeMode, WordItem, WordStatus } from '../types';
import {
  BuiltInLessonProgress,
  SvocmRole,
  SvocmSegment,
  TextbookLesson,
  TextbookNewWord,
  TextbookReaderPrefs,
  autoBuildSlashSentence,
  exportLessonAsJson,
  loadActiveLessonId,
  loadBuiltInProgressMap,
  loadTextbookLessons,
  loadTextbookPrefs,
  parseImportedJsonLessons,
  saveActiveLessonId,
  saveBuiltInProgressMap,
  saveTextbookLessons,
  saveTextbookPrefs,
} from '../utils/textbookStorage';
import { MicSpeechCheckButton } from './MicSpeechCheckButton';
import {
  BUILT_IN_TEXTBOOK_LESSONS,
  BuiltInTextbookLesson,
  isBuiltInLessonId,
} from '../data/textbookLessons';
import {
  MatchedPhraseSpan,
  SentenceToken,
  buildTextbookDeckIndex,
  matchSentence,
} from '../utils/textbookMatcher';
import {
  estimateShadowingPauseMs,
  getSpeechSpeedRate,
  speakJapanese,
  speakWord,
  stopSpeech,
} from '../utils/audio';
import { getWordPhonetic } from '../utils/phonetics';
import { parseWordEntries, stripWordMarkup } from '../utils/wordFormat';
import {
  getMasteredWords,
  getVagueWords,
  getWordBookmarks,
  setWordStatus,
  toggleWordBookmark,
} from '../utils/wordbook';
import { ListeningSpeedToggle } from './ListeningSpeedToggle';
import { TextbookImportModal } from './TextbookImportModal';
import { TextbookQuestPanel } from './TextbookQuestPanel';
import {
  InkToolMode,
  PlainTextInkCanvas,
  PlainTextInkToolbar,
  useLessonInkStrokes,
} from './PlainTextInkOverlay';

interface TextbookReaderScreenProps {
  words: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onOpenMenu: () => void;
  onJumpToDeckItem: (dataset: StudyDataset, itemId: number) => void;
  onMasteryChanged: () => void;
}

type SelectedTokenRef =
  | {
      kind: 'token';
      sentenceId: string;
      tokenIndex: number;
      token: SentenceToken;
      idiomsInSentence: WordItem[];
      syntaxInSentence: WordItem[];
    }
  | {
      kind: 'phrase';
      sentenceId: string;
      phrase: MatchedPhraseSpan;
      idiomsInSentence: WordItem[];
      syntaxInSentence: WordItem[];
    };

interface FlattenedSentence {
  paragraphId: string;
  sentenceId: string;
  globalNumber: number;
  en: string;
  jp: string;
  slashEn?: string;
  note?: string;
  svocm?: SvocmSegment[];
  svocmPattern?: string;
  svocmNote?: string;
}

const SVOCM_STYLES: Record<
  SvocmRole,
  { badge: string; underline: string; roleText: string; textTint: string; label: string }
> = {
  S: {
    badge: 'bg-sky-600 text-white',
    underline: 'border-sky-500 dark:border-sky-400',
    roleText: 'text-sky-700 dark:text-sky-300',
    textTint: 'text-sky-950 dark:text-sky-100',
    label: '主語',
  },
  V: {
    badge: 'bg-rose-600 text-white',
    underline: 'border-rose-500 dark:border-rose-400',
    roleText: 'text-rose-700 dark:text-rose-300',
    textTint: 'text-rose-950 dark:text-rose-100',
    label: '述語',
  },
  O: {
    badge: 'bg-emerald-600 text-white',
    underline: 'border-emerald-500 dark:border-emerald-400',
    roleText: 'text-emerald-700 dark:text-emerald-300',
    textTint: 'text-emerald-950 dark:text-emerald-100',
    label: '目的語',
  },
  C: {
    badge: 'bg-amber-600 text-white',
    underline: 'border-amber-500 dark:border-amber-400',
    roleText: 'text-amber-700 dark:text-amber-300',
    textTint: 'text-amber-950 dark:text-amber-100',
    label: '補語',
  },
  M: {
    badge: 'bg-violet-500 text-white',
    underline: 'border-violet-400/90 dark:border-violet-400/75',
    roleText: 'text-violet-700 dark:text-violet-300',
    textTint: 'text-[#3F3166] dark:text-purple-100',
    label: '修飾語',
  },
  Conj: {
    badge: 'bg-slate-600 text-white',
    underline: 'border-slate-400 dark:border-slate-400/80 border-dashed',
    roleText: 'text-slate-600 dark:text-slate-300',
    textTint: 'text-slate-800 dark:text-slate-100',
    label: '接続詞',
  },
};

const PAGE_TAB_ORDER: Array<'detail' | 'plain' | 'summary' | 'quest'> = [
  'detail',
  'plain',
  'summary',
  'quest',
];

const FONT_SCALE_CLASS: Record<TextbookReaderPrefs['fontScale'], string> = {
  sm: 'text-[15px] sm:text-base leading-[2.05]',
  md: 'text-[17px] sm:text-[19px] leading-[2.2]',
  lg: 'text-[20px] sm:text-[23px] leading-[2.3]',
};

const DATASET_META: Record<StudyDataset, { label: string; shortLabel: string; buttonClass: string }> = {
  words: {
    label: '単語帳で開く',
    shortLabel: '単語',
    buttonClass:
      'bg-purple-700 hover:bg-purple-600 text-white border border-purple-500/40',
  },
  idioms: {
    label: '熟語帳で開く',
    shortLabel: '熟語',
    buttonClass:
      'bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-500/40',
  },
  syntax: {
    label: '構文帳で開く',
    shortLabel: '構文',
    buttonClass:
      'bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-500/40',
  },
};

function getPlainMeaning(item: WordItem): string {
  const entries = parseWordEntries(item);
  if (entries.length > 0) {
    return entries
      .slice(0, 2)
      .map(e => `${e.posTag ? `${e.posTag} ` : ''}${stripWordMarkup(e.meaningText)}`)
      .join(' / ');
  }
  return stripWordMarkup(item.meaning);
}

export const TextbookReaderScreen: React.FC<TextbookReaderScreenProps> = ({
  words,
  idioms = [],
  syntaxItems = [],
  theme,
  onToggleTheme,
  onBackToHome,
  onOpenMenu,
  onJumpToDeckItem,
  onMasteryChanged,
}) => {
  const [customLessons, setCustomLessons] = useState<TextbookLesson[]>(() =>
    loadTextbookLessons().filter(l => !isBuiltInLessonId(l.id))
  );
  const [builtInProgress, setBuiltInProgress] = useState<Record<string, BuiltInLessonProgress>>(
    () => loadBuiltInProgressMap()
  );
  const [activeLessonId, setActiveLessonId] = useState<string | null>(() => {
    const saved = loadActiveLessonId();
    const userList = loadTextbookLessons().filter(l => !isBuiltInLessonId(l.id));
    if (
      saved &&
      (BUILT_IN_TEXTBOOK_LESSONS.some(l => l.id === saved) || userList.some(l => l.id === saved))
    ) {
      return saved;
    }
    return BUILT_IN_TEXTBOOK_LESSONS[0]?.id ?? userList[0]?.id ?? null;
  });
  const [prefs, setPrefs] = useState<TextbookReaderPrefs>(() => loadTextbookPrefs());
  const [pageTab, setPageTab] = useState<'detail' | 'plain' | 'summary' | 'quest'>('detail');
  const [tabDirection, setTabDirection] = useState<'forward' | 'back'>('forward');
  const handleSelectPageTab = (next: 'detail' | 'plain' | 'summary' | 'quest') => {
    if (next === pageTab) return;
    setTabDirection(PAGE_TAB_ORDER.indexOf(next) >= PAGE_TAB_ORDER.indexOf(pageTab) ? 'forward' : 'back');
    if (next !== 'detail' && next !== 'plain') setSelectedRef(null);
    setPageTab(next);
  };
  const [isToolbarExpanded, setIsToolbarExpanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('leapest_textbook_toolbar_open_v1') === '1';
    } catch {
      return false;
    }
  });
  const [showPlainJp, setShowPlainJp] = useState(true);
  const [showSummaryJp, setShowSummaryJp] = useState(true);
  const [inkTool, setInkTool] = useState<InkToolMode>('select');
  const [inkColorId, setInkColorId] = useState<string>('amber');

  useEffect(() => {
    try {
      window.localStorage.setItem('leapest_textbook_toolbar_open_v1', isToolbarExpanded ? '1' : '0');
    } catch {}
  }, [isToolbarExpanded]);

  // Modals & drawers
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<TextbookLesson | null>(null);
  const [isLessonMenuOpen, setIsLessonMenuOpen] = useState(false);
  const [isVocabDrawerOpen, setIsVocabDrawerOpen] = useState(false);
  const [vocabTab, setVocabTab] = useState<'new' | 'words' | 'phrases'>('new');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Reading interaction state
  const [selectedRef, setSelectedRef] = useState<SelectedTokenRef | null>(null);
  const [revealedJpIds, setRevealedJpIds] = useState<Set<string>>(() => new Set());
  const [revealedClozeKeys, setRevealedClozeKeys] = useState<Set<string>>(() => new Set());

  // Listening state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isShadowPause, setIsShadowPause] = useState(false);
  const [activeSentenceId, setActiveSentenceId] = useState<string | null>(null);
  const playLoopTokenRef = useRef(0);
  const shadowTimerRef = useRef<number | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);
  const sentenceRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Sync mastery versions locally for crisp status button updates inside bottom sheet
  const [masteredMap, setMasteredMap] = useState<Record<StudyDataset, Set<number>>>(() => ({
    words: getMasteredWords('words'),
    idioms: getMasteredWords('idioms'),
    syntax: getMasteredWords('syntax'),
  }));
  const [vagueMap, setVagueMap] = useState<Record<StudyDataset, Set<number>>>(() => ({
    words: getVagueWords('words'),
    idioms: getVagueWords('idioms'),
    syntax: getVagueWords('syntax'),
  }));
  const [bookmarkMap, setBookmarkMap] = useState<Record<StudyDataset, Set<number>>>(() => ({
    words: getWordBookmarks('words'),
    idioms: getWordBookmarks('idioms'),
    syntax: getWordBookmarks('syntax'),
  }));

  const refreshDeckStatuses = useCallback((dataset: StudyDataset) => {
    setMasteredMap(prev => ({ ...prev, [dataset]: new Set(getMasteredWords(dataset)) }));
    setVagueMap(prev => ({ ...prev, [dataset]: new Set(getVagueWords(dataset)) }));
    setBookmarkMap(prev => ({ ...prev, [dataset]: new Set(getWordBookmarks(dataset)) }));
  }, []);

  // Merge built-in lessons (with saved markers/check progress) and user-added lessons
  const lessons = useMemo<TextbookLesson[]>(() => {
    const builtIns = BUILT_IN_TEXTBOOK_LESSONS.map(l => {
      const prog = builtInProgress[l.id];
      if (!prog) return l;
      return {
        ...l,
        customMarkers: prog.customMarkers ?? [],
        completedSentenceIds: prog.completedSentenceIds ?? [],
      };
    });
    return [...builtIns, ...customLessons];
  }, [builtInProgress, customLessons]);

  const builtInLessonGroups = useMemo(() => {
    const map = new Map<number, { lessonNumber: number; lessonTitle: string; sections: BuiltInTextbookLesson[] }>();
    for (const item of BUILT_IN_TEXTBOOK_LESSONS) {
      const existing = map.get(item.lessonNumber);
      if (existing) {
        existing.sections.push(item);
      } else {
        map.set(item.lessonNumber, {
          lessonNumber: item.lessonNumber,
          lessonTitle: item.lessonTitle,
          sections: [item],
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => a.lessonNumber - b.lessonNumber)
      .map(g => ({
        ...g,
        sections: [...g.sections].sort((a, b) => a.sectionNumber - b.sectionNumber),
      }));
  }, []);

  // Persist custom lessons, built-in progress, active lesson, and prefs
  useEffect(() => {
    saveTextbookLessons(customLessons);
  }, [customLessons]);

  useEffect(() => {
    saveBuiltInProgressMap(builtInProgress);
  }, [builtInProgress]);

  useEffect(() => {
    saveActiveLessonId(activeLessonId);
  }, [activeLessonId]);

  useEffect(() => {
    saveTextbookPrefs(prefs);
  }, [prefs]);

  // Stop speech when unmounting
  useEffect(() => {
    return () => {
      playLoopTokenRef.current += 1;
      if (shadowTimerRef.current) window.clearTimeout(shadowTimerRef.current);
      stopSpeech();
    };
  }, []);

  const activeLesson = useMemo(
    () => lessons.find(l => l.id === activeLessonId) ?? lessons[0] ?? null,
    [lessons, activeLessonId]
  );

  const activeBuiltInMeta = useMemo(
    () =>
      activeLesson
        ? BUILT_IN_TEXTBOOK_LESSONS.find(l => l.id === activeLesson.id) ?? null
        : null,
    [activeLesson]
  );

  // Per-lesson freehand pen & highlighter strokes for 白文・訳 page
  const {
    strokes: inkStrokes,
    updateStrokes: updateInkStrokes,
    undo: undoInkStroke,
    clearAll: clearInkStrokes,
  } = useLessonInkStrokes(activeLesson?.id ?? null);

  const siblingSections = useMemo(() => {
    if (!activeBuiltInMeta) return [];
    const group = builtInLessonGroups.find(g => g.lessonNumber === activeBuiltInMeta.lessonNumber);
    return group?.sections ?? [];
  }, [activeBuiltInMeta, builtInLessonGroups]);

  // Build deck lookup index once per dataset update
  const deckIndex = useMemo(
    () => buildTextbookDeckIndex(words, idioms, syntaxItems),
    [words, idioms, syntaxItems]
  );

  const customMarkersSet = useMemo(
    () => new Set((activeLesson?.customMarkers ?? []).map(m => m.toLowerCase())),
    [activeLesson?.customMarkers]
  );

  const completedSet = useMemo(
    () => new Set(activeLesson?.completedSentenceIds ?? []),
    [activeLesson?.completedSentenceIds]
  );

  // Flatten all sentences for sequential playback and progress calculation
  const flatSentences = useMemo<FlattenedSentence[]>(() => {
    if (!activeLesson) return [];
    const out: FlattenedSentence[] = [];
    let counter = 1;
    for (const p of activeLesson.paragraphs) {
      for (const s of p.sentences) {
        out.push({
          paragraphId: p.id,
          sentenceId: s.id,
          globalNumber: counter++,
          en: s.en,
          jp: s.jp,
          slashEn: s.slashEn,
          note: s.note,
          svocm: s.svocm,
          svocmPattern: s.svocmPattern,
          svocmNote: s.svocmNote,
        });
      }
    }
    return out;
  }, [activeLesson]);

  // Match tokens & contiguous multi-word phrases for every sentence in the active lesson
  const matchedBySentence = useMemo(() => {
    const map = new Map<string, ReturnType<typeof matchSentence>>();
    if (!activeLesson) return map;
    const keyPhrases = activeBuiltInMeta?.keyPhrases ?? [];
    for (const s of flatSentences) {
      map.set(
        s.sentenceId,
        matchSentence(s.en, activeLesson.newWords, customMarkersSet, deckIndex, keyPhrases)
      );
    }
    return map;
  }, [activeLesson, activeBuiltInMeta, flatSentences, customMarkersSet, deckIndex]);

  // Collect all unique new words, matched words, and matched idioms/syntax for the vocab drawer
  const vocabSummary = useMemo(() => {
    const newList: Array<{
      key: string;
      word: string;
      entry?: TextbookNewWord;
      wordMatch?: WordItem;
      isCustom?: boolean;
    }> = [];
    const seenNew = new Set<string>();

    if (activeLesson) {
      for (const nw of activeLesson.newWords) {
        const key = nw.word.toLowerCase();
        if (seenNew.has(key)) continue;
        seenNew.add(key);
        const directMatch =
          deckIndex.wordMap.get(key) ||
          deckIndex.wordMap.get(key.replace(/[^a-z'-]/g, ''));
        newList.push({ key, word: nw.word, entry: nw, wordMatch: directMatch });
      }
      for (const cm of activeLesson.customMarkers) {
        const key = cm.toLowerCase();
        if (seenNew.has(key)) continue;
        seenNew.add(key);
        newList.push({
          key,
          word: cm,
          wordMatch: deckIndex.wordMap.get(key),
          isCustom: true,
        });
      }
    }

    const matchedWordsMap = new Map<number, WordItem>();
    const matchedPhrasesMap = new Map<string, { dataset: 'idioms' | 'syntax'; item: WordItem }>();

    matchedBySentence.forEach(data => {
      for (const t of data.tokens) {
        if (t.wordMatch) {
          matchedWordsMap.set(t.wordMatch.item.id, t.wordMatch.item);
        }
      }
      for (const item of data.idiomsInSentence) {
        matchedPhrasesMap.set(`idioms_${item.id}`, { dataset: 'idioms', item });
      }
      for (const item of data.syntaxInSentence) {
        matchedPhrasesMap.set(`syntax_${item.id}`, { dataset: 'syntax', item });
      }
    });

    return {
      newList,
      matchedWords: Array.from(matchedWordsMap.values()).sort((a, b) => a.id - b.id),
      matchedPhrases: Array.from(matchedPhrasesMap.values()).sort((a, b) =>
        a.dataset === b.dataset ? a.item.id - b.item.id : a.dataset === 'idioms' ? -1 : 1
      ),
    };
  }, [activeLesson, deckIndex, matchedBySentence]);

  const stopPlayback = useCallback(() => {
    playLoopTokenRef.current += 1;
    if (shadowTimerRef.current) {
      window.clearTimeout(shadowTimerRef.current);
      shadowTimerRef.current = null;
    }
    setIsPlaying(false);
    setIsShadowPause(false);
    stopSpeech();
  }, []);

  const scrollToSentence = useCallback((sentenceId: string) => {
    const el = sentenceRefs.current[sentenceId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  const playFromSentenceIndex = useCallback(
    (startIndex: number, singleOnly = false) => {
      if (flatSentences.length === 0) return;
      stopPlayback();

      const token = playLoopTokenRef.current;
      setIsPlaying(true);

      const step = (idx: number) => {
        if (playLoopTokenRef.current !== token) return;
        const target = flatSentences[idx];
        if (!target) {
          setIsPlaying(false);
          setIsShadowPause(false);
          return;
        }

        setActiveSentenceId(target.sentenceId);
        setIsShadowPause(false);
        scrollToSentence(target.sentenceId);

        const afterSpeech = () => {
          if (playLoopTokenRef.current !== token) return;

          const proceedNext = () => {
            if (playLoopTokenRef.current !== token) return;
            if (prefs.repeatOne) {
              step(idx);
              return;
            }
            if (singleOnly) {
              setIsPlaying(false);
              setIsShadowPause(false);
              return;
            }
            if (idx + 1 < flatSentences.length) {
              step(idx + 1);
            } else {
              setIsPlaying(false);
              setIsShadowPause(false);
            }
          };

          if (prefs.shadowingMode) {
            setIsShadowPause(true);
            const waitMs = estimateShadowingPauseMs(target.en, getSpeechSpeedRate());
            shadowTimerRef.current = window.setTimeout(() => {
              setIsShadowPause(false);
              proceedNext();
            }, waitMs);
          } else {
            shadowTimerRef.current = window.setTimeout(proceedNext, 260);
          }
        };

        speakWord(target.en, () => {
          if (playLoopTokenRef.current !== token) return;
          if (prefs.speakJpAfterEn && target.jp.trim()) {
            shadowTimerRef.current = window.setTimeout(() => {
              if (playLoopTokenRef.current !== token) return;
              speakJapanese(target.jp, afterSpeech, false);
            }, 220);
          } else {
            afterSpeech();
          }
        });
      };

      step(Math.max(0, Math.min(startIndex, flatSentences.length - 1)));
    },
    [flatSentences, prefs.repeatOne, prefs.shadowingMode, prefs.speakJpAfterEn, scrollToSentence, stopPlayback]
  );

  const handleToggleFullPlay = () => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    const idx = activeSentenceId
      ? flatSentences.findIndex(s => s.sentenceId === activeSentenceId)
      : 0;
    playFromSentenceIndex(idx >= 0 ? idx : 0, false);
  };

  const handleSaveLesson = (lesson: TextbookLesson) => {
    if (isBuiltInLessonId(lesson.id)) return;
    setCustomLessons(prev => {
      const exists = prev.some(l => l.id === lesson.id);
      if (exists) {
        return prev.map(l => (l.id === lesson.id ? lesson : l));
      }
      return [lesson, ...prev];
    });
    setActiveLessonId(lesson.id);
    setSelectedRef(null);
    setRevealedJpIds(new Set());
    setRevealedClozeKeys(new Set());
    setEditingLesson(null);
  };

  const handleImportLessons = (imported: TextbookLesson[]) => {
    if (imported.length === 0) return;
    setCustomLessons(prev => [...imported, ...prev]);
    setActiveLessonId(imported[0].id);
    setSelectedRef(null);
    setRevealedJpIds(new Set());
    setRevealedClozeKeys(new Set());
  };

  const handleQuickFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.json')) {
      try {
        const text = await file.text();
        const imported = parseImportedJsonLessons(text);
        if (imported.length > 0) {
          handleImportLessons(imported);
          return;
        }
      } catch {}
    }
    // Fall back to opening the import modal so user can paste/review
    setEditingLesson(null);
    setIsImportOpen(true);
  };

  const handleDeleteLesson = (id: string) => {
    if (isBuiltInLessonId(id)) return;
    stopPlayback();
    setCustomLessons(prev => {
      const next = prev.filter(l => l.id !== id);
      if (activeLessonId === id) {
        setActiveLessonId(BUILT_IN_TEXTBOOK_LESSONS[0]?.id ?? next[0]?.id ?? null);
      }
      return next;
    });
    setSelectedRef(null);
    setConfirmDeleteId(null);
    setIsLessonMenuOpen(false);
  };

  const handleToggleCustomMarker = (wordLower: string) => {
    if (!activeLesson || !wordLower) return;
    const key = wordLower.toLowerCase();
    if (isBuiltInLessonId(activeLesson.id)) {
      setBuiltInProgress(prev => {
        const cur = prev[activeLesson.id] ?? { customMarkers: [], completedSentenceIds: [] };
        const exists = cur.customMarkers.includes(key);
        const nextMarkers = exists
          ? cur.customMarkers.filter(m => m !== key)
          : [...cur.customMarkers, key];
        return { ...prev, [activeLesson.id]: { ...cur, customMarkers: nextMarkers } };
      });
      return;
    }
    setCustomLessons(prev =>
      prev.map(l => {
        if (l.id !== activeLesson.id) return l;
        const exists = l.customMarkers.includes(key);
        const nextMarkers = exists
          ? l.customMarkers.filter(m => m !== key)
          : [...l.customMarkers, key];
        return { ...l, customMarkers: nextMarkers, updatedAt: Date.now() };
      })
    );
  };

  const handleToggleSentenceComplete = (sentenceId: string) => {
    if (!activeLesson) return;
    if (isBuiltInLessonId(activeLesson.id)) {
      setBuiltInProgress(prev => {
        const cur = prev[activeLesson.id] ?? { customMarkers: [], completedSentenceIds: [] };
        const set = new Set(cur.completedSentenceIds);
        if (set.has(sentenceId)) set.delete(sentenceId);
        else set.add(sentenceId);
        return { ...prev, [activeLesson.id]: { ...cur, completedSentenceIds: Array.from(set) } };
      });
      return;
    }
    setCustomLessons(prev =>
      prev.map(l => {
        if (l.id !== activeLesson.id) return l;
        const set = new Set(l.completedSentenceIds);
        if (set.has(sentenceId)) set.delete(sentenceId);
        else set.add(sentenceId);
        return { ...l, completedSentenceIds: Array.from(set), updatedAt: Date.now() };
      })
    );
  };

  const handleTapWord = (sentenceId: string, tokenIndex: number) => {
    const matched = matchedBySentence.get(sentenceId);
    if (!matched) return;
    const token = matched.tokens[tokenIndex];
    if (!token || !token.isWord) return;

    // If cloze mode is active and the word is still hidden, first tap reveals it and opens detail
    const clozeKey = `${sentenceId}_${tokenIndex}`;
    if (pageTab === 'detail' && prefs.clozeMode && token.isNewWord && !revealedClozeKeys.has(clozeKey)) {
      setRevealedClozeKeys(prev => {
        const next = new Set(prev);
        next.add(clozeKey);
        return next;
      });
    }

    setActiveSentenceId(sentenceId);
    setSelectedRef({
      kind: 'token',
      sentenceId,
      tokenIndex,
      token,
      idiomsInSentence: matched.idiomsInSentence,
      syntaxInSentence: matched.syntaxInSentence,
    });
  };

  const handleTapPhrase = (sentenceId: string, phrase: MatchedPhraseSpan) => {
    const matched = matchedBySentence.get(sentenceId);
    if (!matched) return;

    // Reveal any cloze-hidden tokens inside this phrase when in detail mode
    if (pageTab === 'detail' && prefs.clozeMode) {
      setRevealedClozeKeys(prev => {
        const next = new Set(prev);
        for (let t = phrase.startTokenIndex; t <= phrase.endTokenIndex; t++) {
          next.add(`${sentenceId}_${t}`);
        }
        return next;
      });
    }

    setActiveSentenceId(sentenceId);
    setSelectedRef({
      kind: 'phrase',
      sentenceId,
      phrase,
      idiomsInSentence: matched.idiomsInSentence,
      syntaxInSentence: matched.syntaxInSentence,
    });
  };

  const handleStepSelectedWord = (dir: -1 | 1) => {
    if (!selectedRef) return;
    const matched = matchedBySentence.get(selectedRef.sentenceId);
    if (!matched) return;
    const wordTokens = matched.tokens
      .map((tok, i) => ({ tok, i }))
      .filter(({ tok }) => tok.isWord);
    const anchorIndex =
      selectedRef.kind === 'phrase'
        ? dir === 1
          ? selectedRef.phrase.endTokenIndex
          : selectedRef.phrase.startTokenIndex
        : selectedRef.tokenIndex;
    const curIdx = wordTokens.findIndex(w => w.i === anchorIndex);
    if (curIdx === -1) return;
    const nextPos = curIdx + dir;
    if (nextPos >= 0 && nextPos < wordTokens.length) {
      handleTapWord(selectedRef.sentenceId, wordTokens[nextPos].i);
    } else {
      // Cross sentence boundary
      const sIdx = flatSentences.findIndex(s => s.sentenceId === selectedRef.sentenceId);
      const nextS = flatSentences[sIdx + dir];
      if (!nextS) return;
      const nextMatched = matchedBySentence.get(nextS.sentenceId);
      if (!nextMatched) return;
      const nextWordTokens = nextMatched.tokens
        .map((tok, i) => ({ tok, i }))
        .filter(({ tok }) => tok.isWord);
      if (nextWordTokens.length === 0) return;
      const pick = dir === 1 ? nextWordTokens[0] : nextWordTokens[nextWordTokens.length - 1];
      scrollToSentence(nextS.sentenceId);
      handleTapWord(nextS.sentenceId, pick.i);
    }
  };

  const handleDeckStatusChange = (dataset: StudyDataset, id: number, status: WordStatus) => {
    setWordStatus(id, status, { incrementMissIfUnmemorized: false }, dataset);
    refreshDeckStatuses(dataset);
    onMasteryChanged();
  };

  const handleDeckBookmarkToggle = (dataset: StudyDataset, id: number) => {
    toggleWordBookmark(id, dataset);
    refreshDeckStatuses(dataset);
  };

  const getDeckStatus = (dataset: StudyDataset, id: number): WordStatus => {
    if (masteredMap[dataset].has(id)) return 'mastered';
    if (vagueMap[dataset].has(id)) return 'vague';
    return 'unmemorized';
  };

  const togglePref = <K extends keyof TextbookReaderPrefs>(key: K) => {
    setPrefs(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const cycleFontScale = () => {
    setPrefs(prev => ({
      ...prev,
      fontScale: prev.fontScale === 'sm' ? 'md' : prev.fontScale === 'md' ? 'lg' : 'sm',
    }));
  };

  // Re-evaluate live token/phrase flags (e.g., after toggling custom marker)
  const activeSelection = useMemo<SelectedTokenRef | null>(() => {
    if (!selectedRef) return null;
    const matched = matchedBySentence.get(selectedRef.sentenceId);
    if (!matched) return selectedRef;
    if (selectedRef.kind === 'phrase') {
      const livePhrase = matched.phraseSpans.find(p => p.id === selectedRef.phrase.id);
      return {
        ...selectedRef,
        phrase: livePhrase ?? selectedRef.phrase,
        idiomsInSentence: matched.idiomsInSentence,
        syntaxInSentence: matched.syntaxInSentence,
      };
    }
    const liveTok = matched.tokens[selectedRef.tokenIndex];
    if (!liveTok) return selectedRef;
    return {
      ...selectedRef,
      token: liveTok,
      idiomsInSentence: matched.idiomsInSentence,
      syntaxInSentence: matched.syntaxInSentence,
    };
  }, [selectedRef, matchedBySentence]);

  const progressPct =
    flatSentences.length > 0
      ? Math.round((completedSet.size / flatSentences.length) * 100)
      : 0;

  // Render sentence tokens with connected multi-word phrases grouped as a single clickable unit.
  // variant === 'detail' applies markers/deck links/slash/cloze; variant === 'plain' keeps paper spotless.
  const renderSentenceTokens = (s: FlattenedSentence, variant: 'detail' | 'plain' = 'detail') => {
    const matched = matchedBySentence.get(s.sentenceId);
    if (!matched) return s.en;

    const isPlain = variant === 'plain';
    const slashSource =
      !isPlain && prefs.showSlash ? s.slashEn || autoBuildSlashSentence(s.en) : '';
    const slashAfterWords = new Set<number>();
    if (!isPlain && prefs.showSlash && slashSource.includes('/')) {
      const chunks = slashSource.split('/').map(c => c.trim()).filter(Boolean);
      let cursor = 0;
      for (let ci = 0; ci < chunks.length - 1; ci++) {
        const chunkWords = chunks[ci].split(/\s+/).filter(Boolean);
        cursor += chunkWords.length;
        slashAfterWords.add(cursor - 1);
      }
    }

    const spanByStart = new Map<number, MatchedPhraseSpan>();
    for (const sp of matched.phraseSpans) {
      spanByStart.set(sp.startTokenIndex, sp);
    }

    const nodes: React.ReactNode[] = [];
    let wordCursor = 0;
    let tIdx = 0;

    while (tIdx < matched.tokens.length) {
      const phrase = spanByStart.get(tIdx);

      // Connected multi-word phrase rendered as ONE unbroken clickable element
      if (phrase) {
        const startRaw = matched.tokens[phrase.startTokenIndex]?.raw ?? '';
        const endRaw = matched.tokens[phrase.endTokenIndex]?.raw ?? '';
        const startMatch = startRaw.match(/^([^A-Za-z0-9]*)(.*)$/);
        const endMatch = endRaw.match(/^(.*?)([^A-Za-z0-9]*)$/);
        const prefix = startMatch ? startMatch[1] : '';
        const suffix = endMatch ? endMatch[2] : '';

        const innerParts: string[] = [];
        let endWordPos = wordCursor;
        for (let k = phrase.startTokenIndex; k <= phrase.endTokenIndex; k++) {
          const kt = matched.tokens[k];
          if (kt.isWord) endWordPos = wordCursor++;
          let piece = kt.raw;
          if (k === phrase.startTokenIndex && prefix) piece = piece.slice(prefix.length);
          if (k === phrase.endTokenIndex && suffix) piece = piece.slice(0, piece.length - suffix.length);
          innerParts.push(piece);
        }
        const phraseDisplay = innerParts.join('');
        const showSlashAfter = !isPlain && slashAfterWords.has(endWordPos);

        const isSelected =
          activeSelection?.kind === 'phrase' &&
          activeSelection.sentenceId === s.sentenceId &&
          activeSelection.phrase.id === phrase.id;

        const isClozeHidden =
          !isPlain &&
          prefs.clozeMode &&
          phrase.isNewWord &&
          Array.from(
            { length: phrase.endTokenIndex - phrase.startTokenIndex + 1 },
            (_, offset) => phrase.startTokenIndex + offset
          ).some(idx => matched.tokens[idx]?.isWord && !revealedClozeKeys.has(`${s.sentenceId}_${idx}`));

        let cls = 'rounded-[6px] px-[3px] -mx-[1px] transition-colors cursor-pointer select-text ';
        if (isSelected) {
          cls += 'bg-purple-600 text-white shadow-xs ring-2 ring-purple-300 dark:ring-purple-500/60 ';
        } else if (isPlain) {
          cls += 'hover:bg-purple-100/75 dark:hover:bg-purple-800/45 ';
        } else if (isClozeHidden) {
          cls += 'bg-[#1E1638] dark:bg-purple-200 text-transparent hover:opacity-85 select-none ';
        } else if (prefs.showMarkers && phrase.isNewWord) {
          cls +=
            'bg-amber-200/85 dark:bg-amber-500/35 text-[#1E1638] dark:text-amber-50 font-semibold hover:bg-amber-300/90 dark:hover:bg-amber-500/50 ';
        } else if (prefs.showDeckLinks && (phrase.kind === 'idiom' || phrase.kind === 'syntax' || phrase.kind === 'key_phrase')) {
          cls +=
            'bg-emerald-50/75 dark:bg-emerald-950/35 hover:bg-emerald-100/90 dark:hover:bg-emerald-900/50 underline decoration-emerald-600/80 dark:decoration-emerald-400/85 decoration-2 underline-offset-[5px] decoration-dashed ';
        } else {
          cls += 'hover:bg-purple-100/90 dark:hover:bg-purple-800/50 ';
        }

        nodes.push(
          <React.Fragment key={`p_${phrase.id}`}>
            {prefix}
            <span
              role="button"
              tabIndex={0}
              onClick={() => handleTapPhrase(s.sentenceId, phrase)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleTapPhrase(s.sentenceId, phrase);
                }
              }}
              className={cls}
            >
              {phraseDisplay}
            </span>
            {suffix}
            {showSlashAfter && (
              <span
                aria-hidden="true"
                className="mx-1.5 text-purple-500/75 dark:text-purple-400/80 font-mono font-bold select-none"
              >
                /
              </span>
            )}
          </React.Fragment>
        );

        tIdx = phrase.endTokenIndex + 1;
        continue;
      }

      const tok = matched.tokens[tIdx];
      if (!tok.isWord) {
        nodes.push(<React.Fragment key={tIdx}>{tok.raw}</React.Fragment>);
        tIdx++;
        continue;
      }

      const currentWordPos = wordCursor++;
      const showSlashAfter = !isPlain && slashAfterWords.has(currentWordPos);
      const isSelected =
        activeSelection?.kind === 'token' &&
        activeSelection.sentenceId === s.sentenceId &&
        activeSelection.tokenIndex === tIdx;
      const clozeKey = `${s.sentenceId}_${tIdx}`;
      const isClozeHidden =
        !isPlain && prefs.clozeMode && tok.isNewWord && !revealedClozeKeys.has(clozeKey);
      const hasPhraseLink = tok.idiomMatches.length > 0 || tok.syntaxMatches.length > 0;
      const hasWordLink = Boolean(tok.wordMatch);

      // Extract leading/trailing punctuation so highlight sits neatly on the word itself
      const m = tok.raw.match(/^([^A-Za-z0-9]*)([A-Za-z][A-Za-z'\-]*)([^A-Za-z0-9]*)$/);
      const prefix = m ? m[1] : '';
      const core = m ? m[2] : tok.raw;
      const suffix = m ? m[3] : '';

      let styleClass =
        'rounded-[5px] px-[2px] -mx-[1px] transition-colors cursor-pointer select-text ';
      if (isSelected) {
        styleClass +=
          'bg-purple-600 text-white shadow-xs ring-2 ring-purple-300 dark:ring-purple-500/60 ';
      } else if (isPlain) {
        styleClass += 'hover:bg-purple-100/75 dark:hover:bg-purple-800/45 ';
      } else if (isClozeHidden) {
        styleClass +=
          'bg-[#1E1638] dark:bg-purple-200 text-transparent hover:opacity-85 select-none ';
      } else if (prefs.showMarkers && tok.isNewWord) {
        styleClass +=
          'bg-amber-200/85 dark:bg-amber-500/35 text-[#1E1638] dark:text-amber-50 font-semibold hover:bg-amber-300/90 dark:hover:bg-amber-500/50 ';
      } else {
        styleClass +=
          'hover:bg-purple-100/90 dark:hover:bg-purple-800/50 ';
      }

      if (!isPlain && !isSelected && !isClozeHidden && prefs.showDeckLinks) {
        if (hasPhraseLink) {
          styleClass +=
            'underline decoration-emerald-600/80 dark:decoration-emerald-400/85 decoration-2 underline-offset-[5px] decoration-dashed ';
        } else if (hasWordLink && !tok.isNewWord) {
          styleClass +=
            'underline decoration-purple-400/75 dark:decoration-purple-400/60 decoration-1 underline-offset-[4px] decoration-dotted ';
        }
      }

      const clickIdx = tIdx;
      nodes.push(
        <React.Fragment key={tIdx}>
          {prefix}
          <span
            role="button"
            tabIndex={0}
            onClick={() => handleTapWord(s.sentenceId, clickIdx)}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleTapWord(s.sentenceId, clickIdx);
              }
            }}
            className={styleClass}
          >
            {core}
          </span>
          {suffix}
          {showSlashAfter && (
            <span
              aria-hidden="true"
              className="mx-1.5 text-purple-500/75 dark:text-purple-400/80 font-mono font-bold select-none"
            >
              /
            </span>
          )}
        </React.Fragment>
      );
      tIdx++;
    }

    return nodes;
  };

  return (
    <div className="min-h-screen warm-canvas-bg text-[#1E1638] dark:text-[#F4EFFF] flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-4xl mx-auto px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={onOpenMenu}
              className="lg:hidden w-9 h-9 rounded-xl bg-white/85 dark:bg-[#231B42]/85 border border-purple-200/70 dark:border-purple-400/20 flex items-center justify-center text-[#3A2D5C] dark:text-purple-100 hover:border-purple-400/60 transition cursor-pointer shrink-0"
              aria-label="メニューを開く"
              title="メニューを開く"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                onBackToHome();
              }}
              className="p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition cursor-pointer shrink-0"
              aria-label="ホームへ戻る"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="min-w-0 flex-1 relative">
              {activeLesson ? (
                <button
                  type="button"
                  onClick={() => setIsLessonMenuOpen(v => !v)}
                  className="flex items-center gap-1.5 max-w-full text-left px-2 py-1 rounded-xl hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-black leading-tight truncate">
                      {activeLesson.title}
                    </div>
                    {(activeLesson.unit || activeLesson.source) && (
                      <div className="text-[10px] sm:text-[11px] font-semibold text-[#645785] dark:text-purple-300/85 truncate">
                        {[activeLesson.unit, activeLesson.source].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                  <ChevronDown className="w-4 h-4 text-[#645785] dark:text-purple-300 shrink-0" />
                </button>
              ) : (
                <div className="px-1">
                  <div className="text-sm sm:text-base font-black leading-tight">教科書リーダー</div>
                  <div className="text-[10px] sm:text-[11px] font-semibold text-[#645785] dark:text-purple-300/85">
                    本文インポート・音声・単語帳連携
                  </div>
                </div>
              )}

              {/* Lesson switcher dropdown */}
              {isLessonMenuOpen && activeLesson && (
                <div className="absolute left-0 top-full mt-1.5 w-80 max-w-[88vw] rounded-2xl bg-white dark:bg-[#211A40] border border-purple-200 dark:border-purple-700/70 shadow-2xl p-2 z-40 space-y-1.5">
                  <div className="max-h-72 overflow-y-auto space-y-2">
                    {builtInLessonGroups.map(group => (
                      <div key={group.lessonNumber} className="space-y-0.5">
                        <div className="px-2.5 py-1 text-[10px] font-extrabold tracking-wider text-purple-800 dark:text-purple-200">
                          Lesson {group.lessonNumber}: {group.lessonTitle}
                        </div>
                        {group.sections.map(sec => {
                          const isCurrent = sec.id === activeLesson.id;
                          const doneCount = (builtInProgress[sec.id]?.completedSentenceIds ?? []).length;
                          const totalCount = sec.paragraphs.reduce(
                            (acc, p) => acc + p.sentences.length,
                            0
                          );
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => {
                                stopPlayback();
                                setActiveLessonId(sec.id);
                                setSelectedRef(null);
                                setIsLessonMenuOpen(false);
                              }}
                              className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                                isCurrent
                                  ? 'bg-purple-100/90 dark:bg-purple-900/55 text-purple-900 dark:text-white'
                                  : 'hover:bg-purple-50 dark:hover:bg-purple-900/30'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold truncate">
                                  Section {sec.sectionNumber}
                                </div>
                                <div className="text-[10px] text-[#6F628B] dark:text-purple-300/75 tabular-nums">
                                  新出語 {sec.newWords.length}語 · 読了 {doneCount}/{totalCount}
                                </div>
                              </div>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/45 text-amber-800 dark:text-amber-200 shrink-0">
                                収録
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}

                    {customLessons.length > 0 && (
                      <div className="space-y-0.5 pt-1 border-t border-purple-100 dark:border-purple-400/15">
                        <div className="px-2.5 py-1 text-[10px] font-extrabold tracking-wider text-[#6F628B] dark:text-purple-300/80">
                          追加した本文（{customLessons.length}）
                        </div>
                        {customLessons.map(lesson => {
                          const isCurrent = lesson.id === activeLesson.id;
                          return (
                            <div
                              key={lesson.id}
                              className={`flex items-center gap-1 rounded-xl px-2 py-1.5 transition ${
                                isCurrent
                                  ? 'bg-purple-100/90 dark:bg-purple-900/50 text-purple-900 dark:text-white'
                                  : 'hover:bg-purple-50 dark:hover:bg-purple-900/30'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  stopPlayback();
                                  setActiveLessonId(lesson.id);
                                  setSelectedRef(null);
                                  setIsLessonMenuOpen(false);
                                }}
                                className="flex-1 min-w-0 text-left cursor-pointer"
                              >
                                <div className="text-xs font-extrabold truncate">{lesson.title}</div>
                                {lesson.unit && (
                                  <div className="text-[10px] text-[#6F628B] dark:text-purple-300/75 truncate">
                                    {lesson.unit}
                                  </div>
                                )}
                              </button>
                              {confirmDeleteId === lesson.id ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLesson(lesson.id)}
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer shrink-0"
                                >
                                  削除確定
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(lesson.id)}
                                  className="p-1.5 rounded-lg text-[#8B78AA] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0"
                                  aria-label="レッスンを削除"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="pt-1.5 mt-1 border-t border-purple-200/70 dark:border-purple-400/18 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsLessonMenuOpen(false);
                        setEditingLesson(null);
                        setIsImportOpen(true);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>新規追加</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsLessonMenuOpen(false);
                        exportLessonAsJson(activeLesson);
                      }}
                      className="p-2 rounded-xl border border-purple-200 dark:border-purple-700 text-[#594E78] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                      title="JSONで書き出し"
                      aria-label="JSONで書き出し"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {activeLesson && (
              <>
                <button
                  type="button"
                  onClick={() => setIsVocabDrawerOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-100/90 dark:bg-amber-900/40 border border-amber-300/70 dark:border-amber-700/60 text-[11px] font-extrabold text-amber-900 dark:text-amber-100 hover:bg-amber-200/80 transition cursor-pointer whitespace-nowrap"
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">語彙リスト</span>
                  <span className="tabular-nums">{vocabSummary.newList.length}</span>
                </button>
                {!isBuiltInLessonId(activeLesson.id) && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLesson(activeLesson);
                      setIsImportOpen(true);
                    }}
                    className="p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition cursor-pointer"
                    aria-label="本文を編集"
                    title="本文を編集"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingLesson(null);
                setIsImportOpen(true);
              }}
              className="p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition cursor-pointer"
              aria-label="本文を追加"
              title="本文を追加"
            >
              <FilePlus2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl text-[#4D3B6C] dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition cursor-pointer"
              aria-label="テーマ切替"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Section switcher strip for multi-section built-in lessons */}
        {activeLesson && siblingSections.length > 1 && (
          <div className="border-t border-purple-200/50 dark:border-purple-800/40 bg-purple-50/75 dark:bg-[#171028]/80">
            <div className="max-w-4xl mx-auto px-3 sm:px-5 py-1.5 flex items-center gap-1.5 overflow-x-auto">
              <span className="text-[10px] font-extrabold text-[#645785] dark:text-purple-300 whitespace-nowrap mr-1">
                Lesson {activeBuiltInMeta?.lessonNumber}:
              </span>
              {siblingSections.map(sec => {
                const active = sec.id === activeLesson.id;
                const done = (builtInProgress[sec.id]?.completedSentenceIds ?? []).length;
                const total = sec.paragraphs.reduce((acc, p) => acc + p.sentences.length, 0);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      stopPlayback();
                      setActiveLessonId(sec.id);
                      setSelectedRef(null);
                      setRevealedJpIds(new Set());
                      setRevealedClozeKeys(new Set());
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-purple-700 text-white shadow-xs'
                        : 'bg-white/90 dark:bg-[#261F47] text-[#594E78] dark:text-purple-200 border border-purple-200/80 dark:border-purple-700/60 hover:bg-purple-100/70'
                    }`}
                  >
                    <span>Section {sec.sectionNumber}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        active ? 'text-purple-100' : 'text-[#8A76A8] dark:text-purple-300/80'
                      }`}
                    >
                      {done}/{total}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode Switcher Tabs: 詳細解説 / 白文・訳 / 要約 / クエスト */}
        {activeLesson && (
          <div className="border-t border-purple-200/50 dark:border-purple-800/40 bg-white/80 dark:bg-[#160F26]/85">
            <div className="max-w-4xl mx-auto px-3 sm:px-5 py-1.5 grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'detail', label: '詳細解説', icon: Highlighter },
                  { id: 'plain', label: '白文・訳', icon: FileText },
                  { id: 'summary', label: '要約', icon: ScrollText },
                  { id: 'quest', label: 'クエスト', icon: Gamepad2 },
                ] as const
              ).map(tab => {
                const Icon = tab.icon;
                const active = pageTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectPageTab(tab.id)}
                    className={`inline-flex items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] sm:text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-purple-700 text-white shadow-xs'
                        : 'text-[#594E78] dark:text-purple-200 hover:bg-purple-100/70 dark:hover:bg-purple-900/40'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsible Slim Listening & Study Controls Bar */}
        {activeLesson && pageTab !== 'quest' && (
          <div className="border-t border-purple-200/60 dark:border-purple-800/45 bg-white/75 dark:bg-[#1F183B]/80">
            <div className="max-w-4xl mx-auto px-3 sm:px-5 py-1.5 flex flex-col gap-2">
              {/* Compact Always-Visible Row */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={handleToggleFullPlay}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold shadow-xs transition cursor-pointer whitespace-nowrap shrink-0 ${
                      isPlaying
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-purple-700 hover:bg-purple-600 text-white'
                    }`}
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    <span>{isPlaying ? (isShadowPause ? '復唱中…' : '停止') : '全文再生'}</span>
                  </button>

                  {isPlaying && (
                    <button
                      type="button"
                      onClick={stopPlayback}
                      className="p-1.5 rounded-xl border border-purple-200 dark:border-purple-700 text-[#594E78] dark:text-purple-200 hover:bg-purple-100/60 cursor-pointer shrink-0"
                      aria-label="再生を完全停止"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </button>
                  )}

                  {pageTab === 'detail' && (
                    <button
                      type="button"
                      onClick={() => setIsToolbarExpanded(v => !v)}
                      aria-expanded={isToolbarExpanded}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                        isToolbarExpanded
                          ? 'bg-purple-100 dark:bg-purple-900/55 text-purple-900 dark:text-purple-100 border-purple-300 dark:border-purple-600'
                          : 'bg-white/90 dark:bg-[#141026] text-[#594E78] dark:text-purple-200 border-purple-200 dark:border-purple-700/70 hover:bg-purple-50 dark:hover:bg-purple-900/40'
                      }`}
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>ツール</span>
                      {isToolbarExpanded ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </div>

                <ListeningSpeedToggle compact />
              </div>

              {/* Expanded Tool Drawer (Detail View Only) */}
              {pageTab === 'detail' && isToolbarExpanded && (
                <div className="pt-2 pb-1 border-t border-purple-100 dark:border-purple-800/40 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => togglePref('shadowingMode')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                        prefs.shadowingMode
                          ? 'bg-sky-600 text-white border-sky-500'
                          : 'bg-white/90 dark:bg-[#141026] text-[#594E78] dark:text-purple-200 border-purple-200 dark:border-purple-700/70 hover:bg-purple-50 dark:hover:bg-purple-900/40'
                      }`}
                    >
                      シャドーイング
                    </button>

                    <button
                      type="button"
                      onClick={() => togglePref('repeatOne')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                        prefs.repeatOne
                          ? 'bg-indigo-600 text-white border-indigo-500'
                          : 'bg-white/90 dark:bg-[#141026] text-[#594E78] dark:text-purple-200 border-purple-200 dark:border-purple-700/70 hover:bg-purple-50 dark:hover:bg-purple-900/40'
                      }`}
                    >
                      <Repeat className="w-3 h-3" />
                      <span>1文リピート</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => togglePref('speakJpAfterEn')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                        prefs.speakJpAfterEn
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : 'bg-white/90 dark:bg-[#141026] text-[#594E78] dark:text-purple-200 border-purple-200 dark:border-purple-700/70 hover:bg-purple-50 dark:hover:bg-purple-900/40'
                      }`}
                    >
                      英→日
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => togglePref('showJp')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                          prefs.showJp
                            ? 'bg-purple-100 dark:bg-purple-900/50 text-purple-900 dark:text-purple-100 border-purple-300 dark:border-purple-600'
                            : 'bg-transparent text-[#645785] dark:text-purple-300/80 border-purple-200/70 dark:border-purple-400/18 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                        }`}
                      >
                        <Languages className="w-3 h-3" />
                        <span>日本語訳</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePref('showMarkers')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                          prefs.showMarkers
                            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100 border-amber-300 dark:border-amber-700'
                            : 'bg-transparent text-[#645785] dark:text-purple-300/80 border-purple-200/70 dark:border-purple-400/18 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                        }`}
                      >
                        <Highlighter className="w-3 h-3" />
                        <span>新出語</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePref('showDeckLinks')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                          prefs.showDeckLinks
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100 border-emerald-300 dark:border-emerald-700'
                            : 'bg-transparent text-[#645785] dark:text-purple-300/80 border-purple-200/70 dark:border-purple-400/18 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                        }`}
                      >
                        <Link2 className="w-3 h-3" />
                        <span>単語帳リンク</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePref('showSlash')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                          prefs.showSlash
                            ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-900 dark:text-indigo-100 border-indigo-300 dark:border-indigo-700'
                            : 'bg-transparent text-[#645785] dark:text-purple-300/80 border-purple-200/70 dark:border-purple-400/18 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                        }`}
                      >
                        <Scissors className="w-3 h-3" />
                        <span>スラッシュ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePref('showSvocm')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                          prefs.showSvocm
                            ? 'bg-sky-100 dark:bg-sky-900/55 text-sky-950 dark:text-sky-100 border-sky-300 dark:border-sky-600'
                            : 'bg-transparent text-[#645785] dark:text-purple-300/80 border-purple-200/70 dark:border-purple-400/18 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                        }`}
                        title="SVOCM文構造分析を表示"
                      >
                        <span className="font-mono font-black text-[10px]">S/V</span>
                        <span>SVOCM</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRevealedClozeKeys(new Set());
                          togglePref('clozeMode');
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                          prefs.clozeMode
                            ? 'bg-[#1E1638] dark:bg-purple-200 text-white dark:text-[#1F183B] border-[#1E1638] dark:border-purple-200'
                            : 'bg-transparent text-[#645785] dark:text-purple-300/80 border-purple-200/70 dark:border-purple-400/18 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                        }`}
                      >
                        {prefs.clozeMode ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        <span>穴埋め</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePref('focusMode')}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                          prefs.focusMode
                            ? 'bg-purple-100 dark:bg-purple-900/50 text-purple-900 dark:text-purple-100 border-purple-300 dark:border-purple-600'
                            : 'bg-transparent text-[#645785] dark:text-purple-300/80 border-purple-200/70 dark:border-purple-400/18 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                        }`}
                      >
                        1文集中
                      </button>

                      {prefs.clozeMode && revealedClozeKeys.size > 0 && (
                        <button
                          type="button"
                          onClick={() => setRevealedClozeKeys(new Set())}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>隠し直す</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={cycleFontScale}
                        className="px-2 py-1 rounded-lg text-[11px] font-extrabold border border-purple-200/60 dark:border-purple-400/16 text-[#594E78] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/30 cursor-pointer"
                        title="文字サイズ切替"
                      >
                        文字:{prefs.fontScale === 'sm' ? '小' : prefs.fontScale === 'md' ? '中' : '大'}
                      </button>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-[#645785] dark:text-purple-300 tabular-nums">
                        <span>読了 {completedSet.size}/{flatSentences.length}</span>
                        <span className="text-purple-700 dark:text-purple-200">{progressPct}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 max-w-4xl w-full mx-auto px-3 sm:px-5 py-5 sm:py-7 ${
          activeSelection ? 'pb-80 sm:pb-64' : 'pb-28 md:pb-16'
        }`}
      >
        {!activeLesson ? (
          <div className="max-w-xl mx-auto mt-6 sm:mt-12 rounded-3xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/60 dark:border-purple-400/16 shadow-lg p-6 sm:p-9 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-purple-100 dark:bg-purple-900/50 border border-purple-200 dark:border-purple-700/60 flex items-center justify-center text-purple-700 dark:text-purple-200">
              <BookOpen className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                教科書リーダーの準備ができました
              </h1>
              <p className="text-xs sm:text-sm text-[#645785] dark:text-purple-300/90 leading-relaxed">
                まだ本文が登録されていません。教科書の英文を貼り付けるか、ファイルを読み込むと、単語タップ詳細・新出語マーカー・リスニング・日本語訳・単語帳/熟語帳/構文帳への直接ジャンプがすぐに使えます。
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingLesson(null);
                  setIsImportOpen(true);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-purple-700 hover:bg-purple-600 text-white text-sm font-extrabold shadow-sm transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>本文を貼り付けて追加</span>
              </button>
              <button
                type="button"
                onClick={() => quickFileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white dark:bg-[#141026] border border-purple-300 dark:border-purple-700 text-purple-800 dark:text-purple-100 text-sm font-bold hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>ファイルを読込</span>
              </button>
              <input
                ref={quickFileInputRef}
                type="file"
                accept=".json,.txt,.md"
                onChange={handleQuickFileUpload}
                className="hidden"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-purple-200/55 dark:border-purple-400/15 text-left">
              {[
                { title: '単語タップ詳細', desc: '発音・意味・習得記録' },
                { title: '新出語マーカー', desc: '自動強調＋手動マーキング' },
                { title: '音声・速度切替', desc: '全文・シャドーイング' },
                { title: '単語帳ジャンプ', desc: '単語・熟語・構文へ移動' },
              ].map(f => (
                <div
                  key={f.title}
                  className="p-2.5 rounded-xl bg-purple-50/80 dark:bg-[#261F47]/70 border border-purple-200/60 dark:border-purple-800/40"
                >
                  <div className="text-[11px] font-black text-[#1E1638] dark:text-white">
                    {f.title}
                  </div>
                  <div className="text-[10px] text-[#6F628B] dark:text-purple-300/80 mt-0.5">
                    {f.desc}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : pageTab === 'plain' ? (
          /* ② Clean Plain English + Line-by-Line JP + Clickable Words/Phrases + Freehand Pen/Highlighter */
          <div
            key="tb-tab-plain"
            className={`space-y-3 ${tabDirection === 'back' ? 'animate-page-slide-back' : 'animate-page-slide-forward'}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="text-xs font-bold text-[#645785] dark:text-purple-300/85">
                {inkTool === 'select'
                  ? '1行ずつ対訳 · 単語や熟語をタップすると下に意味が表示されます'
                  : '自由にメモ・マーカーが書けます（単語を調べる時は「選択」へ）'}
              </div>
              <button
                type="button"
                onClick={() => setShowPlainJp(v => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-purple-200 dark:border-purple-700 bg-white/90 dark:bg-[#1F183B] text-[11px] font-bold text-[#594E78] dark:text-purple-200 hover:bg-purple-50 cursor-pointer"
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{showPlainJp ? '日本語訳を隠す' : '日本語訳を表示'}</span>
              </button>
            </div>

            <PlainTextInkToolbar
              tool={inkTool}
              onChangeTool={setInkTool}
              colorId={inkColorId}
              onChangeColorId={setInkColorId}
              canUndo={inkStrokes.length > 0}
              hasStrokes={inkStrokes.length > 0}
              onUndo={undoInkStroke}
              onClearAll={clearInkStrokes}
            />

            <article className="relative rounded-3xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/60 dark:border-purple-400/16 shadow-sm p-5 sm:p-8 space-y-6 overflow-hidden">
              {activeLesson.paragraphs.map((paragraph, pIdx) => (
                <div
                  key={paragraph.id}
                  className={`space-y-4 ${
                    pIdx > 0 ? 'pt-5 border-t border-purple-100/90 dark:border-purple-800/40' : ''
                  }`}
                >
                  {paragraph.sentences.map(s => {
                    const flatIdx = flatSentences.findIndex(fs => fs.sentenceId === s.id);
                    const flat = flatSentences[flatIdx];
                    if (!flat) return null;
                    const isPlayingLine = isPlaying && activeSentenceId === s.id;

                    return (
                      <div
                        key={s.id}
                        ref={el => {
                          sentenceRefs.current[s.id] = el;
                        }}
                        className={`space-y-1.5 rounded-xl px-1.5 py-1 -mx-1.5 transition-colors ${
                          activeSentenceId === s.id ? 'bg-purple-50/55 dark:bg-purple-950/35' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <p
                            className={`font-serif text-[#1E1638] dark:text-[#F4EFFF] leading-[1.9] flex-1 ${
                              prefs.fontScale === 'sm'
                                ? 'text-[15px]'
                                : prefs.fontScale === 'lg'
                                ? 'text-[20px] sm:text-[22px]'
                                : 'text-[17px] sm:text-[18.5px]'
                            }`}
                          >
                            {renderSentenceTokens(flat, 'plain')}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (isPlayingLine) stopPlayback();
                              else playFromSentenceIndex(flatIdx, true);
                            }}
                            className={`relative z-20 p-1.5 rounded-lg transition cursor-pointer shrink-0 mt-0.5 ${
                              isPlayingLine
                                ? 'bg-purple-700 text-white'
                                : 'text-[#8B78AA] dark:text-purple-300/80 hover:bg-purple-100/80 dark:hover:bg-purple-900/50 hover:text-purple-700'
                            }`}
                            aria-label="この文を再生"
                            title="この文を再生"
                          >
                            {isPlayingLine ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        {showPlainJp && s.jp.trim() && (
                          <p className="text-xs sm:text-[13.5px] leading-[1.75] text-[#51406D] dark:text-purple-200/90 pl-2.5 border-l-2 border-purple-200/90 dark:border-purple-700/70">
                            {s.jp}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}

              {/* Freehand pen & highlighter canvas overlay */}
              <PlainTextInkCanvas
                lessonId={activeLesson.id}
                tool={inkTool}
                colorId={inkColorId}
                strokes={inkStrokes}
                onChangeStrokes={updateInkStrokes}
              />
            </article>
          </div>
        ) : pageTab === 'summary' ? (
          /* ③ Summary Page */
          <div
            key="tb-tab-summary"
            className={`space-y-4 ${tabDirection === 'back' ? 'animate-page-slide-back' : 'animate-page-slide-forward'}`}
          >
            {activeBuiltInMeta?.summary ? (
              <div className="rounded-3xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/60 dark:border-purple-400/16 shadow-sm p-5 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-purple-100 dark:border-purple-400/15">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-[#1E1638] dark:text-white">
                      {activeLesson.title} 要約
                    </h2>
                    <p className="text-[11px] text-[#6F628B] dark:text-purple-300/80 mt-0.5">
                      英文サマリー・日本語訳・重要ポイント
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => speakWord(activeBuiltInMeta.summary.summaryEn)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>要約を聞く</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSummaryJp(v => !v)}
                      className="px-2.5 py-1.5 rounded-xl border border-purple-200 dark:border-purple-700 text-[11px] font-bold text-[#594E78] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                    >
                      {showSummaryJp ? '訳を隠す' : '訳を表示'}
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="text-[11px] font-extrabold tracking-wider uppercase text-purple-700 dark:text-purple-300">
                    English Summary
                  </div>
                  <p className="font-serif text-[16px] sm:text-[18px] leading-[1.95] text-[#1E1638] dark:text-white">
                    {activeBuiltInMeta.summary.summaryEn}
                  </p>
                </div>

                {showSummaryJp && (
                  <div className="space-y-2 pt-3 border-t border-purple-100 dark:border-purple-800/40">
                    <div className="text-[11px] font-extrabold text-purple-700 dark:text-purple-300">
                      日本語訳
                    </div>
                    <p className="text-xs sm:text-[14px] leading-[1.9] text-[#51406D] dark:text-purple-200/90">
                      {activeBuiltInMeta.summary.summaryJp}
                    </p>
                  </div>
                )}

                <div className="space-y-2.5 pt-3 border-t border-purple-100 dark:border-purple-800/40">
                  <div className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                    押さえておきたいポイント
                  </div>
                  <ul className="space-y-2">
                    {activeBuiltInMeta.summary.keyPoints.map((pt, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-xs sm:text-[13.5px] leading-relaxed text-[#1E1638] dark:text-purple-50 bg-amber-50/75 dark:bg-amber-950/30 border border-amber-200/75 dark:border-amber-800/50 rounded-2xl px-3.5 py-2.5"
                      >
                        <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {idx + 1}
                        </span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/60 dark:border-purple-400/16 p-8 text-center text-sm text-[#645785] dark:text-purple-300">
                このレッスンの要約はまだ登録されていません。
              </div>
            )}
          </div>
        ) : pageTab === 'quest' ? (
          /* ④ Lesson-Specific Quest Panel (with arcade celebrations + global XP sync) */
          <div
            key="tb-tab-quest"
            className={tabDirection === 'back' ? 'animate-page-slide-back' : 'animate-page-slide-forward'}
          >
            <TextbookQuestPanel
              lesson={activeLesson}
              builtInMeta={activeBuiltInMeta}
              onXpEarned={() => onMasteryChanged()}
            />
          </div>
        ) : (
          <div
            key="tb-tab-detail"
            className={`space-y-5 ${tabDirection === 'back' ? 'animate-page-slide-back' : 'animate-page-slide-forward'}`}
          >
            {/* Compact legend & progress strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#645785] dark:text-purple-300/85">
              {prefs.showSvocm ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  {(['S', 'V', 'O', 'C', 'M', 'Conj'] as SvocmRole[]).map(role => (
                    <span key={role} className="inline-flex items-center gap-1 font-bold">
                      <span
                        className={`inline-block w-4 border-b-[3px] ${SVOCM_STYLES[role].underline}`}
                      />
                      <span className={`font-mono font-black ${SVOCM_STYLES[role].roleText}`}>
                        {role}
                      </span>
                      <span className="text-[10px] opacity-85">{SVOCM_STYLES[role].label}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3 rounded-xs bg-amber-200/90 dark:bg-amber-500/40 border border-amber-400/50" />
                    <span>新出語・マーカー</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 border-b-2 border-dotted border-purple-500" />
                    <span>単語帳一致</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 border-b-2 border-dashed border-emerald-600 dark:border-emerald-400" />
                    <span>熟語・構文</span>
                  </span>
                </div>
              )}
              <span className="font-semibold">
                {prefs.showSvocm ? '色分け下線で文構造を表示中' : '単語をタップすると下に詳細が開きます'}
              </span>
            </div>

            {/* Reading paragraphs */}
            {activeLesson.paragraphs.map(paragraph => {
              return (
                <section
                  key={paragraph.id}
                  className="rounded-3xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/60 dark:border-purple-400/16 shadow-sm overflow-hidden"
                >
                  {paragraph.heading && (
                    <div className="px-5 sm:px-7 pt-5 pb-2 border-b border-purple-100 dark:border-purple-800/40">
                      <h2 className="text-sm sm:text-base font-black text-purple-900 dark:text-purple-100 tracking-tight">
                        {paragraph.heading}
                      </h2>
                    </div>
                  )}

                  <div className="divide-y divide-purple-100/90 dark:divide-purple-800/40">
                    {paragraph.sentences.map(s => {
                      const flatIdx = flatSentences.findIndex(fs => fs.sentenceId === s.id);
                      const flat = flatSentences[flatIdx];
                      if (!flat) return null;

                      const isActive = activeSentenceId === s.id;
                      const isCompleted = completedSet.has(s.id);
                      const jpVisible = prefs.showJp || revealedJpIds.has(s.id);
                      const matched = matchedBySentence.get(s.id);
                      const dimmed = prefs.focusMode && activeSentenceId && !isActive;

                      return (
                        <div
                          key={s.id}
                          ref={el => {
                            sentenceRefs.current[s.id] = el;
                          }}
                          className={`px-4 sm:px-7 py-4 sm:py-5 transition-all ${
                            isActive
                              ? 'bg-purple-50/90 dark:bg-purple-950/55 ring-1 ring-inset ring-purple-300/70 dark:ring-purple-700/60'
                              : 'hover:bg-purple-50/35 dark:hover:bg-purple-950/20'
                          } ${dimmed ? 'opacity-45 hover:opacity-100' : ''}`}
                        >
                          <div className="flex items-start gap-2.5 sm:gap-3.5">
                            {/* Left gutter controls */}
                            <div className="flex flex-col items-center gap-1.5 pt-1 shrink-0 w-7">
                              <span className="text-[10px] font-mono font-bold text-[#8A76A8] dark:text-purple-400 tabular-nums">
                                {String(flat.globalNumber).padStart(2, '0')}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isPlaying && activeSentenceId === s.id) {
                                    stopPlayback();
                                  } else {
                                    playFromSentenceIndex(flatIdx, true);
                                  }
                                }}
                                className={`w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer ${
                                  isPlaying && activeSentenceId === s.id
                                    ? 'bg-purple-700 text-white'
                                    : 'bg-purple-100/80 dark:bg-purple-900/50 text-purple-700 dark:text-purple-200 hover:bg-purple-200 dark:hover:bg-purple-800'
                                }`}
                                aria-label="この文を再生"
                                title="この文を再生"
                              >
                                {isPlaying && activeSentenceId === s.id ? (
                                  <Pause className="w-3.5 h-3.5" />
                                ) : (
                                  <Volume2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <MicSpeechCheckButton
                                targetText={s.en}
                                size="sm"
                                label="この文を発音チェック"
                              />
                              <button
                                type="button"
                                onClick={() => handleToggleSentenceComplete(s.id)}
                                className={`w-7 h-7 rounded-lg flex items-center justify-center border transition cursor-pointer ${
                                  isCompleted
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'border-purple-200 dark:border-purple-800 text-[#9B89B8] hover:border-emerald-400 hover:text-emerald-600'
                                }`}
                                aria-label="理解済みチェック"
                                title={isCompleted ? '理解済み' : '理解済みにする'}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Sentence English + SVOCM + Japanese */}
                            <div className="flex-1 min-w-0 space-y-2.5">
                              {prefs.showSvocm && flat.svocm && flat.svocm.length > 0 ? (
                                <div className="space-y-2.5">
                                  {flat.svocmPattern && (
                                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                      <span className="font-mono font-bold text-[#4A3B73] dark:text-purple-200 bg-purple-100/85 dark:bg-purple-900/45 border border-purple-200/70 dark:border-purple-700/50 px-2 py-0.5 rounded-md">
                                        {flat.svocmPattern}
                                      </span>
                                    </div>
                                  )}

                                  <div
                                    className={`font-serif tracking-[0.005em] flex flex-wrap items-end gap-x-2 gap-y-3.5 leading-snug ${
                                      prefs.fontScale === 'sm'
                                        ? 'text-[15px] sm:text-base'
                                        : prefs.fontScale === 'lg'
                                        ? 'text-[19px] sm:text-[21px]'
                                        : 'text-[16.5px] sm:text-[18.5px]'
                                    }`}
                                  >
                                    {(() => {
                                      const renderSvocmSeg = (
                                        seg: SvocmSegment,
                                        key: string,
                                        depth: number
                                      ): React.ReactNode => {
                                        const st = SVOCM_STYLES[seg.role];
                                        const displayRole = seg.roleLabel || seg.role;
                                        const hasChildren =
                                          Array.isArray(seg.children) && seg.children.length > 0;

                                        if (hasChildren) {
                                          return (
                                            <span
                                              key={key}
                                              className="inline-flex flex-col items-start max-w-full align-bottom"
                                            >
                                              <span
                                                className={`inline-flex flex-wrap items-end gap-x-1.5 gap-y-2 rounded-t-md border-x border-b-[3px] px-1.5 pt-1 pb-1.5 ${st.underline} ${
                                                  depth === 0
                                                    ? 'bg-purple-50/55 dark:bg-white/[0.03]'
                                                    : 'bg-white/65 dark:bg-black/20'
                                                }`}
                                              >
                                                {seg.children!.map((child, cIdx) =>
                                                  renderSvocmSeg(child, `${key}-c${cIdx}`, depth + 1)
                                                )}
                                              </span>
                                              <span className="mt-1 inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 font-sans leading-none px-0.5">
                                                <span
                                                  className={`font-black tracking-wide ${
                                                    depth === 0 ? 'text-[10.5px]' : 'text-[9.5px]'
                                                  } ${st.roleText}`}
                                                >
                                                  {displayRole}
                                                </span>
                                                {seg.sub && (
                                                  <span className="text-[9.5px] font-medium text-[#645785] dark:text-purple-300/80">
                                                    {seg.sub}
                                                  </span>
                                                )}
                                              </span>
                                            </span>
                                          );
                                        }

                                        return (
                                          <span
                                            key={key}
                                            className="inline-flex flex-col items-start max-w-full align-bottom"
                                          >
                                            <span
                                              className={`${
                                                depth === 0
                                                  ? 'border-b-[3px] pb-[2px]'
                                                  : depth === 1
                                                  ? 'border-b-[2px] pb-[1px]'
                                                  : 'border-b-[2px] border-dotted pb-[1px]'
                                              } font-medium ${st.underline} ${st.textTint}`}
                                            >
                                              {seg.text}
                                            </span>
                                            <span className="mt-1 inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 font-sans leading-none">
                                              <span
                                                className={`font-black tracking-wide ${
                                                  depth === 0 ? 'text-[10px]' : 'text-[9px]'
                                                } ${st.roleText}`}
                                              >
                                                {displayRole}
                                              </span>
                                              {seg.sub && (
                                                <span className="text-[9px] font-medium text-[#645785] dark:text-purple-300/80">
                                                  {seg.sub}
                                                </span>
                                              )}
                                            </span>
                                          </span>
                                        );
                                      };

                                      return flat.svocm!.map((seg, segIdx) =>
                                        renderSvocmSeg(seg, `${s.id}-sv-${segIdx}`, 0)
                                      );
                                    })()}
                                  </div>

                                  {flat.svocmNote && (
                                    <p className="text-[11px] sm:text-xs leading-relaxed text-[#4E3E72] dark:text-purple-200/90 bg-purple-50/75 dark:bg-purple-950/35 border border-purple-200/60 dark:border-purple-400/18 rounded-lg px-2.5 py-1.5">
                                      <strong className="text-purple-700 dark:text-purple-300 mr-1">
                                        構造メモ:
                                      </strong>
                                      {flat.svocmNote}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <p className={`font-serif tracking-[0.005em] ${FONT_SCALE_CLASS[prefs.fontScale]}`}>
                                  {renderSentenceTokens(flat)}
                                </p>
                              )}

                              {/* Japanese translation row */}
                              {s.jp.trim() && (
                                jpVisible ? (
                                  <div className="flex items-start gap-2 pt-1.5 border-t border-purple-100/90 dark:border-purple-800/40">
                                    <p className="text-xs sm:text-[13.5px] leading-relaxed text-[#51406D] dark:text-purple-200/90 flex-1">
                                      {s.jp}
                                    </p>
                                    {!prefs.showJp && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setRevealedJpIds(prev => {
                                            const next = new Set(prev);
                                            next.delete(s.id);
                                            return next;
                                          })
                                        }
                                        className="text-[10px] font-bold text-[#6F628B] dark:text-purple-300 hover:underline shrink-0 cursor-pointer"
                                      >
                                        隠す
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedJpIds(prev => {
                                        const next = new Set(prev);
                                        next.add(s.id);
                                        return next;
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-900/30 border border-purple-200/70 dark:border-purple-400/18 text-[11px] font-bold text-[#645785] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                                  >
                                    <Languages className="w-3 h-3" />
                                    <span>訳を表示</span>
                                  </button>
                                )
                              )}

                              {/* Inline matched idioms / syntax chips below sentence */}
                              {prefs.showDeckLinks &&
                                matched &&
                                (matched.idiomsInSentence.length > 0 || matched.syntaxInSentence.length > 0) && (
                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    {matched.idiomsInSentence.map(item => (
                                      <button
                                        key={`id_${item.id}`}
                                        type="button"
                                        onClick={() => onJumpToDeckItem('idioms', item.id)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/90 dark:border-emerald-800/70 text-[10px] font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition cursor-pointer"
                                      >
                                        <span>熟語 #{item.id}</span>
                                        <span className="font-extrabold">{stripWordMarkup(item.word)}</span>
                                      </button>
                                    ))}
                                    {matched.syntaxInSentence.map(item => (
                                      <button
                                        key={`sy_${item.id}`}
                                        type="button"
                                        onClick={() => onJumpToDeckItem('syntax', item.id)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/90 dark:border-indigo-800/70 text-[10px] font-bold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition cursor-pointer"
                                      >
                                        <span>構文 #{item.id}</span>
                                        <span className="font-extrabold">{stripWordMarkup(item.word)}</span>
                                      </button>
                                    ))}
                                  </div>
                                )}

                              {s.note && (
                                <div className="text-[11px] text-[#645785] dark:text-purple-300/80 bg-amber-50/70 dark:bg-amber-950/25 border-l-2 border-amber-400 px-2.5 py-1.5 rounded-r-lg">
                                  {s.note}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* ① Bottom Word / Phrase Detail Sheet (portaled to body, sits cleanly above MobileBottomNav) */}
      {activeSelection &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="region"
            aria-label="選択した単語・熟語の詳細"
            className="fixed left-0 right-0 bottom-[calc(72px+env(safe-area-inset-bottom,0px))] md:bottom-0 z-[45] border-t border-purple-300/90 dark:border-purple-700/80 bg-white/98 dark:bg-[#1F183B]/98 backdrop-blur-lg shadow-[0_-12px_40px_rgba(36,23,56,0.18)] dark:shadow-[0_-12px_40px_rgba(0,0,0,0.5)]"
            style={{ transform: 'translate3d(0, 0, 0)' }}
          >
            <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 space-y-3 max-h-[48vh] overflow-y-auto">
              {activeSelection.kind === 'phrase' ? (
                /* Connected Multi-Word Phrase Detail View */
                (() => {
                  const p = activeSelection.phrase;
                  const phraseBadge =
                    p.kind === 'new_word'
                      ? '教科書の新出語句'
                      : p.kind === 'key_phrase'
                      ? '重要連語・熟語'
                      : p.kind === 'idiom'
                      ? `熟語帳 #${p.item?.id}`
                      : `構文帳 #${p.item?.id}`;
                  const dictQuery = encodeURIComponent(p.text);

                  return (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <span className="text-xl sm:text-2xl font-black tracking-tight text-[#1E1638] dark:text-white">
                              {p.text}
                            </span>
                            {p.phonetic && (
                              <span className="text-xs font-mono text-[#6F628B] dark:text-purple-300/85">
                                {p.phonetic}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            <button
                              type="button"
                              onClick={() => speakWord(p.text)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-100 text-[11px] font-extrabold hover:bg-purple-200 transition cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>発音</span>
                            </button>
                            <MicSpeechCheckButton
                              targetText={p.text}
                              size="sm"
                              label="この表現を発音チェック"
                              showInlineStatus
                            />
                            <span className="inline-flex items-center px-2 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 text-[11px] font-bold">
                              {phraseBadge}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStepSelectedWord(-1)}
                            className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[#594E78] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                            aria-label="前の語"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStepSelectedWord(1)}
                            className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[#594E78] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                            aria-label="次の語"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedRef(null)}
                            className="p-1.5 rounded-lg text-[#594E78] dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer ml-1"
                            aria-label="詳細を閉じる"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                        {p.pos && (
                          <div className="text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300">
                            {p.pos}
                          </div>
                        )}
                        <div className="text-sm font-bold text-[#1E1638] dark:text-white leading-snug">
                          {p.meaning || (p.item ? getPlainMeaning(p.item) : '（意味データなし）')}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {p.dataset && p.item && (
                            <button
                              type="button"
                              onClick={() => onJumpToDeckItem(p.dataset!, p.item!.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${DATASET_META[p.dataset].buttonClass}`}
                            >
                              <BookOpen className="w-3 h-3" />
                              <span>{DATASET_META[p.dataset].label}</span>
                            </button>
                          )}
                          <a
                            href={`https://ejje.weblio.jp/content/${dictQuery}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-300/80 dark:border-emerald-700/70 text-[11px] font-bold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Web辞書で見る</span>
                          </a>
                        </div>
                      </div>
                    </>
                  );
                })()
              ) : (
                /* Single Word Detail View */
                (() => {
                  const tok = activeSelection.token;
                  const dictQuery = encodeURIComponent(tok.clean);
                  return (
                    <>
                      {/* Top row: word + phonetic + audio + nav + close */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <span className="text-xl sm:text-2xl font-black tracking-tight text-[#1E1638] dark:text-white">
                              {tok.clean}
                            </span>
                            {tok.wordMatch && tok.wordMatch.matchedLemma !== tok.lower && (
                              <span className="text-xs font-bold text-purple-700 dark:text-purple-300">
                                → {stripWordMarkup(tok.wordMatch.item.word)}
                              </span>
                            )}
                            {(tok.newWordEntry?.phonetic ||
                              getWordPhonetic(tok.wordMatch?.item || tok.clean)) && (
                              <span className="text-xs font-mono text-[#6F628B] dark:text-purple-300/85">
                                {tok.newWordEntry?.phonetic ||
                                  getWordPhonetic(tok.wordMatch?.item || tok.clean)}
                              </span>
                            )}
                          </div>

                          {/* Action strip */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            <button
                              type="button"
                              onClick={() => speakWord(tok.clean)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-100 text-[11px] font-extrabold hover:bg-purple-200 transition cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>発音</span>
                            </button>
                            <MicSpeechCheckButton
                              targetText={tok.clean}
                              size="sm"
                              label="この単語を発音チェック"
                              showInlineStatus
                            />

                            <button
                              type="button"
                              onClick={() => handleToggleCustomMarker(tok.lower)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                tok.isCustomMarked
                                  ? 'bg-amber-200 dark:bg-amber-500/40 text-amber-950 dark:text-amber-50 border-amber-400'
                                  : 'bg-white dark:bg-[#141026] text-[#594E78] dark:text-purple-200 border-purple-200 dark:border-purple-700 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                              }`}
                            >
                              <Highlighter className="w-3 h-3" />
                              <span>
                                {tok.isCustomMarked ? 'マーカー解除' : 'マーカーを引く'}
                              </span>
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStepSelectedWord(-1)}
                            className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[#594E78] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                            aria-label="前の単語"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStepSelectedWord(1)}
                            className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 text-[#594E78] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                            aria-label="次の単語"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedRef(null)}
                            className="p-1.5 rounded-lg text-[#594E78] dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer ml-1"
                            aria-label="詳細を閉じる"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>

                      {/* Meaning & Deck Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {/* Textbook new word card */}
                        {tok.newWordEntry && (
                          <div className="p-3 rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 space-y-1">
                            <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                              <Highlighter className="w-3 h-3" />
                              <span>教科書の新出語</span>
                              {tok.newWordEntry.pos && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-200/80 dark:bg-amber-800/60">
                                  {tok.newWordEntry.pos}
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-bold text-[#1E1638] dark:text-amber-50">
                              {tok.newWordEntry.meaning || '（意味メモなし）'}
                            </div>
                          </div>
                        )}

                        {/* Matched wordbook entry card */}
                        {tok.wordMatch && (() => {
                          const match = tok.wordMatch;
                          const status = getDeckStatus('words', match.item.id);
                          const bookmarked = bookmarkMap.words.has(match.item.id);
                          return (
                            <div className="p-3 rounded-2xl bg-purple-50/90 dark:bg-[#261F47]/90 border border-purple-200 dark:border-purple-700/60 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-extrabold text-purple-800 dark:text-purple-200">
                                  単語帳 #{match.item.id} · {stripWordMarkup(match.item.word)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeckBookmarkToggle('words', match.item.id)}
                                  className="p-0.5 cursor-pointer"
                                  aria-label="ブックマーク"
                                >
                                  <Star
                                    className={`w-4 h-4 ${
                                      bookmarked
                                        ? 'text-amber-500 fill-amber-400'
                                        : 'text-[#A08EBD] hover:text-amber-500'
                                    }`}
                                  />
                                </button>
                              </div>
                              <div className="text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white leading-snug">
                                {getPlainMeaning(match.item)}
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                                <div className="inline-flex items-center gap-1">
                                  {(
                                    [
                                      { id: 'unmemorized', label: '未暗記' },
                                      { id: 'vague', label: '微妙' },
                                      { id: 'mastered', label: '習得' },
                                    ] as Array<{ id: WordStatus; label: string }>
                                  ).map(opt => (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => handleDeckStatusChange('words', match.item.id, opt.id)}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer ${
                                        status === opt.id
                                          ? opt.id === 'mastered'
                                            ? 'bg-emerald-600 text-white'
                                            : opt.id === 'vague'
                                            ? 'bg-amber-500 text-white'
                                            : 'bg-rose-600 text-white'
                                          : 'bg-white dark:bg-[#1F183B] text-[#645785] dark:text-purple-300 border border-purple-200 dark:border-purple-700'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onJumpToDeckItem('words', match.item.id)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${DATASET_META.words.buttonClass}`}
                                >
                                  <BookOpen className="w-3 h-3" />
                                  <span>{DATASET_META.words.label}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Matched idioms / syntax cards on this word */}
                        {[...tok.idiomMatches, ...tok.syntaxMatches].map(m => (
                          <div
                            key={`${m.dataset}_${m.item.id}`}
                            className={`p-3 rounded-2xl border space-y-1.5 ${
                              m.dataset === 'idioms'
                                ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60'
                                : 'bg-indigo-50/90 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/60'
                            }`}
                          >
                            <div className="text-[10px] font-extrabold text-emerald-900 dark:text-emerald-200">
                              {DATASET_META[m.dataset].shortLabel} #{m.item.id} · {stripWordMarkup(m.item.word)}
                            </div>
                            <div className="text-xs font-bold text-[#1E1638] dark:text-white leading-snug">
                              {getPlainMeaning(m.item)}
                            </div>
                            <button
                              type="button"
                              onClick={() => onJumpToDeckItem(m.dataset, m.item.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${DATASET_META[m.dataset].buttonClass}`}
                            >
                              <BookOpen className="w-3 h-3" />
                              <span>{DATASET_META[m.dataset].label}</span>
                            </button>
                          </div>
                        ))}

                        {/* Instant basic glossary fallback when word isn't in newWords or wordbook */}
                        {!tok.newWordEntry && !tok.wordMatch && tok.quickGloss && (
                          <div className="p-3 rounded-2xl bg-sky-50/90 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/60 space-y-1">
                            <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-sky-800 dark:text-sky-300">
                              <span>基本辞書メモ</span>
                              {tok.quickGloss.pos && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-200/80 dark:bg-sky-800/60">
                                  {tok.quickGloss.pos}
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-bold text-[#1E1638] dark:text-sky-50">
                              {tok.quickGloss.meaning}
                            </div>
                          </div>
                        )}

                        {/* Last-resort Web dictionary link if truly unknown everywhere */}
                        {!tok.newWordEntry &&
                          !tok.wordMatch &&
                          !tok.quickGloss &&
                          tok.idiomMatches.length === 0 &&
                          tok.syntaxMatches.length === 0 && (
                            <div className="p-3 rounded-2xl bg-purple-50/60 dark:bg-[#261F47]/50 border border-purple-200/55 dark:border-purple-400/15 space-y-2 text-xs text-[#645785] dark:text-purple-300">
                              <p className="leading-relaxed">
                                アプリ内の辞書・単語帳には一致しませんでした。
                              </p>
                              <a
                                href={`https://ejje.weblio.jp/content/${dictQuery}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-[11px] font-extrabold transition"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Web辞書（Weblio）で調べる</span>
                              </a>
                            </div>
                          )}
                      </div>
                    </>
                  );
                })()
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Collapsible Vocabulary & Expressions Drawer */}
      {isVocabDrawerOpen && activeLesson && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#1E1638]/38 dark:bg-[#0B0816]/65 backdrop-blur-md"
          onClick={e => {
            if (e.target === e.currentTarget) setIsVocabDrawerOpen(false);
          }}
        >
          <div className="w-full max-w-md h-full bg-[#F4F2FA] dark:bg-[#1F183B] border-l border-purple-200 dark:border-purple-800 shadow-2xl flex flex-col">
            <div className="px-4 py-3.5 border-b border-purple-200/55 dark:border-purple-400/15 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black">語彙・表現リスト</h2>
                <p className="text-[11px] text-[#6F628B] dark:text-purple-300/80">
                  本文内の新出語・単語帳・熟語・構文の一覧
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsVocabDrawerOpen(false)}
                className="p-2 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/50 cursor-pointer"
                aria-label="閉じる"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 p-2 border-b border-purple-200/60 dark:border-purple-400/15 bg-white/60 dark:bg-[#141026]/60">
              {(
                [
                  { id: 'new', label: `新出語 (${vocabSummary.newList.length})` },
                  { id: 'words', label: `単語 (${vocabSummary.matchedWords.length})` },
                  { id: 'phrases', label: `熟語/構文 (${vocabSummary.matchedPhrases.length})` },
                ] as const
              ).map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setVocabTab(t.id)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                    vocabTab === t.id
                      ? 'bg-purple-700 text-white shadow-xs'
                      : 'text-[#594E78] dark:text-purple-200 hover:bg-purple-100/70 dark:hover:bg-purple-900/40'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {vocabTab === 'new' && (
                vocabSummary.newList.length === 0 ? (
                  <p className="text-xs text-[#6F628B] dark:text-purple-300/80 p-4 text-center leading-relaxed">
                    新出語がまだありません。本文内の単語をタップして「マーカーを引く」か、編集画面で新出語リストを追加してください。
                  </p>
                ) : (
                  vocabSummary.newList.map(row => (
                    <div
                      key={row.key}
                      className="p-3 rounded-2xl bg-white dark:bg-[#211A40] border border-amber-200/80 dark:border-amber-800/50 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-black truncate">{row.word}</span>
                          {row.isCustom && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 shrink-0">
                              手動
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => speakWord(row.word)}
                            className="p-1.5 rounded-lg bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-200 cursor-pointer"
                            aria-label="発音を聞く"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          {row.isCustom && (
                            <button
                              type="button"
                              onClick={() => handleToggleCustomMarker(row.word)}
                              className="p-1.5 rounded-lg text-[#8A76A8] hover:text-rose-600 cursor-pointer"
                              aria-label="マーカー解除"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {(row.entry?.meaning || row.wordMatch) && (
                        <div className="text-xs text-[#51406D] dark:text-purple-200/90 leading-snug">
                          {row.entry?.meaning || (row.wordMatch ? getPlainMeaning(row.wordMatch) : '')}
                        </div>
                      )}
                      {row.wordMatch && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsVocabDrawerOpen(false);
                            onJumpToDeckItem('words', row.wordMatch!.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-extrabold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>単語帳 #{row.wordMatch.id} を開く</span>
                        </button>
                      )}
                    </div>
                  ))
                )
              )}

              {vocabTab === 'words' &&
                vocabSummary.matchedWords.map(item => (
                  <div
                    key={item.id}
                    className="p-3 rounded-2xl bg-white dark:bg-[#211A40] border border-purple-200/80 dark:border-purple-400/15 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[10px] font-mono font-bold text-[#8A76A8]">#{item.id}</span>
                        <span className="text-sm font-black truncate">{stripWordMarkup(item.word)}</span>
                      </div>
                      <div className="text-[11px] text-[#594E78] dark:text-purple-200/85 truncate mt-0.5">
                        {getPlainMeaning(item)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakWord(item.word)}
                        className="p-1.5 rounded-lg bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-200 cursor-pointer"
                        aria-label="発音"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsVocabDrawerOpen(false);
                          onJumpToDeckItem('words', item.id);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        開く
                      </button>
                    </div>
                  </div>
                ))}

              {vocabTab === 'phrases' && (
                vocabSummary.matchedPhrases.length === 0 ? (
                  <p className="text-xs text-[#6F628B] dark:text-purple-300/80 p-4 text-center">
                    該当する熟語・構文は見つかりませんでした。
                  </p>
                ) : (
                  vocabSummary.matchedPhrases.map(({ dataset, item }) => (
                    <div
                      key={`${dataset}_${item.id}`}
                      className="p-3 rounded-2xl bg-white dark:bg-[#211A40] border border-emerald-200/80 dark:border-emerald-800/50 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                              dataset === 'idioms'
                                ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                                : 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-800 dark:text-indigo-200'
                            }`}
                          >
                            {DATASET_META[dataset].shortLabel} #{item.id}
                          </span>
                          <span className="text-xs font-black truncate">{stripWordMarkup(item.word)}</span>
                        </div>
                        <div className="text-[11px] text-[#594E78] dark:text-purple-200/85 truncate mt-1">
                          {getPlainMeaning(item)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsVocabDrawerOpen(false);
                          onJumpToDeckItem(dataset, item.id);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer shrink-0 ${DATASET_META[dataset].buttonClass}`}
                      >
                        開く
                      </button>
                    </div>
                  ))
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Import / Edit Modal */}
      <TextbookImportModal
        isOpen={isImportOpen}
        editingLesson={editingLesson}
        onClose={() => {
          setIsImportOpen(false);
          setEditingLesson(null);
        }}
        onSaveLesson={handleSaveLesson}
        onImportLessons={handleImportLessons}
      />
    </div>
  );
};
