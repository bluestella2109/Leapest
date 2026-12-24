import React, { useState, useMemo, useEffect, useCallback, useDeferredValue, lazy, Suspense } from 'react';
import {
  ArrowLeft,
  Search,
  Volume2,
  Star,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  RotateCw,
  RotateCcw,
  Sun,
  Moon,
  Sparkles,
  Filter,
  X,
  Gamepad2,
  FileText,
  LayoutGrid,
  List,
  Lightbulb,
  Tag,
  PenLine,
  Save,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Maximize2,
  Eye,
  EyeOff,
  ArrowUpDown,
  Shuffle,
  Download,
  Copy,
  Check,
  Headphones,
  Target,
  Printer,
  FolderPlus,
  FolderHeart,
  Trash2,
  Pencil,
  GraduationCap,
  Triangle,
  Circle,
  Plus,
  SignalLow,
  SignalMedium,
  SignalHigh,
  Menu,
  BookOpenCheck,
} from 'lucide-react';
import {
  WordItem,
  TimerSettings,
  StudyDataset,
  getPartsForDataset,
  ThemeMode,
  WordbookViewMode,
  WordStatus,
  WordPriority,
  CustomWordList,
} from '../types';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  getVagueWords,
  getWordMissCounts,
  getWordCorrectCounts,
  isRepeatedlyMissed,
  setWordStatus,
  bulkSetWordsStatus,
  resetWordUnmemorized,
  resetAllUnmemorized,
  bulkAddWordBookmarks,
  isWeakWord,
  getCustomWordLists,
  createCustomWordList,
  renameCustomWordList,
  deleteCustomWordList,
  toggleWordInCustomList,
  addWordsToCustomList,
  getWordPriorities,
  setWordPriority,
  bulkSetWordPriority,
} from '../utils/wordbook';
import { speakWord, playRedSheetSlideSound, playSheetModeSound } from '../utils/audio';
import { autoSyncLeaderboardToSheet } from '../utils/rankingService';
import { generateCsvString } from '../utils/csv';
import { generateIdiomCsvString } from '../utils/idiomSheets';
import { generateSyntaxCsvString } from '../utils/syntaxSheets';
import { RichBoldText, parseWordEntries, stripWordMarkup } from '../utils/wordFormat';
import { getWordInsights, getUserWordNotes, saveUserWordNote } from '../utils/wordInsights';
import {
  getIdiomInsights,
  getUserIdiomNotes,
  saveUserIdiomNote,
  getIdiomFilterBucket,
} from '../utils/idiomInsights';
import {
  getSyntaxInsights,
  getUserSyntaxNotes,
  saveUserSyntaxNote,
  getSyntaxFilterBucket,
} from '../utils/syntaxInsights';
import { getWordPhonetic } from '../utils/phonetics';
import { WordEntriesCard } from './WordEntriesCard';
import { WordStatusButtons } from './WordStatusButtons';
import { WordPriorityControl, WordPriorityBadge } from './WordPriorityControl';
import { ContinuousAudioPlayer, AudioPlayableItem } from './ContinuousAudioPlayer';

const WordDetailFullscreenModal = lazy(() =>
  import('./WordDetailFullscreenModal').then(m => ({ default: m.WordDetailFullscreenModal }))
);
const WordbookPrintModal = lazy(() =>
  import('./WordbookPrintModal').then(m => ({ default: m.WordbookPrintModal }))
);

const VIEW_MODE_STORAGE_KEY = 'leapest_wordbook_view_mode_v1';

type ConcealMode = 'none' | 'meaning' | 'word';
type WordbookSortMode = 'id_asc' | 'id_desc' | 'alpha' | 'random' | 'most_missed' | 'priority_desc';
type StatusFilterMode = 'all' | 'unmemorized' | 'vague' | 'mastered' | 'weak';
type PriorityFilterMode = 'all' | 'high' | 'medium' | 'low';
type PosFilterMode = 'all' | 'verb' | 'noun' | 'adj' | 'other';

interface WordbookScreenProps {
  words: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  dataset?: StudyDataset;
  onChangeDataset?: (dataset: StudyDataset) => void;
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onOpenDashboard: () => void;
  onStartWithRange: (
    start: number,
    end: number,
    onlyUnmemorized?: boolean,
    customListId?: string,
    dataset?: StudyDataset
  ) => void;
  onStartQuizWithWords: (
    start: number,
    end: number,
    onlyUnmemorized?: boolean,
    customListId?: string,
    dataset?: StudyDataset
  ) => void;
  onOpenExamWithScope?: (scope: {
    start: number;
    end: number;
    customListId?: string;
    onlyWeak?: boolean;
    dataset?: StudyDataset;
  }) => void;
  onMasteryChanged: () => void;
  isSyncingSheet?: boolean;
  onSyncSheet?: () => void;
  onOpenMenu?: () => void;
  onOpenGrammar?: () => void;
}

export const WordbookScreen: React.FC<WordbookScreenProps> = ({
  words: leapWords,
  idioms = [],
  syntaxItems = [],
  dataset = 'words',
  onChangeDataset,
  theme,
  onToggleTheme,
  onBackToHome,
  onOpenDashboard,
  onStartWithRange,
  onStartQuizWithWords,
  onOpenExamWithScope,
  onMasteryChanged,
  isSyncingSheet = false,
  onSyncSheet,
  onOpenMenu,
  onOpenGrammar,
}) => {
  const isIdiom = dataset === 'idioms';
  const isSyntax = dataset === 'syntax';
  const words = isSyntax ? syntaxItems : isIdiom ? idioms : leapWords;
  const activeParts = useMemo(
    () => getPartsForDataset(dataset, words.length > 0 ? Math.max(...words.map(w => w.id)) : undefined),
    [dataset, words]
  );
  const unitLabel = isSyntax ? '構文' : isIdiom ? '熟語' : '語';
  const bookNoun = isSyntax ? '構文' : isIdiom ? '熟語' : '単語';
  const loadNotes = useCallback(
    () => (isSyntax ? getUserSyntaxNotes() : isIdiom ? getUserIdiomNotes() : getUserWordNotes()),
    [isIdiom, isSyntax]
  );
  const persistNote = useCallback(
    (id: number, note: string) =>
      isSyntax
        ? saveUserSyntaxNote(id, note)
        : isIdiom
        ? saveUserIdiomNote(id, note)
        : saveUserWordNote(id, note),
    [isIdiom, isSyntax]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [selectedPart, setSelectedPart] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterMode>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilterMode>('all');
  const [onlyWithNotes, setOnlyWithNotes] = useState<boolean>(false);
  const [posFilter, setPosFilter] = useState<PosFilterMode>('all');
  const [sortMode, setSortMode] = useState<WordbookSortMode>('id_asc');
  const [shuffleSeed, setShuffleSeed] = useState<number>(1);
  const [concealMode, setConcealMode] = useState<ConcealMode>('none');
  const [peekIds, setPeekIds] = useState<Set<number>>(() => new Set());

  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [isMobileToolsOpen, setIsMobileToolsOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<WordbookViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (saved === 'detailed' || saved === 'standard' || saved === 'list') {
        return saved;
      }
    } catch {}
    return 'standard';
  });

  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks(dataset));
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords(dataset));
  const [vague, setVague] = useState<Set<number>>(() => getVagueWords(dataset));
  const [priorities, setPriorities] = useState<Record<number, WordPriority>>(() => getWordPriorities(dataset));
  const [missCounts, setMissCounts] = useState<Record<number, number>>(() => getWordMissCounts(dataset));
  const [correctCounts, setCorrectCounts] = useState<Record<number, number>>(() =>
    getWordCorrectCounts(dataset)
  );
  const [customLists, setCustomLists] = useState<CustomWordList[]>(() => getCustomWordLists(dataset));
  const [isListManagerOpen, setIsListManagerOpen] = useState<boolean>(false);
  const [newListName, setNewListName] = useState<string>('');
  const [renamingListId, setRenamingListId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string | null>(null);
  const [listPickerWordId, setListPickerWordId] = useState<number | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [userNotes, setUserNotes] = useState<Record<number, string>>(() => loadNotes());
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [expandedListIds, setExpandedListIds] = useState<Set<number>>(() => new Set());
  const [selectedDetailWordId, setSelectedDetailWordId] = useState<number | null>(null);
  const [displayLimit, setDisplayLimit] = useState(80);
  const [recentToggledId, setRecentToggledId] = useState<number | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [showResetAllConfirm, setShowResetAllConfirm] = useState<boolean>(false);

  // Continuous audio & shadowing player state
  const [isAudioPlayerActive, setIsAudioPlayerActive] = useState(false);
  const [activeAudioWordId, setActiveAudioWordId] = useState<number | null>(null);

  useEffect(() => {
    setBookmarks(getWordBookmarks(dataset));
    setMastered(getMasteredWords(dataset));
    setVague(getVagueWords(dataset));
    setPriorities(getWordPriorities(dataset));
    setMissCounts(getWordMissCounts(dataset));
    setCorrectCounts(getWordCorrectCounts(dataset));
    setCustomLists(getCustomWordLists(dataset));
    setUserNotes(loadNotes());
    setSelectedPart('all');
    setPosFilter('all');
    setSelectedDetailWordId(null);
    setEditingNoteId(null);
    setListPickerWordId(null);
    setExpandedListIds(new Set());
    setPeekIds(new Set());
    setIsAudioPlayerActive(false);
    setActiveAudioWordId(null);
    setDisplayLimit(viewMode === 'list' ? 150 : 80);
  }, [dataset, loadNotes]);

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast(prev => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const handleChangeViewMode = (mode: WordbookViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {}
    if (mode === 'list') {
      setDisplayLimit(prev => Math.max(prev, 150));
    }
  };

  const handleChangeConcealMode = (mode: ConcealMode) => {
    playSheetModeSound();
    setConcealMode(mode);
    setPeekIds(new Set());
  };

  const togglePeek = (id: number) => {
    setPeekIds(prev => {
      const willPeek = !prev.has(id);
      playRedSheetSlideSound(willPeek);
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleBookmark = (id: number) => {
    toggleWordBookmark(id, dataset);
    setBookmarks(new Set(getWordBookmarks(dataset)));
  };

  const handleSelectStatus = useCallback(
    (id: number, status: WordStatus) => {
      setWordStatus(id, status, { incrementMissIfUnmemorized: true }, dataset);
      setMastered(new Set(getMasteredWords(dataset)));
      setVague(new Set(getVagueWords(dataset)));
      setMissCounts({ ...getWordMissCounts(dataset) });
      setRecentToggledId(id);
      onMasteryChanged();
      setTimeout(() => {
        setRecentToggledId(prev => (prev === id ? null : prev));
      }, 500);
    },
    [onMasteryChanged, dataset]
  );

  const handleResetWordUnmemorized = useCallback(
    (id: number) => {
      resetWordUnmemorized(id, dataset);
      setMastered(new Set(getMasteredWords(dataset)));
      setVague(new Set(getVagueWords(dataset)));
      setMissCounts({ ...getWordMissCounts(dataset) });
      onMasteryChanged();
      showToast('未暗記回数・状態をリセットしました');
    },
    [onMasteryChanged, dataset]
  );

  const handleResetAllUnmemorized = useCallback(
    (resetMastered: boolean) => {
      const count = resetAllUnmemorized(dataset, { resetMastered });
      setMastered(new Set(getMasteredWords(dataset)));
      setVague(new Set(getVagueWords(dataset)));
      setMissCounts({ ...getWordMissCounts(dataset) });
      setShowResetAllConfirm(false);
      onMasteryChanged();
      if (!isIdiom && !isSyntax) autoSyncLeaderboardToSheet();
      showToast(
        resetMastered
          ? `全${bookNoun}の習得・未暗記設定をリセットしました（${count}${unitLabel}）`
          : count > 0
          ? `${count}${unitLabel}の未暗記回数・微妙をリセットしました`
          : 'リセット対象の未暗記記録はありませんでした'
      );
    },
    [dataset, onMasteryChanged, isIdiom, isSyntax, bookNoun, unitLabel]
  );

  const handleChangePriority = useCallback((id: number, nextPriority: WordPriority) => {
    const updated = setWordPriority(id, nextPriority, dataset);
    setPriorities({ ...updated });
  }, [dataset]);

  const handleOpenNoteEditor = (id: number) => {
    setEditingNoteId(id);
    setNoteDraft(userNotes[id] || '');
  };

  const handleSaveNote = (id: number) => {
    const next = persistNote(id, noteDraft);
    setUserNotes(next);
    setEditingNoteId(null);
  };

  const toggleListExpand = (id: number) => {
    setExpandedListIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const activeCustomList = useMemo(() => {
    if (!selectedPart.startsWith('custom:')) return null;
    const id = selectedPart.slice('custom:'.length);
    return customLists.find(l => l.id === id) || null;
  }, [selectedPart, customLists]);

  const handleCreateCustomList = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const created = createCustomWordList(newListName, [], dataset);
    setCustomLists(getCustomWordLists(dataset));
    setNewListName('');
    setSelectedPart(`custom:${created.id}`);
    showToast(`「${created.name}」を作成しました`);
  };

  const handleQuickCreateAndAddWord = (wordId: number) => {
    const created = createCustomWordList(`マイリスト ${customLists.length + 1}`, [wordId], dataset);
    setCustomLists(getCustomWordLists(dataset));
    setListPickerWordId(null);
    showToast(`「${created.name}」を作成し No.${wordId} を追加しました`);
  };

  const handleToggleWordInList = (listId: string, wordId: number) => {
    const res = toggleWordInCustomList(listId, wordId, dataset);
    setCustomLists(res.lists);
    const listName = res.lists.find(l => l.id === listId)?.name || 'リスト';
    showToast(res.added ? `「${listName}」に追加しました` : `「${listName}」から外しました`);
  };

  const handleBulkAddToCustomList = (listId: string) => {
    const ids = filteredWords.map(w => w.id);
    const res = addWordsToCustomList(listId, ids, dataset);
    setCustomLists(res.lists);
    const listName = res.lists.find(l => l.id === listId)?.name || 'リスト';
    showToast(
      res.addedCount > 0
        ? `${res.addedCount}${unitLabel}を「${listName}」に追加しました`
        : `すでにすべて「${listName}」に登録済みです`
    );
  };

  const handleSaveRenameList = (listId: string) => {
    if (!renameDraft.trim()) {
      setRenamingListId(null);
      return;
    }
    const updated = renameCustomWordList(listId, renameDraft, dataset);
    setCustomLists(updated);
    setRenamingListId(null);
    showToast('リスト名を変更しました');
  };

  const handleDeleteCustomList = (listId: string) => {
    const updated = deleteCustomWordList(listId, dataset);
    setCustomLists(updated);
    setConfirmDeleteListId(null);
    if (selectedPart === `custom:${listId}`) {
      setSelectedPart('all');
    }
    showToast('リストを削除しました');
  };

  const partBaseWords = useMemo(() => {
    if (selectedPart === 'bookmarked') {
      return words.filter(w => bookmarks.has(w.id));
    }
    if (selectedPart.startsWith('custom:')) {
      const listId = selectedPart.slice('custom:'.length);
      const list = customLists.find(l => l.id === listId);
      if (!list) return [];
      const idSet = new Set(list.wordIds);
      return words.filter(w => idSet.has(w.id));
    }
    const partDef = activeParts.find(p => p.id === selectedPart);
    if (partDef) {
      return words.filter(w => w.id >= partDef.start && w.id <= partDef.end);
    }
    return words;
  }, [words, selectedPart, bookmarks, customLists, activeParts]);

  const { partUnmemorizedCount, partVagueCount, partWeakCount, partMasteredCount } = useMemo(() => {
    let unmem = 0;
    let vag = 0;
    let weak = 0;
    for (let i = 0; i < partBaseWords.length; i++) {
      const id = partBaseWords[i].id;
      if (!mastered.has(id)) unmem++;
      if (vague.has(id)) vag++;
      if (isWeakWord(id, vague, missCounts, mastered, dataset)) weak++;
    }
    return {
      partUnmemorizedCount: unmem,
      partVagueCount: vag,
      partWeakCount: weak,
      partMasteredCount: partBaseWords.length - unmem,
    };
  }, [partBaseWords, mastered, vague, missCounts, dataset]);

  const quickTabCounts = useMemo(() => {
    const scopeWords = selectedPart === 'bookmarked' ? words : partBaseWords;
    let unmemOnly = 0;
    let weak = 0;
    for (let i = 0; i < scopeWords.length; i++) {
      const id = scopeWords[i].id;
      if (!mastered.has(id) && !vague.has(id)) unmemOnly++;
      if (isWeakWord(id, vague, missCounts, mastered, dataset)) weak++;
    }
    return {
      all: scopeWords.length,
      unmemorized: unmemOnly,
      weak,
      bookmarked: bookmarks.size,
    };
  }, [selectedPart, words, partBaseWords, mastered, vague, missCounts, dataset, bookmarks]);

  const filteredWords = useMemo(() => {
    let list = partBaseWords;

    if (statusFilter === 'unmemorized') {
      list = list.filter(w => !mastered.has(w.id) && !vague.has(w.id));
    } else if (statusFilter === 'vague') {
      list = list.filter(w => vague.has(w.id));
    } else if (statusFilter === 'mastered') {
      list = list.filter(w => mastered.has(w.id));
    } else if (statusFilter === 'weak') {
      list = list.filter(w => isWeakWord(w.id, vague, missCounts, mastered, dataset));
    }

    if (priorityFilter !== 'all') {
      list = list.filter(w => (priorities[w.id] || 'none') === priorityFilter);
    }

    if (onlyWithNotes) {
      list = list.filter(w => Boolean(userNotes[w.id]?.trim()));
    }

    if (posFilter !== 'all') {
      if (isSyntax) {
        list = list.filter(w => {
          const b = getSyntaxFilterBucket(w);
          if (posFilter === 'verb') return b === 'modal_subj';
          if (posFilter === 'noun') return b === 'inf_part';
          if (posFilter === 'adj') return b === 'comp_neg';
          return b === 'clause_rel';
        });
      } else if (isIdiom) {
        list = list.filter(w => {
          const b = getIdiomFilterBucket(w.word);
          if (posFilter === 'verb') return b === 'verb';
          if (posFilter === 'noun') return b === 'be';
          if (posFilter === 'adj') return b === 'prep';
          return b === 'other';
        });
      } else {
        list = list.filter(w => {
          if (posFilter === 'verb') return /\[(?:他|自|動)\]/.test(w.meaning);
          if (posFilter === 'noun') return w.meaning.includes('[名]');
          if (posFilter === 'adj') return w.meaning.includes('[形]');
          return /\[(?:副|前|接|助|熟|代|間)\]/.test(w.meaning);
        });
      }
    }

    if (deferredSearchQuery.trim()) {
      const q = deferredSearchQuery.toLowerCase().trim();
      const numMatch = Number(q);
      list = list.filter(w => {
        if (!Number.isNaN(numMatch) && String(w.id) === q) return true;
        if (
          w.word.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q) ||
          (w.example || '').toLowerCase().includes(q) ||
          (w.exampleJp || '').toLowerCase().includes(q) ||
          String(w.id).includes(q) ||
          (userNotes[w.id] || '').toLowerCase().includes(q)
        ) {
          return true;
        }
        if (isSyntax) {
          const sIns = getSyntaxInsights(w);
          return (
            sIns.topic.toLowerCase().includes(q) ||
            sIns.patternLabel.toLowerCase().includes(q) ||
            sIns.memoryTip.toLowerCase().includes(q) ||
            sIns.examTip.toLowerCase().includes(q) ||
            sIns.synonyms.some(s => s.phrase.toLowerCase().includes(q) || s.meaning.toLowerCase().includes(q)) ||
            sIns.antonyms.some(a => a.phrase.toLowerCase().includes(q) || a.meaning.toLowerCase().includes(q))
          );
        }
        if (isIdiom) {
          const iIns = getIdiomInsights(w);
          return (
            iIns.topic.toLowerCase().includes(q) ||
            iIns.patternLabel.toLowerCase().includes(q) ||
            iIns.memoryTip.toLowerCase().includes(q) ||
            iIns.synonyms.some(s => s.phrase.toLowerCase().includes(q) || s.meaning.toLowerCase().includes(q)) ||
            iIns.antonyms.some(a => a.phrase.toLowerCase().includes(q) || a.meaning.toLowerCase().includes(q))
          );
        }
        const ins = getWordInsights(w);
        return (
          ins.topic.toLowerCase().includes(q) ||
          ins.memoryTip.toLowerCase().includes(q) ||
          ins.grammarNote.toLowerCase().includes(q) ||
          ins.derivatives.some(d => d.word.toLowerCase().includes(q) || d.meaning.toLowerCase().includes(q)) ||
          ins.idioms.some(idItem => idItem.phrase.toLowerCase().includes(q) || idItem.meaning.toLowerCase().includes(q)) ||
          ins.contrasts.some(ct => ct.pair.toLowerCase().includes(q) || ct.note.toLowerCase().includes(q)) ||
          ins.affixes.some(ax => ax.token.toLowerCase().includes(q) || ax.meaning.toLowerCase().includes(q))
        );
      });
    }

    if (sortMode === 'id_desc') {
      return [...list].sort((a, b) => b.id - a.id);
    }
    if (sortMode === 'alpha') {
      return [...list].sort((a, b) => stripWordMarkup(a.word).localeCompare(stripWordMarkup(b.word)));
    }
    if (sortMode === 'most_missed') {
      return [...list].sort(
        (a, b) => Number(missCounts[b.id] || 0) - Number(missCounts[a.id] || 0) || a.id - b.id
      );
    }
    if (sortMode === 'priority_desc') {
      const rank = (p?: WordPriority) => (p === 'high' ? 3 : p === 'medium' ? 2 : p === 'low' ? 1 : 0);
      return [...list].sort(
        (a, b) => rank(priorities[b.id]) - rank(priorities[a.id]) || a.id - b.id
      );
    }
    if (sortMode === 'random') {
      // Deterministic Fisher-Yates using shuffleSeed so list stays stable while toggling mastery
      const arr = [...list];
      let seed = shuffleSeed * 9301 + 49297;
      for (let i = arr.length - 1; i > 0; i--) {
        seed = (seed * 9301 + 49297) % 233280;
        const j = Math.floor((seed / 233280) * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }
    return list;
  }, [partBaseWords, statusFilter, priorityFilter, priorities, onlyWithNotes, posFilter, deferredSearchQuery, mastered, vague, missCounts, userNotes, sortMode, shuffleSeed, isIdiom, isSyntax, dataset]);

  const audioPlayableItems: AudioPlayableItem[] = useMemo(() => {
    if (!isAudioPlayerActive) return [];
    return filteredWords.map(w => ({
      id: w.id,
      primaryEn: stripWordMarkup(w.word)
        .replace(/(?:感情を表す)?(?:過去分詞|比較級|形容詞|名詞|動詞|金額|時間|人|前置詞句|数詞)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
      secondaryEn: w.example ? stripWordMarkup(w.example) : undefined,
      meaningJp: stripWordMarkup(w.meaning),
      subLabel: isSyntax
        ? getSyntaxInsights(w).patternLabel
        : isIdiom
        ? getIdiomInsights(w).patternLabel
        : getWordPhonetic(w) || `No.${w.id}`,
    }));
  }, [filteredWords, isIdiom, isSyntax, isAudioPlayerActive]);

  const handleBulkStatus = (targetStatus: WordStatus) => {
    const ids = filteredWords.map(w => w.id);
    const changed = bulkSetWordsStatus(ids, targetStatus, dataset);
    setMastered(new Set(getMasteredWords(dataset)));
    setVague(new Set(getVagueWords(dataset)));
    onMasteryChanged();
    if (!isIdiom && !isSyntax) autoSyncLeaderboardToSheet();
    const label = targetStatus === 'mastered' ? '習得済' : targetStatus === 'vague' ? '微妙' : '未暗記';
    showToast(changed > 0 ? `${changed}${unitLabel}を「${label}」に更新しました` : `すでにすべて「${label}」です`);
  };

  const handleBulkPriority = (targetPriority: WordPriority) => {
    const ids = filteredWords.map(w => w.id);
    if (ids.length === 0) return;
    const changed = bulkSetWordPriority(ids, targetPriority, dataset);
    setPriorities(getWordPriorities(dataset));
    const label =
      targetPriority === 'high'
        ? '重要度・高'
        : targetPriority === 'medium'
        ? '重要度・中'
        : targetPriority === 'low'
        ? '重要度・低'
        : '重要度を解除';
    showToast(
      changed > 0 ? `${changed}${unitLabel}を「${label}」に設定しました` : `すでにすべて「${label}」です`
    );
  };

  const handleBulkBookmark = () => {
    const ids = filteredWords.map(w => w.id);
    const added = bulkAddWordBookmarks(ids, dataset);
    setBookmarks(new Set(getWordBookmarks(dataset)));
    showToast(added > 0 ? `${added}${unitLabel}を要復習スターに追加しました` : 'すべてすでに要復習に登録済みです');
  };

  const handleCopyFilteredCsv = async () => {
    if (filteredWords.length === 0) return;
    const csv = isSyntax
      ? generateSyntaxCsvString(filteredWords)
      : isIdiom
      ? generateIdiomCsvString(filteredWords)
      : generateCsvString(filteredWords);
    try {
      await navigator.clipboard.writeText(csv);
      showToast(`${filteredWords.length}${unitLabel}のCSVをコピーしました`);
    } catch {
      showToast('クリップボードへのコピーに失敗しました');
    }
  };

  const handleDownloadFilteredCsv = () => {
    if (filteredWords.length === 0) return;
    const csv = isSyntax
      ? generateSyntaxCsvString(filteredWords)
      : isIdiom
      ? generateIdiomCsvString(filteredWords)
      : generateCsvString(filteredWords);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leapest_${isSyntax ? 'syntax' : isIdiom ? 'idioms' : 'words'}_${filteredWords.length}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`${filteredWords.length}${unitLabel}のCSVを保存しました`);
  };

  const visibleWords = useMemo(() => filteredWords.slice(0, displayLimit), [filteredWords, displayLimit]);

  const activePartDef = activeParts.find(p => p.id === selectedPart);
  const startRangeForAction = activePartDef ? activePartDef.start : 1;
  const endRangeForAction = activePartDef ? activePartDef.end : words.length;

  const masteredRatio =
    partBaseWords.length > 0 ? Math.round((partMasteredCount / partBaseWords.length) * 100) : 0;
  const activeFilterCount =
    (selectedPart !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (priorityFilter !== 'all' ? 1 : 0) +
    (onlyWithNotes ? 1 : 0) +
    (posFilter !== 'all' ? 1 : 0) +
    (sortMode !== 'id_asc' ? 1 : 0);

  const scopeDisplayLabel = activeCustomList
    ? `マイリスト: ${activeCustomList.name}`
    : selectedPart === 'bookmarked'
    ? '要復習スター'
    : activePartDef
    ? activePartDef.name
    : isSyntax
    ? '絞り込み構文帳'
    : isIdiom
    ? '絞り込み熟語帳'
    : '絞り込み単語帳';

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col transition-colors duration-200 relative z-10 overflow-x-hidden">
      {/* Compact Single-Row Top Bar */}
      <header className="sticky top-0 z-30 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF]/92 dark:bg-[#120D1D]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={onBackToHome}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer shrink-0"
              title="ホームに戻る"
              aria-label="ホームに戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest ロゴ"
                className="hidden sm:block w-9 h-9 rounded-full object-cover shadow-sm border-2 border-purple-300/70 dark:border-purple-600/60 shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-[#241738] dark:text-white leading-none truncate">
                  <span className="sm:hidden">{isSyntax ? '英語構文帳' : isIdiom ? '英熟語帳' : '単語帳'}</span>
                  <span className="hidden sm:inline">{isSyntax ? 'Leapest 英語構文図鑑' : isIdiom ? 'Leapest 英熟語図鑑' : 'Leapest 単語図鑑'}</span>
                </h1>
                <p className="text-[11px] font-mono text-[#5D4B7A] dark:text-purple-300/75 mt-0.5 truncate tabular-nums">
                  暗記 {mastered.size}/{words.length}
                </p>
              </div>
            </div>
          </div>

          {/* Compact Action Bar (desktop keeps all actions; mobile shows Timer + Menu only) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenGrammar && (
              <button
                type="button"
                onClick={onOpenGrammar}
                className="hidden sm:flex px-2.5 py-2 rounded-xl border border-[#C9A45C]/65 bg-[#FAF4E8] dark:bg-[#23193A] hover:border-purple-500 text-purple-800 dark:text-[#E4C988] text-xs font-extrabold items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                title="論表例文リスト・文法演習へ切替"
              >
                <BookOpenCheck className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">論表例文</span>
              </button>
            )}

            <button
              onClick={() => setIsPrintModalOpen(true)}
              className="hidden sm:flex px-2.5 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-200 text-xs font-bold items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              title={`選択範囲から${bookNoun}帳PDF・小テストPDFを作成`}
              aria-label="PDF作成・小テスト"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden lg:inline">PDF・小テスト</span>
            </button>

            <button
              onClick={() =>
                onStartQuizWithWords(
                  startRangeForAction,
                  endRangeForAction,
                  statusFilter === 'unmemorized',
                  activeCustomList?.id,
                  dataset
                )
              }
              className="hidden sm:flex px-3 py-2 rounded-xl bg-[#2D1F4B] dark:bg-purple-400 hover:opacity-90 text-purple-50 dark:text-[#170F29] text-xs font-bold items-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap shrink-0"
              title={statusFilter === 'unmemorized' ? '未暗記でクエスト' : 'この範囲でクエスト'}
              aria-label="クエスト"
            >
              <Gamepad2 className="w-4 h-4" />
              <span className="hidden md:inline">クエスト</span>
            </button>

            <button
              onClick={() =>
                onStartWithRange(
                  startRangeForAction,
                  endRangeForAction,
                  statusFilter === 'unmemorized',
                  activeCustomList?.id,
                  dataset
                )
              }
              className="h-9 px-3 sm:h-auto sm:px-3 sm:py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap shrink-0"
              title={statusFilter === 'unmemorized' ? '未暗記タイマー開始' : 'タイマー開始'}
              aria-label="タイマー開始"
            >
              <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
              <span className="sm:hidden">学習</span>
              <span className="hidden md:inline">タイマー</span>
            </button>

            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="h-9 w-9 sm:h-auto sm:w-auto sm:px-3 sm:py-2 rounded-xl border border-[#C9A45C]/70 bg-[#2D1F4B] hover:bg-[#3A2860] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                aria-label="メニューを開く"
              >
                <Menu className="w-4 h-4 text-[#E4C988]" />
                <span className="hidden sm:inline">メニュー</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8 space-y-4">
        {/* Dataset Switcher: 英単語 (LEAP) / 英熟語 / 英語構文 */}
        {onChangeDataset && (idioms.length > 0 || syntaxItems.length > 0) && (
          <div className="flex items-center gap-2">
            <div className="flex w-full sm:w-auto sm:inline-flex p-1 rounded-2xl bg-white/90 dark:bg-[#1B142B]/90 border border-purple-200/90 dark:border-purple-800/60 shadow-sm">
              <button
                type="button"
                onClick={() => onChangeDataset('words')}
                className={`flex-1 sm:flex-none justify-center px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                  !isIdiom && !isSyntax
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-[#5D4B7A] dark:text-purple-200/80 hover:text-[#241738] dark:hover:text-white'
                }`}
              >
                <span>英単語</span>
                <span className={`font-mono text-[11px] tabular-nums ${!isIdiom && !isSyntax ? 'text-purple-100' : 'text-purple-500 dark:text-purple-400'}`}>
                  {leapWords.length}
                </span>
              </button>
              {idioms.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeDataset('idioms')}
                  className={`flex-1 sm:flex-none justify-center px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                    isIdiom
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-[#5D4B7A] dark:text-purple-200/80 hover:text-[#241738] dark:hover:text-white'
                  }`}
                >
                  <span>英熟語</span>
                  <span className={`font-mono text-[11px] tabular-nums ${isIdiom ? 'text-purple-100' : 'text-purple-500 dark:text-purple-400'}`}>
                    {idioms.length}
                  </span>
                </button>
              )}
              {syntaxItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeDataset('syntax')}
                  className={`flex-1 sm:flex-none justify-center px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                    isSyntax
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-[#5D4B7A] dark:text-purple-200/80 hover:text-[#241738] dark:hover:text-white'
                  }`}
                >
                  <span>英語構文</span>
                  <span className={`font-mono text-[11px] tabular-nums ${isSyntax ? 'text-purple-100' : 'text-purple-500 dark:text-purple-400'}`}>
                    {syntaxItems.length}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Compact Search + Filter Toggle + 3-Mode Switcher */}
        <section className="relative animate-card-enter bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/50 rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-md space-y-3">
          <div className="flex flex-col md:flex-row gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-purple-500 dark:text-purple-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setDisplayLimit(viewMode === 'list' ? 150 : 80);
                }}
                placeholder={
                  isSyntax
                    ? '構文・意味・似た構文・対義構文・例文・No.を検索...'
                    : isIdiom
                    ? '英熟語・意味・言い換え・対義熟語・例文・No.を検索...'
                    : '単語・意味・派生語・熟語・No.を検索...'
                }
                className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-purple-50/70 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/60 focus:border-purple-500 text-xs sm:text-sm text-[#241738] dark:text-white placeholder-[#7D6B99] dark:placeholder-purple-200/40 outline-none transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#5D4B7A] hover:text-purple-700 dark:text-purple-300 transition cursor-pointer"
                  aria-label="検索をクリア"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Filter Drawer Toggle + Mobile Tools Toggle + View Mode Switcher */}
            <div className="flex items-center justify-between md:justify-end gap-1.5 sm:gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsFilterOpen(prev => {
                      const next = !prev;
                      if (next) setIsMobileToolsOpen(false);
                      return next;
                    });
                  }}
                  aria-expanded={isFilterOpen}
                  className={`h-9 sm:h-auto px-3 py-1.5 sm:py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    isFilterOpen || activeFilterCount > 0
                      ? 'bg-purple-600 border-purple-500 text-white shadow-sm'
                      : 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>絞り込み</span>
                  {activeFilterCount > 0 && (
                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-md bg-white/25 text-white">
                      {activeFilterCount}
                    </span>
                  )}
                  <span className="hidden sm:inline-flex">
                    {isFilterOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>

                {/* Mobile-only compact toggle for Red-Sheet, Audio Player, Quiz, Exam, Lists, PDF */}
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileToolsOpen(prev => {
                      const next = !prev;
                      if (next) setIsFilterOpen(false);
                      return next;
                    });
                  }}
                  aria-expanded={isMobileToolsOpen}
                  className={`sm:hidden h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    isMobileToolsOpen || concealMode !== 'none' || isAudioPlayerActive || isListManagerOpen
                      ? 'bg-rose-500 border-rose-500 text-white shadow-sm'
                      : 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200'
                  }`}
                >
                  {concealMode !== 'none' ? <EyeOff className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
                  <span>シート・ツール</span>
                </button>
              </div>

              {/* 3-Mode View Switcher: 詳細 / 標準 / 一覧 (icons only on mobile to keep single clean row) */}
              <div
                className="inline-flex p-0.5 rounded-xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/60"
                role="group"
                aria-label="表示モード切替"
              >
                {(
                  [
                    { id: 'detailed', label: '詳細', Icon: FileText },
                    { id: 'standard', label: '標準', Icon: LayoutGrid },
                    { id: 'list', label: '一覧', Icon: List },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = viewMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleChangeViewMode(id)}
                      aria-label={label}
                      title={label}
                      className={`h-8 w-8 sm:h-auto sm:w-auto sm:px-3 sm:py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
                        active
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'text-[#5D4B7A] dark:text-purple-200/80 hover:text-[#241738] dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* One-Tap Quick Filter Tabs: すべて / 未暗記 / 弱点単語 / お気に入り */}
          <div
            className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 -mx-1 px-1"
            role="tablist"
            aria-label="クイック絞り込み"
          >
            {(
              [
                {
                  id: 'all',
                  label: 'すべて',
                  count: quickTabCounts.all,
                  active: selectedPart !== 'bookmarked' && !selectedPart.startsWith('custom:') && statusFilter === 'all',
                  activeCls: 'bg-[#2D1F4B] dark:bg-purple-400 border-[#2D1F4B] dark:border-purple-300 text-purple-50 dark:text-[#170F29] shadow-sm',
                  idleCls: 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400',
                  countActiveCls: 'bg-white/20 dark:bg-[#170F29]/15 text-purple-50 dark:text-[#170F29]',
                  countIdleCls: 'bg-purple-200/60 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300',
                  Icon: null,
                  onClick: () => {
                    if (selectedPart === 'bookmarked' || selectedPart.startsWith('custom:')) setSelectedPart('all');
                    setStatusFilter('all');
                    setDisplayLimit(viewMode === 'list' ? 150 : 80);
                  },
                },
                {
                  id: 'unmemorized',
                  label: '未暗記',
                  count: quickTabCounts.unmemorized,
                  active: selectedPart !== 'bookmarked' && statusFilter === 'unmemorized',
                  activeCls: 'bg-purple-600 border-purple-500 text-white shadow-sm',
                  idleCls: 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400',
                  countActiveCls: 'bg-white/25 text-white',
                  countIdleCls: 'bg-purple-200/60 dark:bg-purple-900/60 text-[#5D4B7A] dark:text-purple-300',
                  Icon: X,
                  onClick: () => {
                    if (selectedPart === 'bookmarked') setSelectedPart('all');
                    setStatusFilter('unmemorized');
                    setDisplayLimit(viewMode === 'list' ? 150 : 80);
                  },
                },
                {
                  id: 'weak',
                  label: '弱点単語',
                  count: quickTabCounts.weak,
                  active: selectedPart !== 'bookmarked' && statusFilter === 'weak',
                  activeCls: 'bg-rose-600 border-rose-600 text-white shadow-sm',
                  idleCls: 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/90 dark:border-rose-800/60 text-rose-800 dark:text-rose-200 hover:border-rose-400',
                  countActiveCls: 'bg-white/25 text-white',
                  countIdleCls: 'bg-rose-200/70 dark:bg-rose-900/60 text-rose-700 dark:text-rose-200',
                  Icon: Target,
                  onClick: () => {
                    if (selectedPart === 'bookmarked') setSelectedPart('all');
                    setStatusFilter('weak');
                    setDisplayLimit(viewMode === 'list' ? 150 : 80);
                  },
                },
                {
                  id: 'bookmarked',
                  label: 'お気に入り',
                  count: quickTabCounts.bookmarked,
                  active: selectedPart === 'bookmarked',
                  activeCls: 'bg-amber-500 border-amber-500 text-white shadow-sm',
                  idleCls: 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/90 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 hover:border-amber-400',
                  countActiveCls: 'bg-white/25 text-white',
                  countIdleCls: 'bg-amber-200/70 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200',
                  Icon: Star,
                  onClick: () => {
                    setSelectedPart('bookmarked');
                    setStatusFilter('all');
                    setDisplayLimit(viewMode === 'list' ? 150 : 80);
                  },
                },
              ] as const
            ).map(tab => {
              const Icon = tab.Icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={tab.active}
                  onClick={tab.onClick}
                  className={`h-8 sm:h-9 px-3 sm:px-3.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    tab.active ? tab.activeCls : tab.idleCls
                  }`}
                >
                  {Icon && (
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        tab.id === 'bookmarked' ? 'fill-current' : ''
                      }`}
                    />
                  )}
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded-md tabular-nums leading-none ${
                      tab.active ? tab.countActiveCls : tab.countIdleCls
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* One-Tap Custom Word List Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
            <span className="text-[11px] font-bold text-[#6D5B8A] dark:text-purple-300/80 whitespace-nowrap shrink-0 flex items-center gap-1 pr-0.5">
              <FolderPlus className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              <span>マイリスト:</span>
            </span>
            {customLists.map(list => {
              const listKey = `custom:${list.id}`;
              const active = selectedPart === listKey;
              return (
                <button
                  key={list.id}
                  type="button"
                  onClick={() => {
                    setSelectedPart(active ? 'all' : listKey);
                    setStatusFilter('all');
                    setDisplayLimit(viewMode === 'list' ? 150 : 80);
                  }}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-violet-600 border-violet-500 text-white shadow-xs'
                      : 'bg-white/85 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                  }`}
                >
                  <span>{list.name}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-violet-100' : 'text-[#7A6699] dark:text-purple-300/80'
                    }`}
                  >
                    {list.wordIds.length}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setIsListManagerOpen(true)}
              className="h-7 px-2.5 rounded-lg border border-dashed border-purple-300 dark:border-purple-700 bg-purple-50/60 dark:bg-[#1E1535] hover:border-purple-500 text-[11px] font-bold text-purple-700 dark:text-purple-300 inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{customLists.length === 0 ? '+ リストを作成' : '+ 管理'}</span>
            </button>
          </div>

          {/* Mobile-Only Expandable Sheet & Tools Drawer */}
          {isMobileToolsOpen && (
            <div className="sm:hidden pt-3 border-t border-purple-100 dark:border-purple-900/40 space-y-3 animate-card-enter">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/85">
                    {concealMode === 'none' ? <Eye className="w-3.5 h-3.5 text-purple-500" /> : <EyeOff className="w-3.5 h-3.5 text-rose-500" />}
                    <span>暗記シート</span>
                  </span>
                  {concealMode !== 'none' && peekIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        playRedSheetSlideSound(false);
                        setPeekIds(new Set());
                      }}
                      className="text-[11px] font-bold text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      すべて隠す
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/60">
                  {(
                    [
                      { id: 'none', label: '通常' },
                      { id: 'meaning', label: '意味隠し' },
                      { id: 'word', label: isSyntax ? '構文隠し' : isIdiom ? '熟語隠し' : '単語隠し' },
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleChangeConcealMode(opt.id)}
                      className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        concealMode === opt.id
                          ? opt.id === 'none'
                            ? 'bg-white dark:bg-[#1B142B] text-[#241738] dark:text-white shadow-xs'
                            : 'bg-rose-500 text-white shadow-xs'
                          : 'text-[#5D4B7A] dark:text-purple-200/80'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onStartQuizWithWords(
                      startRangeForAction,
                      endRangeForAction,
                      statusFilter === 'unmemorized',
                      activeCustomList?.id,
                      dataset
                    )
                  }
                  className="py-2.5 px-3 rounded-xl bg-[#2D1F4B] dark:bg-purple-400 text-purple-50 dark:text-[#170F29] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                  <span>クエスト</span>
                </button>

                <button
                  type="button"
                  disabled={filteredWords.length === 0}
                  onClick={() => setIsAudioPlayerActive(prev => !prev)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                    isAudioPlayerActive
                      ? 'bg-purple-600 border-purple-600 text-white'
                      : 'border-purple-200 dark:border-purple-800/60 bg-purple-50/85 dark:bg-[#251B3D] text-purple-800 dark:text-purple-200'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAudioPlayerActive ? '音声を閉じる' : '連続音声'}</span>
                </button>

                {onOpenExamWithScope && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenExamWithScope({
                        start: startRangeForAction,
                        end: endRangeForAction,
                        customListId: activeCustomList?.id,
                        onlyWeak: statusFilter === 'weak',
                        dataset,
                      })
                    }
                    className="py-2.5 px-3 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/85 dark:bg-[#251B3D] text-xs font-bold text-purple-800 dark:text-purple-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                    <span>この範囲で模試</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsListManagerOpen(prev => !prev)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    isListManagerOpen || activeCustomList
                      ? 'bg-purple-600 border-purple-600 text-white'
                      : 'border-purple-200 dark:border-purple-800/60 bg-purple-50/85 dark:bg-[#251B3D] text-purple-800 dark:text-purple-200'
                  }`}
                >
                  <FolderHeart className="w-3.5 h-3.5 shrink-0" />
                  <span>マイリスト ({customLists.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="py-2.5 px-3 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] text-xs font-bold text-purple-700 dark:text-purple-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>PDF・小テスト</span>
                </button>

                {onOpenGrammar && (
                  <button
                    type="button"
                    onClick={onOpenGrammar}
                    className="py-2.5 px-3 rounded-xl border border-[#C9A45C]/65 bg-[#FAF4E8] dark:bg-[#23193A] text-xs font-bold text-purple-800 dark:text-[#E4C988] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>論表例文</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Quick Convenience Bar (Desktop & Tablet): Red-Sheet Conceal + Continuous Audio Player */}
          <div className="hidden sm:flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-purple-100 dark:border-purple-900/40">
            {/* Red-Sheet Conceal Switcher */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/85">
                {concealMode === 'none' ? <Eye className="w-3.5 h-3.5 text-purple-500" /> : <EyeOff className="w-3.5 h-3.5 text-rose-500" />}
                <span>暗記シート:</span>
              </span>
              <div className="inline-flex p-0.5 rounded-xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/60">
                {(
                  [
                    { id: 'none', label: '通常' },
                    { id: 'meaning', label: '意味隠し' },
                    { id: 'word', label: isSyntax ? '構文隠し' : isIdiom ? '熟語隠し' : '単語隠し' },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeConcealMode(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      concealMode === opt.id
                        ? opt.id === 'none'
                          ? 'bg-white dark:bg-[#1B142B] text-[#241738] dark:text-white shadow-xs'
                          : 'bg-rose-500 text-white shadow-xs'
                        : 'text-[#5D4B7A] dark:text-purple-200/80 hover:text-[#241738] dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {concealMode !== 'none' && peekIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playRedSheetSlideSound(false);
                    setPeekIds(new Set());
                  }}
                  className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  すべて隠す
                </button>
              )}
            </div>

            {/* Continuous Audio + My Lists + PDF Tools */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setIsListManagerOpen(prev => !prev)}
                className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  isListManagerOpen || activeCustomList
                    ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                    : 'border-purple-200 dark:border-purple-800/60 bg-purple-50/85 dark:bg-[#251B3D] text-purple-800 dark:text-purple-200 hover:border-purple-400'
                }`}
              >
                <FolderHeart className="w-3.5 h-3.5" />
                <span>マイリスト ({customLists.length})</span>
              </button>

              {onOpenExamWithScope && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenExamWithScope({
                      start: startRangeForAction,
                      end: endRangeForAction,
                      customListId: activeCustomList?.id,
                      onlyWeak: statusFilter === 'weak',
                      dataset,
                    })
                  }
                  className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/85 dark:bg-[#251B3D] hover:border-purple-400 text-[11px] font-bold text-purple-800 dark:text-purple-200 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>この範囲で模試</span>
                </button>
              )}

              <button
                type="button"
                disabled={filteredWords.length === 0}
                onClick={() => setIsAudioPlayerActive(prev => !prev)}
                className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  isAudioPlayerActive
                    ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                    : 'border-purple-200 dark:border-purple-800/60 bg-purple-50/85 dark:bg-[#251B3D] hover:border-purple-400 text-purple-800 dark:text-purple-200'
                }`}
              >
                <Headphones className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAudioPlayerActive
                    ? '音声プレイヤーを閉じる'
                    : `音声・シャドーイング (${filteredWords.length}${unitLabel})`}
                </span>
              </button>
            </div>
          </div>

          {/* Custom Word Lists Manager Drawer */}
          {isListManagerOpen && (
            <div className="pt-3 border-t border-purple-100 dark:border-purple-900/50 space-y-3 animate-card-enter">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#241738] dark:text-white flex items-center gap-1.5">
                  <FolderHeart className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>自分専用の{bookNoun}リスト（マイリスト）</span>
                </div>
                <form onSubmit={handleCreateCustomList} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newListName}
                    onChange={e => setNewListName(e.target.value)}
                    placeholder="新しいリスト名 (例: 模試前チェック)"
                    maxLength={24}
                    className="px-2.5 py-1.5 rounded-xl bg-purple-50/70 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-700 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>作成</span>
                  </button>
                </form>
              </div>

              {customLists.length === 0 ? (
                <p className="text-xs text-[#5D4B7A] dark:text-purple-300/75">
                  まだリストがありません。上の入力欄から作成するか、各単語カードの「+リスト」ボタンからすぐ作成できます。
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {customLists.map(list => {
                    const active = selectedPart === `custom:${list.id}`;
                    const isRenaming = renamingListId === list.id;
                    const isDeleting = confirmDeleteListId === list.id;
                    return (
                      <div
                        key={list.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs transition ${
                          active
                            ? 'bg-purple-600 border-purple-500 text-white shadow-sm'
                            : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200'
                        }`}
                      >
                        {isRenaming ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={e => setRenameDraft(e.target.value)}
                              className="w-28 px-1.5 py-0.5 rounded bg-white text-[#241738] text-xs outline-none"
                              autoFocus
                              onKeyDown={e => {
                                if (e.key === 'Enter') handleSaveRenameList(list.id);
                                if (e.key === 'Escape') setRenamingListId(null);
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRenameList(list.id)}
                              className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[10px] font-bold cursor-pointer"
                            >
                              保存
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedPart(active ? 'all' : `custom:${list.id}`)}
                            className="font-bold cursor-pointer flex items-center gap-1"
                          >
                            <span>{list.name}</span>
                            <span className="font-mono text-[10px] opacity-80 tabular-nums">
                              ({list.wordIds.length})
                            </span>
                          </button>
                        )}

                        {!isRenaming && !isDeleting && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleBulkAddToCustomList(list.id)}
                              title={`表示中の ${filteredWords.length}語 をこのリストに追加`}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer ${
                                active
                                  ? 'bg-white/20 hover:bg-white/30 text-white'
                                  : 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 hover:bg-purple-200'
                              }`}
                            >
                              <Plus className="w-3 h-3" />
                              <span>一括追加</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingListId(list.id);
                                setRenameDraft(list.name);
                              }}
                              title="名前を変更"
                              className="p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteListId(list.id)}
                              title="リストを削除"
                              className="p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        )}

                        {isDeleting && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomList(list.id)}
                              className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              削除確定
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteListId(null)}
                              className="px-1 py-0.5 text-[10px] opacity-80 cursor-pointer"
                            >
                              取消
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Collapsible Filter, Sort & Batch Actions Panel */}
          {isFilterOpen && (
            <div className="pt-3 border-t border-purple-100 dark:border-purple-900/50 space-y-3.5 animate-card-enter">
              {/* Row 1: 3-State & Weak Word Status Filter + Notes + Reset */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap w-full sm:w-auto">
                  {(
                    [
                      { id: 'all', label: 'すべて' },
                      { id: 'unmemorized', label: `未暗記 (${partUnmemorizedCount - partVagueCount})` },
                      { id: 'vague', label: `微妙 (${partVagueCount})` },
                      { id: 'mastered', label: `習得 (${partMasteredCount})` },
                      { id: 'weak', label: `苦手 (${partWeakCount})` },
                    ] as const
                  ).map(opt => {
                    const active = statusFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setStatusFilter(opt.id);
                          setDisplayLimit(viewMode === 'list' ? 150 : 80);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? opt.id === 'weak'
                              ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                              : 'bg-purple-600 border-purple-500 text-white shadow-sm'
                            : 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                        }`}
                      >
                        {opt.id === 'weak' && <Target className="w-3.5 h-3.5" />}
                        {opt.id === 'unmemorized' && <X className="w-3.5 h-3.5" />}
                        {opt.id === 'vague' && <Triangle className="w-3.5 h-3.5" />}
                        {opt.id === 'mastered' && <Circle className="w-3.5 h-3.5" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      setOnlyWithNotes(prev => !prev);
                      setDisplayLimit(viewMode === 'list' ? 150 : 80);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                      onlyWithNotes
                        ? 'bg-purple-600 border-purple-500 text-white shadow-sm'
                        : 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                    }`}
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    <span>メモ ({Object.keys(userNotes).length})</span>
                  </button>
                </div>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPart('all');
                      setStatusFilter('all');
                      setPriorityFilter('all');
                      setOnlyWithNotes(false);
                      setPosFilter('all');
                      setSortMode('id_asc');
                    }}
                    className="text-xs font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                  >
                    条件をリセット
                  </button>
                )}
              </div>

              {/* Row 1.5: Custom Priority Filter */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap">
                <span className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/80 mr-1 whitespace-nowrap shrink-0">
                  重要度:
                </span>
                {(
                  [
                    { id: 'all', label: 'すべて' },
                    { id: 'high', label: '高' },
                    { id: 'medium', label: '中' },
                    { id: 'low', label: '低' },
                  ] as const
                ).map(opt => {
                  const active = priorityFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPriorityFilter(opt.id);
                        setDisplayLimit(viewMode === 'list' ? 150 : 80);
                      }}
                      className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? opt.id === 'high'
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : opt.id === 'medium'
                            ? 'bg-amber-500 border-amber-500 text-white'
                            : opt.id === 'low'
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-purple-600 border-purple-600 text-white'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#4B386B] dark:text-purple-200'
                      }`}
                    >
                      {opt.id === 'high' && <SignalHigh className="w-3 h-3" />}
                      {opt.id === 'medium' && <SignalMedium className="w-3 h-3" />}
                      {opt.id === 'low' && <SignalLow className="w-3 h-3" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Part Filter */}
              <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap">
                {[
                  { id: 'all', label: `すべて (${words.length})` },
                  ...activeParts.map(p => ({ id: p.id, label: `${p.shortName} (${p.start}-${p.end})` })),
                  { id: 'bookmarked', label: `要復習 (${bookmarks.size})` },
                ].map(tab => {
                  const active = selectedPart === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setSelectedPart(tab.id);
                        setDisplayLimit(viewMode === 'list' ? 150 : 80);
                      }}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#2D1F4B] dark:bg-purple-400 text-purple-50 dark:text-[#170F29] border-[#2D1F4B] dark:border-purple-300 shadow-xs'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200/80 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200/85 hover:border-purple-400'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Row 3: POS / Pattern Filter + Sort Order */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-purple-100/80 dark:border-purple-900/40">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/80">
                    {isSyntax ? '構文テーマフィルター' : isIdiom ? '熟語パターンフィルター' : '品詞フィルター'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(isSyntax
                      ? ([
                          { id: 'all', label: 'すべての型' },
                          { id: 'verb', label: '仮定・助動詞・時制' },
                          { id: 'noun', label: '不定詞・動名詞・分詞' },
                          { id: 'adj', label: '比較・否定・強調' },
                          { id: 'other', label: '関係詞・接続詞・前置詞' },
                        ] as const)
                      : isIdiom
                      ? ([
                          { id: 'all', label: '全パターン' },
                          { id: 'verb', label: '動詞型' },
                          { id: 'noun', label: 'be動詞型' },
                          { id: 'adj', label: '前置詞句' },
                          { id: 'other', label: '構文・その他' },
                        ] as const)
                      : ([
                          { id: 'all', label: '全品詞' },
                          { id: 'verb', label: '動詞' },
                          { id: 'noun', label: '名詞' },
                          { id: 'adj', label: '形容詞' },
                          { id: 'other', label: '副詞・熟語他' },
                        ] as const)
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPosFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          posFilter === opt.id
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#4B386B] dark:text-purple-200/85'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/80 flex items-center gap-1">
                    <ArrowUpDown className="w-3 h-3" />
                    <span>並び替え</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'id_asc', label: 'No.昇順' },
                        { id: 'id_desc', label: 'No.降順' },
                        { id: 'alpha', label: 'A-Z順' },
                        { id: 'priority_desc', label: '重要度順' },
                        { id: 'most_missed', label: '間違い回数順' },
                        { id: 'random', label: 'シャッフル' },
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (opt.id === 'random') {
                            setShuffleSeed(s => s + 1);
                          }
                          setSortMode(opt.id);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition cursor-pointer ${
                          sortMode === opt.id
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#4B386B] dark:text-purple-200/85'
                        }`}
                      >
                        {opt.id === 'random' && <Shuffle className="w-3 h-3" />}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Row 4: Bulk Learning Actions & CSV Export for Filtered Words */}
              <div className="pt-2 border-t border-purple-100/80 dark:border-purple-900/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={() => handleBulkStatus('mastered')}
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Circle className="w-3 h-3" />
                    <span>一括習得 ({filteredWords.length})</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={() => handleBulkStatus('vague')}
                    className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50/80 dark:bg-amber-950/40 hover:bg-amber-100 text-[11px] font-bold text-amber-800 dark:text-amber-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Triangle className="w-3 h-3" />
                    <span>一括微妙</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={() => handleBulkStatus('unmemorized')}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/60 dark:bg-rose-950/30 hover:border-rose-400 text-[11px] font-bold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>一括未暗記</span>
                  </button>
                  {!showResetAllConfirm ? (
                    <button
                      type="button"
                      onClick={() => setShowResetAllConfirm(true)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-purple-700 bg-white dark:bg-[#1E1533] hover:border-rose-400 text-[11px] font-bold text-[#4B386B] dark:text-purple-200 inline-flex items-center gap-1 cursor-pointer"
                      title="未暗記回数や状態をすべてリセット"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>未暗記を全リセット</span>
                    </button>
                  ) : (
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50/90 dark:bg-rose-950/50 px-2 py-1">
                      <button
                        type="button"
                        onClick={() => handleResetAllUnmemorized(false)}
                        className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        未暗記回数のみ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetAllUnmemorized(true)}
                        className="px-2 py-0.5 rounded bg-[#2D1F4B] hover:bg-[#3F2C69] text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        全状態もリセット
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowResetAllConfirm(false)}
                        className="px-1.5 py-0.5 text-[10px] font-bold text-[#5D4B7A] dark:text-purple-200 cursor-pointer"
                      >
                        取消
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={handleBulkBookmark}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] hover:border-purple-400 text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>一括スター</span>
                  </button>
                  <div className="inline-flex items-center gap-1 pl-1">
                    <span className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/75">一括重要度:</span>
                    {(
                      [
                        { id: 'high', label: '高' },
                        { id: 'medium', label: '中' },
                        { id: 'low', label: '低' },
                        { id: 'none', label: '解除' },
                      ] as const
                    ).map(p => (
                      <button
                        key={p.id}
                        type="button"
                        disabled={filteredWords.length === 0}
                        onClick={() => handleBulkPriority(p.id)}
                        className="px-2 py-1 rounded-lg border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#1E1533] text-[10px] font-bold text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400 disabled:opacity-40 cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={() => setIsPrintModalOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 text-[11px] font-bold text-purple-700 dark:text-purple-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    title="表示範囲から単語帳PDF・小テストPDFを作成"
                  >
                    <Printer className="w-3.5 h-3.5 text-purple-500" />
                    <span>PDF / 小テスト</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={handleCopyFilteredCsv}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    title="表示中の単語をCSV形式でコピー"
                  >
                    <Copy className="w-3.5 h-3.5 text-purple-500" />
                    <span>CSVコピー</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={handleDownloadFilteredCsv}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    title="表示中の単語をCSVファイルで保存"
                  >
                    <Download className="w-3.5 h-3.5 text-purple-500" />
                    <span>CSV保存</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Action Feedback Banner */}
          {actionToast && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5 animate-card-enter">
              <Check className="w-4 h-4 shrink-0" />
              <span>{actionToast}</span>
            </div>
          )}

          {/* Compact Mastery Summary Line */}
          <div className="pt-2 border-t border-purple-100 dark:border-purple-900/40 flex items-center justify-between gap-3 text-[11px] sm:text-xs">
            <div className="flex items-center gap-2 font-medium text-[#4B386B] dark:text-purple-200/85 min-w-0 truncate">
              <span>
                結果: <strong className="font-mono text-[#241738] dark:text-white">{filteredWords.length}{unitLabel}</strong>
              </span>
              <span className="text-purple-300 dark:text-purple-700">·</span>
              <span>
                暗記率 <strong className="font-mono text-purple-700 dark:text-purple-300">{masteredRatio}%</strong>
              </span>
              {selectedPart !== 'all' && (
                <>
                  <span className="text-purple-300 dark:text-purple-700">·</span>
                  <span className="truncate font-bold text-purple-700 dark:text-purple-300">
                    {activeCustomList
                      ? activeCustomList.name
                      : selectedPart === 'bookmarked'
                      ? '要復習'
                      : activePartDef?.shortName}
                  </span>
                </>
              )}
              {statusFilter !== 'all' && (
                <span className="font-bold text-violet-700 dark:text-purple-300 shrink-0">
                  ·{' '}
                  {statusFilter === 'weak'
                    ? '苦手抽出'
                    : statusFilter === 'vague'
                    ? '微妙のみ'
                    : statusFilter === 'mastered'
                    ? '習得のみ'
                    : '未暗記のみ'}
                </span>
              )}
              {priorityFilter !== 'all' && (
                <span className="font-bold text-purple-700 dark:text-purple-300 shrink-0">
                  · 重要度:{priorityFilter === 'high' ? '高' : priorityFilter === 'medium' ? '中' : '低'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
              {!showResetAllConfirm ? (
                <button
                  type="button"
                  onClick={() => setShowResetAllConfirm(true)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-purple-200/80 dark:border-purple-800/60 bg-white/80 dark:bg-[#1E1533] text-[10px] font-bold text-[#5D4B7A] dark:text-purple-300 hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-300 transition cursor-pointer whitespace-nowrap"
                  title="未暗記回数・状態をすべてリセット"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>未暗記リセット</span>
                </button>
              ) : (
                <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50/95 dark:bg-rose-950/60 px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => handleResetAllUnmemorized(false)}
                    className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    未暗記回数のみ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetAllUnmemorized(true)}
                    className="px-2 py-0.5 rounded bg-[#2D1F4B] hover:bg-[#3F2C69] text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    全状態も
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetAllConfirm(false)}
                    className="px-1 py-0.5 text-[10px] font-bold text-[#5D4B7A] dark:text-purple-200 cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              )}
              <div className="w-20 sm:w-44 h-2 rounded-full bg-purple-100 dark:bg-purple-950/80 overflow-hidden shrink-0">
                <div
                  className="h-full bg-gradient-to-r from-purple-400 via-violet-500 to-emerald-500 transition-all duration-500 rounded-full"
                  style={{ width: `${masteredRatio}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Empty State */}
        {visibleWords.length === 0 ? (
          <div className="text-center py-16 px-4 bg-white/90 dark:bg-[#1B142B]/90 border border-dashed border-purple-300 dark:border-purple-800 rounded-3xl space-y-3">
            <Sparkles className="w-8 h-8 text-purple-500 dark:text-purple-400 mx-auto" />
            <div className="text-base font-bold text-[#241738] dark:text-white">
              条件に一致する{bookNoun}が見つかりませんでした
            </div>
            <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70">
              ステータスフィルターや検索キーワードを変更してみてください。
            </p>
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
              >
                すべて表示する
              </button>
            )}
          </div>
        ) : viewMode === 'list' ? (
          /* VIEW MODE 3: COMPACT LIST (一覧) */
          <div key="wb-list" className="animate-view-slide-in bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/50 rounded-3xl shadow-sm overflow-hidden divide-y divide-purple-200/80 dark:divide-purple-900/50">
            <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-5 py-3 bg-purple-50/80 dark:bg-[#23193A] text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/80 uppercase tracking-wider">
              <div className="col-span-4">{isSyntax ? 'No. / 構文 / パターン' : isIdiom ? 'No. / 英熟語 / パターン' : 'No. / 英単語 / トピック'}</div>
              <div className="col-span-4">{isSyntax ? '意味・似た構文 / 対比' : isIdiom ? '意味・言い換え / 対比' : '意味・覚え方'}</div>
              <div className="col-span-4 text-right">操作・習得状況</div>
            </div>

            {visibleWords.map(w => {
              const isBookmarked = bookmarks.has(w.id);
              const isMastered = mastered.has(w.id);
              const isVague = vague.has(w.id);
              const wordStatus: WordStatus = isMastered ? 'mastered' : isVague ? 'vague' : 'unmemorized';
              const missCount = Number(missCounts[w.id] || 0);
              const wordCorrect = Number(correctCounts[w.id] || 0);
              const isHighMiss = isRepeatedlyMissed(w.id, missCounts);
              const isExpanded = expandedListIds.has(w.id);
              const isPeeked = peekIds.has(w.id);
              const hideWord = concealMode === 'word' && !isPeeked;
              const hideMeaning = concealMode === 'meaning' && !isPeeked;
              const insights = isIdiom || isSyntax ? null : getWordInsights(w);
              const idiomInsights = isIdiom ? getIdiomInsights(w) : null;
              const syntaxInsights = isSyntax ? getSyntaxInsights(w) : null;
              const topicLabel = isSyntax ? syntaxInsights!.patternLabel : isIdiom ? idiomInsights!.patternLabel : insights!.topic;
              const tipLabel = isSyntax
                ? syntaxInsights!.synonyms.length > 0
                  ? `類: ${syntaxInsights!.synonyms[0].phrase}`
                  : syntaxInsights!.memoryTip
                : isIdiom
                ? idiomInsights!.synonyms.length > 0
                  ? `類: ${idiomInsights!.synonyms[0].phrase}`
                  : idiomInsights!.memoryTip
                : insights!.memoryTip;
              const entries = parseWordEntries(w);
              const primaryMeaning = entries[0]
                ? `${entries[0].posTag ? `${entries[0].posTag} ` : ''}${entries[0].meaningText}`
                : w.meaning;

              return (
                <div
                  key={w.id}
                  id={`word-card-${w.id}`}
                  className={`cv-word-row transition-colors ${
                    activeAudioWordId === w.id
                      ? 'bg-amber-50/75 dark:bg-amber-950/35 ring-2 ring-amber-400/70'
                      : isHighMiss
                      ? 'bg-rose-50/55 dark:bg-[#2A1320]/80'
                      : isMastered
                      ? 'bg-emerald-50/35 dark:bg-[#172521]/45'
                      : isVague
                      ? 'bg-amber-50/30 dark:bg-[#251E15]/40'
                      : 'hover:bg-purple-50/40 dark:hover:bg-[#23193A]/60'
                  }`}
                >
                  {/* Mobile-only clean compact list row */}
                  <div
                    onClick={() => {
                      if (concealMode !== 'none' && !isPeeked) {
                        togglePeek(w.id);
                      } else {
                        setSelectedDetailWordId(w.id);
                      }
                    }}
                    className="sm:hidden px-3.5 py-3 space-y-2 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-purple-700/85 dark:text-purple-400 tabular-nums">
                            {w.id}
                          </span>
                          {isHighMiss && (
                            <span className="text-[10px] font-extrabold text-rose-600 dark:text-rose-400">
                              · 要注意
                            </span>
                          )}
                          {priorities[w.id] && priorities[w.id] !== 'none' && (
                            <span className="inline-flex">
                              <WordPriorityBadge priority={priorities[w.id]} />
                            </span>
                          )}
                        </div>
                        {hideWord ? (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              togglePeek(w.id);
                            }}
                            className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl red-sheet-film text-white text-xs font-bold cursor-pointer shadow-xs overflow-hidden"
                          >
                            <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                            <Eye className="w-3.5 h-3.5 relative z-10" />
                            <span className="relative z-10">タップして表示</span>
                          </button>
                        ) : (
                          <div className="font-extrabold text-[15px] leading-snug text-[#241738] dark:text-white break-words">
                            <RichBoldText text={w.word} />
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => speakWord(w.word)}
                          className="h-9 w-9 rounded-xl border border-purple-200/80 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 flex items-center justify-center cursor-pointer"
                          aria-label="発音"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleListExpand(w.id)}
                          className="h-9 w-9 rounded-xl border border-purple-200/80 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-[#5D4B7A] dark:text-purple-300 flex items-center justify-center cursor-pointer"
                          aria-label="例文・詳細を展開"
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {hideMeaning ? (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          togglePeek(w.id);
                        }}
                        className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl red-sheet-film text-white text-xs font-bold cursor-pointer shadow-xs overflow-hidden"
                      >
                        <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                        <Eye className="w-3.5 h-3.5 relative z-10" />
                        <span className="relative z-10">タップして意味を表示</span>
                      </button>
                    ) : (
                      <div className="text-[13px] font-medium text-[#463363] dark:text-purple-100/90 leading-snug line-clamp-2">
                        <RichBoldText
                          text={primaryMeaning}
                          boldClassName="font-extrabold text-purple-800 dark:text-purple-300"
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-0.5" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(w.id)}
                        className={`h-8 px-2 rounded-lg border inline-flex items-center gap-1 text-[11px] font-bold transition cursor-pointer ${
                          isBookmarked
                            ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-700 dark:text-purple-200'
                            : 'border-purple-200/80 dark:border-purple-800/60 text-purple-400'
                        }`}
                        aria-label="要復習スター"
                      >
                        <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                      <WordStatusButtons
                        wordId={w.id}
                        status={wordStatus}
                        missCount={missCount}
                        correctCount={wordCorrect}
                        onSelectStatus={handleSelectStatus}
                        onResetUnmemorized={handleResetWordUnmemorized}
                        size="xs"
                        showLabels={false}
                      />
                    </div>
                  </div>

                  {/* Desktop/Tablet 12-column list row (preserved unchanged) */}
                  <div
                    onClick={() => {
                      if (concealMode !== 'none' && !isPeeked) {
                        togglePeek(w.id);
                      } else {
                        setSelectedDetailWordId(w.id);
                      }
                    }}
                    className="hidden sm:grid sm:grid-cols-12 px-5 py-3 gap-3 items-center cursor-pointer"
                  >
                    <div className="sm:col-span-4 min-w-0 flex items-center justify-start gap-2.5">
                      <div className="flex flex-col items-start gap-0.5 shrink-0 w-16">
                        <span className="font-mono text-xs font-bold text-purple-700 dark:text-purple-400 tabular-nums">
                          {w.id}
                        </span>
                        {isHighMiss && (
                          <span className="text-[9px] font-extrabold px-1 rounded bg-rose-600 text-white">
                            要注意
                          </span>
                        )}
                        <WordPriorityBadge priority={priorities[w.id] || 'none'} />
                      </div>
                      <div className="min-w-0 flex-1">
                        {hideWord ? (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              togglePeek(w.id);
                            }}
                            className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl red-sheet-film text-white text-xs font-bold cursor-pointer shadow-xs overflow-hidden animate-red-sheet-enter hover:scale-[1.02] active:scale-[0.98] transition"
                            title="赤シートをスライドして英単語を表示"
                          >
                            <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                            <Eye className="w-3.5 h-3.5 relative z-10" />
                            <span className="relative z-10">赤シート: 英単語</span>
                          </button>
                        ) : (
                          <>
                            <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setSelectedDetailWordId(w.id);
                                }}
                                title="タップして全画面で詳細を表示"
                                className="text-left font-extrabold text-sm sm:text-base text-[#241738] dark:text-white hover:text-purple-700 dark:hover:text-purple-300 transition truncate max-w-full cursor-pointer"
                              >
                                <RichBoldText text={w.word} />
                              </button>
                              {!isIdiom && !isSyntax && (
                                <span className="font-ipa text-[11px] font-medium text-purple-600/90 dark:text-purple-300/85 truncate">
                                  {getWordPhonetic(w)}
                                </span>
                              )}
                            </div>
                            <div className="hidden sm:flex items-center gap-1 text-[10px] font-medium text-[#6D5B8A] dark:text-purple-300/70 truncate">
                              <Tag className="w-2.5 h-2.5 text-purple-500 shrink-0" />
                              <span className="truncate">{topicLabel}</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="sm:col-span-4 min-w-0 space-y-0.5">
                      {hideMeaning ? (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            togglePeek(w.id);
                          }}
                          className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl red-sheet-film text-white text-xs font-bold cursor-pointer shadow-xs overflow-hidden animate-red-sheet-enter hover:scale-[1.02] active:scale-[0.98] transition"
                          title="赤シートをスライドして意味を表示"
                        >
                          <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                          <Eye className="w-3.5 h-3.5 relative z-10" />
                          <span className="relative z-10">赤シート: 意味</span>
                        </button>
                      ) : (
                        <>
                          <div className="text-xs sm:text-sm font-semibold text-[#362552] dark:text-purple-50 truncate">
                            <RichBoldText
                              text={primaryMeaning}
                              boldClassName="font-extrabold text-purple-800 dark:text-purple-300"
                            />
                          </div>
                          <div className="hidden sm:flex text-[11px] text-[#5D4B7A] dark:text-purple-200/70 truncate items-center gap-1">
                            <Lightbulb className="w-3 h-3 text-violet-500 shrink-0" />
                            <span className="truncate">{tipLabel}</span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="sm:col-span-4 flex items-center justify-end gap-1 flex-wrap" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setSelectedDetailWordId(w.id)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100/70 transition cursor-pointer"
                        title="全画面で詳細を見る"
                        aria-label="全画面表示"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100/70 transition cursor-pointer"
                        title="発音"
                        aria-label="発音"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(w.id)}
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isBookmarked
                            ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                            : 'border-purple-200 dark:border-purple-800/60 text-purple-400'
                        }`}
                        title="要復習"
                        aria-label="要復習"
                      >
                        <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                      <WordStatusButtons
                        wordId={w.id}
                        status={wordStatus}
                        missCount={missCount}
                        correctCount={wordCorrect}
                        onSelectStatus={handleSelectStatus}
                        onResetUnmemorized={handleResetWordUnmemorized}
                        size="xs"
                        showLabels={false}
                      />
                      <button
                        type="button"
                        onClick={() => setListPickerWordId(prev => (prev === w.id ? null : w.id))}
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          customLists.some(l => l.wordIds.includes(w.id))
                            ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-700 dark:text-purple-300'
                            : 'border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100/70'
                        }`}
                        title="マイリストに追加/削除"
                        aria-label="マイリスト"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleListExpand(w.id)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100/70 transition cursor-pointer"
                        title="詳細・備考を展開"
                        aria-label="展開"
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {listPickerWordId === w.id && (
                    <div
                      className="px-4 sm:px-6 py-2 bg-purple-50/75 dark:bg-[#23193A] border-t border-purple-200/70 dark:border-purple-800/50 flex flex-wrap items-center gap-1.5"
                      onClick={e => e.stopPropagation()}
                    >
                      <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 mr-1">
                        リストに登録:
                      </span>
                      {customLists.map(list => {
                        const inList = list.wordIds.includes(w.id);
                        return (
                          <button
                            key={list.id}
                            type="button"
                            onClick={() => handleToggleWordInList(list.id, w.id)}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                              inList
                                ? 'bg-purple-600 border-purple-500 text-white'
                                : 'bg-white dark:bg-[#161024] border-purple-200 dark:border-purple-700 text-[#4B386B] dark:text-purple-200'
                            }`}
                          >
                            {inList ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                            <span>{list.name}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => handleQuickCreateAndAddWord(w.id)}
                        className="px-2 py-1 rounded-lg border border-dashed border-purple-400 text-[11px] font-bold text-purple-700 dark:text-purple-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>新規リスト作成</span>
                      </button>
                    </div>
                  )}

                  {isExpanded && (
                    <div className="px-4 sm:px-6 pb-4 pt-2 bg-purple-50/35 dark:bg-[#161024] space-y-2.5">
                      <div className="flex justify-end">
                        <WordPriorityControl
                          wordId={w.id}
                          priority={priorities[w.id] || 'none'}
                          onChangePriority={handleChangePriority}
                          size="xs"
                        />
                      </div>
                      <WordEntriesCard
                        item={w}
                        dataset={dataset}
                        showMeaning={true}
                        showExamples={true}
                        showInsights={true}
                        customNote={userNotes[w.id]}
                        isHidden={hideMeaning}
                        onReveal={() => togglePeek(w.id)}
                        compact={true}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : viewMode === 'detailed' ? (
          /* VIEW MODE 1: DETAILED (詳細) */
          <div key="wb-detailed" className="animate-view-slide-in grid grid-cols-1 gap-5">
            {visibleWords.map(w => {
              const isBookmarked = bookmarks.has(w.id);
              const isMastered = mastered.has(w.id);
              const isVague = vague.has(w.id);
              const wordStatus: WordStatus = isMastered ? 'mastered' : isVague ? 'vague' : 'unmemorized';
              const missCount = Number(missCounts[w.id] || 0);
              const wordCorrect = Number(correctCounts[w.id] || 0);
              const isHighMiss = isRepeatedlyMissed(w.id, missCounts);
              const isPop = recentToggledId === w.id;
              const isPeeked = peekIds.has(w.id);
              const hideWord = concealMode === 'word' && !isPeeked;
              const hideMeaning = concealMode === 'meaning' && !isPeeked;
              const insights = isIdiom || isSyntax ? null : getWordInsights(w);
              const idiomInsights = isIdiom ? getIdiomInsights(w) : null;
              const syntaxInsights = isSyntax ? getSyntaxInsights(w) : null;
              const isEditingNote = editingNoteId === w.id;

              return (
                <div
                  key={w.id}
                  id={`word-card-${w.id}`}
                  className={`cv-word-card relative rounded-2xl sm:rounded-3xl border p-4 sm:p-6 shadow-sm transition-all space-y-3 sm:space-y-4 overflow-hidden ${
                    isPop ? 'animate-pop-spring' : ''
                  } ${
                    activeAudioWordId === w.id
                      ? 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-500 ring-2 ring-amber-400/60'
                      : isHighMiss
                      ? 'bg-rose-50/55 dark:bg-[#2A1320]/80 border-rose-400/90 dark:border-rose-700'
                      : isMastered
                      ? 'bg-emerald-50/45 dark:bg-[#172521]/65 border-emerald-300/80 dark:border-emerald-800/60'
                      : isVague
                      ? 'bg-amber-50/40 dark:bg-[#251E15]/60 border-amber-300/80 dark:border-amber-800/60'
                      : 'bg-white/95 dark:bg-[#1B142B]/95 border-purple-200/90 dark:border-purple-800/50 hover:border-purple-400 dark:hover:border-purple-500'
                  }`}
                >
                  <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs">
                        <span className="font-mono font-bold text-purple-700 dark:text-purple-400 tabular-nums">
                          No. {w.id}
                        </span>
                        {isHighMiss && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-600 text-white">
                            <span>要注意 · 誤答</span>
                            <span>{missCount}</span>
                          </span>
                        )}
                        {(wordCorrect > 0 || missCount > 0) && (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/85 tabular-nums">
                            <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                              <Circle className="w-3 h-3" />
                              <span>{wordCorrect}</span>
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                              <X className="w-3 h-3" />
                              <span>{missCount}</span>
                            </span>
                          </span>
                        )}
                        <span className="text-purple-300 dark:text-purple-700">·</span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#5D4B7A] dark:text-purple-200/80">
                          <Tag className="w-3 h-3 text-purple-500" />
                          <span>{isSyntax ? syntaxInsights!.topic : isIdiom ? idiomInsights!.topic : insights!.topic}</span>
                        </span>
                        <span className="hidden sm:inline text-purple-300 dark:text-purple-700">·</span>
                        <span className="hidden sm:inline font-mono text-[11px] text-[#6D5B8A] dark:text-purple-300/70">
                          {isSyntax ? syntaxInsights!.levelLabel : isIdiom ? idiomInsights!.levelLabel : insights!.levelLabel}
                        </span>
                        {w.isCustomEdited && (
                          <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300">
                            · 編集済
                          </span>
                        )}
                      </div>

                      {hideWord ? (
                        <button
                          type="button"
                          onClick={() => togglePeek(w.id)}
                          className="relative mt-1 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl red-sheet-film text-white text-xs sm:text-sm font-bold cursor-pointer shadow-md overflow-hidden animate-red-sheet-enter hover:scale-[1.02] active:scale-[0.98] transition"
                          title={`赤シートをスライドして${bookNoun}を表示`}
                        >
                          <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                          <Eye className="w-4 h-4 relative z-10" />
                          <span className="relative z-10">赤シートで{bookNoun}を隠蔽中 (タップでスライド)</span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <h2
                            onClick={() => setSelectedDetailWordId(w.id)}
                            title="タップして全画面で詳細を表示"
                            className={`${isIdiom || isSyntax ? 'text-xl sm:text-3xl' : 'text-2xl sm:text-4xl'} font-extrabold text-[#241738] dark:text-white tracking-tight cursor-pointer hover:text-purple-700 dark:hover:text-purple-300 transition inline-block`}
                          >
                            <RichBoldText
                              text={w.word}
                              boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-4"
                            />
                          </h2>
                          {isSyntax ? (
                            <span className="text-xs font-bold text-purple-700 dark:text-purple-300">
                              {syntaxInsights!.patternLabel}
                            </span>
                          ) : isIdiom ? (
                            <span className="text-xs font-bold text-purple-700 dark:text-purple-300">
                              {idiomInsights!.patternLabel}
                            </span>
                          ) : (
                            <span className="font-ipa text-sm sm:text-base font-medium text-purple-700/90 dark:text-purple-300/90">
                              {getWordPhonetic(w)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDetailWordId(w.id)}
                          className="h-9 w-9 sm:h-auto sm:w-auto sm:p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 flex items-center justify-center transition cursor-pointer"
                          title="画面いっぱいに表示"
                          aria-label="画面いっぱいに表示"
                        >
                          <Maximize2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => speakWord(w.word)}
                          className="h-9 w-9 sm:h-auto sm:w-auto sm:p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 flex items-center justify-center transition cursor-pointer"
                          title="英語を発音"
                          aria-label="英語を発音"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(w.id)}
                          className={`h-9 w-9 sm:h-auto sm:w-auto sm:p-2 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                            isBookmarked
                              ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                              : 'border-purple-200 dark:border-purple-800/60 text-purple-400 dark:text-purple-600 hover:text-purple-500'
                          }`}
                          title="要復習スター"
                          aria-label="要復習スター"
                        >
                          <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenNoteEditor(w.id)}
                          className="h-9 w-9 sm:h-auto sm:w-auto sm:px-3 sm:py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center justify-center gap-1.5 hover:border-purple-400 transition cursor-pointer"
                          title="マイメモ"
                          aria-label="マイメモ"
                        >
                          <PenLine className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-purple-500" />
                          <span className="hidden sm:inline">メモ</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setListPickerWordId(prev => (prev === w.id ? null : w.id))}
                          className={`h-9 w-9 sm:h-auto sm:w-auto sm:p-2 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                            customLists.some(l => l.wordIds.includes(w.id))
                              ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-700 dark:text-purple-300'
                              : 'border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:border-purple-400'
                          }`}
                          title="マイリストに追加/削除"
                          aria-label="マイリスト"
                        >
                          <FolderPlus className="w-4 h-4" />
                        </button>
                      </div>

                      <WordStatusButtons
                        wordId={w.id}
                        status={wordStatus}
                        missCount={missCount}
                        correctCount={wordCorrect}
                        onSelectStatus={handleSelectStatus}
                        onResetUnmemorized={handleResetWordUnmemorized}
                        size="sm"
                        showLabels={true}
                      />
                    </div>
                  </div>

                  {listPickerWordId === w.id && (
                    <div className="relative z-10 p-2.5 rounded-2xl bg-purple-50/85 dark:bg-[#23193A] border border-purple-200 dark:border-purple-700 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 mr-1">
                        リストに登録:
                      </span>
                      {customLists.map(list => {
                        const inList = list.wordIds.includes(w.id);
                        return (
                          <button
                            key={list.id}
                            type="button"
                            onClick={() => handleToggleWordInList(list.id, w.id)}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                              inList
                                ? 'bg-purple-600 border-purple-500 text-white'
                                : 'bg-white dark:bg-[#161024] border-purple-200 dark:border-purple-700 text-[#4B386B] dark:text-purple-200'
                            }`}
                          >
                            {inList ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                            <span>{list.name}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => handleQuickCreateAndAddWord(w.id)}
                        className="px-2 py-1 rounded-lg border border-dashed border-purple-400 text-[11px] font-bold text-purple-700 dark:text-purple-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>新規リスト作成</span>
                      </button>
                    </div>
                  )}

                  {/* Per-word Custom Priority Row (Detailed View) */}
                  <div className="relative z-10 flex items-center justify-end">
                    <WordPriorityControl
                      wordId={w.id}
                      priority={priorities[w.id] || 'none'}
                      onChangePriority={handleChangePriority}
                      size="xs"
                    />
                  </div>

                  {/* Full Meaning, Examples, Topic, Memory Tip, Grammar Notes */}
                  <div className="relative z-10">
                    <WordEntriesCard
                      item={w}
                      dataset={dataset}
                      showMeaning={true}
                      showExamples={true}
                      showInsights={true}
                      customNote={userNotes[w.id]}
                      isHidden={hideMeaning}
                      onReveal={() => togglePeek(w.id)}
                    />
                  </div>

                  {/* Inline Personal Note Editor */}
                  {isEditingNote && (
                    <div className="relative z-10 p-3.5 rounded-2xl bg-purple-50 dark:bg-[#23193A] border border-purple-300 dark:border-purple-700 space-y-2.5">
                      <label className="text-xs font-bold text-[#3D2B5A] dark:text-purple-200 block">
                        自分用の覚え方・備考を保存（この端末に保存されます）
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={e => setNoteDraft(e.target.value)}
                          placeholder="例: 語呂合わせ・試験で出た派生語・混同しやすい単語など..."
                          className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#161024] border border-purple-300 dark:border-purple-700 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                          autoFocus
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-700 text-xs font-semibold text-[#4B386B] dark:text-purple-200 cursor-pointer"
                          >
                            閉じる
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveNote(w.id)}
                            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>保存</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* VIEW MODE 2: STANDARD (標準 — Lighter, smaller, multi-column quick-scan cards) */
          <div key="wb-standard" className="animate-view-slide-in grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {visibleWords.map(w => {
              const isBookmarked = bookmarks.has(w.id);
              const isMastered = mastered.has(w.id);
              const isVague = vague.has(w.id);
              const wordStatus: WordStatus = isMastered ? 'mastered' : isVague ? 'vague' : 'unmemorized';
              const missCount = Number(missCounts[w.id] || 0);
              const wordCorrect = Number(correctCounts[w.id] || 0);
              const isHighMiss = isRepeatedlyMissed(w.id, missCounts);
              const isPop = recentToggledId === w.id;
              const isPeeked = peekIds.has(w.id);
              const hideWord = concealMode === 'word' && !isPeeked;
              const hideMeaning = concealMode === 'meaning' && !isPeeked;
              const entries = parseWordEntries(w);
              const shownEntries = entries.slice(0, 2);
              const extraCount = entries.length - shownEntries.length;

              return (
                <div
                  key={w.id}
                  id={`word-card-${w.id}`}
                  onClick={() => {
                    if (concealMode !== 'none' && !isPeeked) {
                      togglePeek(w.id);
                    } else {
                      setSelectedDetailWordId(w.id);
                    }
                  }}
                  className={`cv-word-card-sm rounded-2xl border p-3 sm:p-3.5 shadow-xs transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                    isPop ? 'animate-pop-spring' : ''
                  } ${
                    activeAudioWordId === w.id
                      ? 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-500 ring-2 ring-amber-400/60'
                      : isHighMiss
                      ? 'bg-rose-50/55 dark:bg-[#2A1320]/80 border-rose-400/90 dark:border-rose-700'
                      : isMastered
                      ? 'bg-emerald-50/45 dark:bg-[#172521]/65 border-emerald-300/80 dark:border-emerald-800/60'
                      : isVague
                      ? 'bg-amber-50/40 dark:bg-[#251E15]/60 border-amber-300/80 dark:border-amber-800/60'
                      : 'bg-white/95 dark:bg-[#1B142B]/95 border-purple-200/90 dark:border-purple-800/50 hover:border-purple-400 dark:hover:border-purple-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-mono font-bold text-purple-700 dark:text-purple-400 leading-none tabular-nums">
                          No. {w.id}
                        </span>
                        {isHighMiss && (
                          <span className="text-[9px] font-extrabold px-1 py-0.2 rounded bg-rose-600 text-white">
                            要注意
                          </span>
                        )}
                        {userNotes[w.id] && (
                          <PenLine className="w-3 h-3 text-purple-500 shrink-0" />
                        )}
                      </div>
                      {hideWord ? (
                        <div className="relative mt-1.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl red-sheet-film text-white text-xs font-bold shadow-xs overflow-hidden animate-red-sheet-enter">
                          <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                          <Eye className="w-3.5 h-3.5 relative z-10" />
                          <span className="relative z-10">赤シート: {bookNoun}</span>
                        </div>
                      ) : (
                        <>
                          <h2 className={`${isIdiom || isSyntax ? 'text-base sm:text-lg leading-snug' : 'text-lg sm:text-xl truncate'} font-extrabold text-[#241738] dark:text-white tracking-tight mt-1`}>
                            <RichBoldText
                              text={w.word}
                              boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-2"
                            />
                          </h2>
                          {!isIdiom && !isSyntax && (
                            <div className="font-ipa text-[11px] sm:text-xs font-medium text-purple-600/90 dark:text-purple-300/85 truncate">
                              {getWordPhonetic(w)}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setListPickerWordId(prev => (prev === w.id ? null : w.id))}
                        className={`hidden sm:inline-flex p-1.5 rounded-lg border transition cursor-pointer ${
                          customLists.some(l => l.wordIds.includes(w.id))
                            ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-700 dark:text-purple-300'
                            : 'border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300'
                        }`}
                        title="マイリストに追加/削除"
                        aria-label="マイリスト"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        className="h-9 w-9 sm:h-auto sm:w-auto sm:p-1.5 rounded-xl sm:rounded-lg border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 flex items-center justify-center transition cursor-pointer"
                        title="英語を発音"
                        aria-label="英語を発音"
                      >
                        <Volume2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(w.id)}
                        className={`h-9 w-9 sm:h-auto sm:w-auto sm:p-1.5 rounded-xl sm:rounded-lg border flex items-center justify-center transition cursor-pointer ${
                          isBookmarked
                            ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                            : 'border-purple-200 dark:border-purple-800/60 text-purple-400 dark:text-purple-600 hover:text-purple-500'
                        }`}
                        title="要復習スター"
                        aria-label="要復習スター"
                      >
                        <Star className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {/* Concise Meanings Only (Respects Red-Sheet Meaning Conceal) */}
                  <div className="space-y-1 pt-1 border-t border-purple-100/90 dark:border-purple-900/40">
                    {hideMeaning ? (
                      <div className="relative py-2.5 px-3 rounded-xl red-sheet-film text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs overflow-hidden animate-red-sheet-enter">
                        <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                        <Eye className="w-3.5 h-3.5 relative z-10" />
                        <span className="relative z-10">赤シートで意味を隠蔽中 (タップでスライド)</span>
                      </div>
                    ) : (
                      <>
                        {shownEntries.map(entry => (
                          <div key={entry.index} className="flex items-start gap-1.5 text-xs text-[#362552] dark:text-purple-100 leading-snug">
                            {entry.circledNum && (
                              <span className="shrink-0 font-bold text-purple-600 dark:text-purple-400">
                                {entry.circledNum}
                              </span>
                            )}
                            <span className="line-clamp-2 font-medium">
                              {entry.posTag && (
                                <span className="text-[10px] font-mono font-bold text-purple-700 dark:text-purple-300 mr-1">
                                  {entry.posTag}
                                </span>
                              )}
                              <RichBoldText
                                text={entry.meaningText}
                                boldClassName="font-extrabold text-purple-900 dark:text-purple-200"
                              />
                            </span>
                          </div>
                        ))}
                        {extraCount > 0 && (
                          <div className="text-[10px] font-semibold text-purple-600 dark:text-purple-400">
                            +{extraCount} 件の意味（タップで詳細）
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {listPickerWordId === w.id && (
                    <div
                      className="p-2 rounded-xl bg-purple-50/90 dark:bg-[#23193A] border border-purple-200 dark:border-purple-700 flex flex-wrap gap-1"
                      onClick={e => e.stopPropagation()}
                    >
                      {customLists.map(list => {
                        const inList = list.wordIds.includes(w.id);
                        return (
                          <button
                            key={list.id}
                            type="button"
                            onClick={() => handleToggleWordInList(list.id, w.id)}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                              inList
                                ? 'bg-purple-600 border-purple-500 text-white'
                                : 'bg-white dark:bg-[#161024] border-purple-200 dark:border-purple-700'
                            }`}
                          >
                            {inList ? <Check className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
                            <span>{list.name}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => handleQuickCreateAndAddWord(w.id)}
                        className="px-2 py-0.5 rounded-md border border-dashed border-purple-400 text-[10px] font-bold text-purple-700 dark:text-purple-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>新規作成</span>
                      </button>
                    </div>
                  )}

                  {/* Priority (desktop/tablet only to keep mobile cards crisp) + 3-state status bar */}
                  <div className="pt-1 border-t border-purple-100/80 dark:border-purple-900/40 space-y-1.5" onClick={e => e.stopPropagation()}>
                    <div className="hidden sm:flex items-center justify-between gap-1">
                      <WordPriorityControl
                        wordId={w.id}
                        priority={priorities[w.id] || 'none'}
                        onChangePriority={handleChangePriority}
                        size="xs"
                      />
                    </div>
                    <WordStatusButtons
                      wordId={w.id}
                      status={wordStatus}
                      missCount={missCount}
                      correctCount={wordCorrect}
                      onSelectStatus={handleSelectStatus}
                      onResetUnmemorized={handleResetWordUnmemorized}
                      size="xs"
                      showLabels={true}
                      className="w-full justify-between"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {filteredWords.length > displayLimit && (
          <div className="text-center pt-2">
            <button
              onClick={() => setDisplayLimit(prev => prev + 80)}
              className="px-6 py-3 rounded-2xl bg-white dark:bg-[#1E1533] border border-purple-300 dark:border-purple-700 hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-purple-800 dark:text-purple-200 shadow-sm transition cursor-pointer"
            >
              さらに{bookNoun}を読み込む ({displayLimit} / {filteredWords.length}件表示中)
            </button>
          </div>
        )}
      </main>

      {/* Fullscreen Word / Idiom Detail Window */}
      {selectedDetailWordId !== null && (
        <Suspense fallback={null}>
          <WordDetailFullscreenModal
            word={words.find(w => w.id === selectedDetailWordId) || null}
            wordsList={filteredWords}
            allWords={words}
            dataset={dataset}
            wordStatus={
              mastered.has(selectedDetailWordId)
                ? 'mastered'
                : vague.has(selectedDetailWordId)
                ? 'vague'
                : 'unmemorized'
            }
            priority={priorities[selectedDetailWordId] || 'none'}
            missCount={Number(missCounts[selectedDetailWordId] || 0)}
            correctCount={Number(correctCounts[selectedDetailWordId] || 0)}
            isBookmarked={bookmarks.has(selectedDetailWordId)}
            customNote={userNotes[selectedDetailWordId]}
            onClose={() => setSelectedDetailWordId(null)}
            onSelectWordId={id => setSelectedDetailWordId(id)}
            onSelectStatus={handleSelectStatus}
            onResetUnmemorized={handleResetWordUnmemorized}
            onChangePriority={handleChangePriority}
            onToggleBookmark={handleToggleBookmark}
            onSaveNote={(id, note) => {
              const next = persistNote(id, note);
              setUserNotes(next);
            }}
          />
        </Suspense>
      )}

      {/* Multi-Page PDF Print Modal */}
      {isPrintModalOpen && (
        <Suspense fallback={null}>
          <WordbookPrintModal
            isOpen={isPrintModalOpen}
            onClose={() => setIsPrintModalOpen(false)}
            allWords={leapWords}
            filteredWords={!isIdiom && !isSyntax ? filteredWords : leapWords}
            allIdioms={idioms}
            filteredIdioms={isIdiom ? filteredWords : idioms}
            allSyntaxItems={syntaxItems}
            filteredSyntaxItems={isSyntax ? filteredWords : syntaxItems}
            customLists={customLists}
            initialScopeLabel={scopeDisplayLabel}
            initialDataset={isSyntax ? 'syntax' : isIdiom ? 'idioms' : 'leap'}
          />
        </Suspense>
      )}

      {/* Dockable Continuous Audio & Shadowing Player */}
      <ContinuousAudioPlayer
        items={audioPlayableItems}
        isActive={isAudioPlayerActive}
        onStop={() => setIsAudioPlayerActive(false)}
        showExampleToggle={true}
        cardElementPrefix="word-card-"
        onActiveItemChange={setActiveAudioWordId}
      />
    </div>
  );
};
