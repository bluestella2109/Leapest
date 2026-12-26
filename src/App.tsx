import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { CheckCircle2, Menu, ArrowLeft, Sun, Moon, Search, UserCircle2 } from 'lucide-react';
import {
  TimerSettings,
  WordItem,
  GrammarSentenceItem,
  ScreenDisplayMode,
  ThemeMode,
  ExamGoal,
  AppAppearanceSettings,
  SavedTimerSnapshot,
  StudyDataset,
  DEFAULT_TIMER_DISPLAY_PREFS,
} from './types';
import { getSavedTimerSnapshot, clearSavedTimerSnapshot } from './utils/timer';
import {
  getStoredAppearance,
  saveAppearance,
  applyAppearanceToDocument,
} from './utils/appearance';
import { getLeapWords, parseCsv, getLatestRawCsvText } from './utils/csv';
import {
  getInitialSheetWords,
  getLastSyncTimestamp,
  fetchRealtimeGoogleSheetWords,
  getStoredRawCsvText,
} from './utils/googleSheets';
import {
  getInitialGrammarSentences,
  getLastGrammarSyncTimestamp,
  fetchRealtimeGrammarSentences,
} from './utils/grammarSheets';
import {
  getInitialIdioms,
  fetchRealtimeIdioms,
} from './utils/idiomSheets';
import {
  getInitialSyntaxItems,
  fetchRealtimeSyntaxItems,
} from './utils/syntaxSheets';
import { HomeScreen } from './components/HomeScreen';
import { RubyLabel } from './components/RubyLabel';
import { LeapestSidebar, AppPageView } from './components/LeapestSidebar';
import { MobileBottomNav, MobileNavTab } from './components/MobileBottomNav';
import { FallingAlphabetOverlay } from './components/FallingAlphabetOverlay';
import { ParallaxLayer } from './components/EditorialMotion';
import { HamburgerMenuDrawer } from './components/HamburgerMenuDrawer';
import { AuthGateScreen } from './components/AuthGateScreen';
import heroLightImg from './assets/images/leapest_academy_hero_light_1798199899794.jpg';
import heroDarkImg from './assets/images/leapest_academy_hero_dark_1798199899217.jpg';
import {
  auth,
  onAuthStateChanged,
  signOutAccount,
  resendVerificationEmail,
  User,
} from './firebase';
import type { ExamScopeInitial } from './components/ExamModeScreen';
import { PublishedWordTip, subscribePublishedWordTips } from './utils/wordTipsService';
import { WordTipsModal } from './components/WordTipsModal';

const ONBOARDING_SEEN_KEY = 'leapest_onboarding_seen_v1';

const PAGE_MODAL_VIEWS = new Set<AppPageView>([
  'dashboard',
  'history',
  'leaderboard',
  'profile',
  'calendar',
  'settings',
  'admin',
  'exam_countdown',
  'quick_search',
  'pdf_print',
  'word_tips',
  'guide',
]);

const PAGE_VIEW_TITLES: Partial<Record<AppPageView, { jp: string; en: string }>> = {
  dashboard: { jp: '学習分析', en: 'Analytics' },
  history: { jp: '学習履歴', en: 'Study Log' },
  leaderboard: { jp: 'ランキング', en: 'Ranking' },
  profile: { jp: 'プロフィール', en: 'Profile' },
  calendar: { jp: '予定表', en: 'Schedule' },
  settings: { jp: '設定', en: 'Settings' },
  admin: { jp: '管理画面', en: 'Admin' },
  exam_countdown: { jp: '試験目標', en: 'Exam Goal' },
  quick_search: { jp: 'クイック検索', en: 'Quick Search' },
  pdf_print: { jp: 'PDF・印刷', en: 'PDF & Quiz' },
  word_tips: { jp: '覚え方ノート', en: 'Academy Notes' },
  guide: { jp: 'ヘルプ・使い方', en: 'Help & Guide' },
};

const TimerSetupScreen = lazy(() =>
  import('./components/TimerSetupScreen').then(m => ({ default: m.TimerSetupScreen }))
);
const TimerScreen = lazy(() =>
  import('./components/TimerScreen').then(m => ({ default: m.TimerScreen }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then(m => ({ default: m.SettingsModal }))
);
const HistoryModal = lazy(() =>
  import('./components/HistoryModal').then(m => ({ default: m.HistoryModal }))
);
const AdminModal = lazy(() =>
  import('./components/AdminModal').then(m => ({ default: m.AdminModal }))
);
const DashboardModal = lazy(() =>
  import('./components/DashboardModal').then(m => ({ default: m.DashboardModal }))
);
const WordbookScreen = lazy(() =>
  import('./components/WordbookScreen').then(m => ({ default: m.WordbookScreen }))
);
const QuizScreen = lazy(() =>
  import('./components/QuizScreen').then(m => ({ default: m.QuizScreen }))
);
const ExamModeScreen = lazy(() =>
  import('./components/ExamModeScreen').then(m => ({ default: m.ExamModeScreen }))
);
const LeaderboardModal = lazy(() =>
  import('./components/LeaderboardModal').then(m => ({ default: m.LeaderboardModal }))
);
const LearnerProfileModal = lazy(() =>
  import('./components/LearnerProfileModal').then(m => ({ default: m.LearnerProfileModal }))
);
const ExamCountdownModal = lazy(() =>
  import('./components/ExamCountdownModal').then(m => ({ default: m.ExamCountdownModal }))
);
const SchoolCalendarModal = lazy(() =>
  import('./components/SchoolCalendarModal').then(m => ({ default: m.SchoolCalendarModal }))
);
const OnboardingGuideModal = lazy(() =>
  import('./components/OnboardingGuideModal').then(m => ({ default: m.OnboardingGuideModal }))
);
const EtymologyReferenceScreen = lazy(() =>
  import('./components/EtymologyReferenceScreen').then(m => ({ default: m.EtymologyReferenceScreen }))
);
const ConfusableWordsScreen = lazy(() =>
  import('./components/ConfusableWordsScreen').then(m => ({ default: m.ConfusableWordsScreen }))
);
const IrregularVerbsScreen = lazy(() =>
  import('./components/IrregularVerbsScreen').then(m => ({ default: m.IrregularVerbsScreen }))
);
const PronounsReferenceScreen = lazy(() =>
  import('./components/PronounsReferenceScreen').then(m => ({ default: m.PronounsReferenceScreen }))
);
const GrammarStudioScreen = lazy(() =>
  import('./components/GrammarStudioScreen').then(m => ({ default: m.GrammarStudioScreen }))
);
const HandwritingNotebookScreen = lazy(() =>
  import('./components/HandwritingNotebookScreen').then(m => ({
    default: m.HandwritingNotebookScreen,
  }))
);
const TextbookReaderScreen = lazy(() =>
  import('./components/TextbookReaderScreen').then(m => ({
    default: m.TextbookReaderScreen,
  }))
);
const QuickDictionaryModal = lazy(() =>
  import('./components/QuickDictionaryModal').then(m => ({ default: m.QuickDictionaryModal }))
);
const WordbookPrintModal = lazy(() =>
  import('./components/WordbookPrintModal').then(m => ({ default: m.WordbookPrintModal }))
);
const UsernameRegistrationModal = lazy(() =>
  import('./components/UsernameRegistrationModal').then(m => ({
    default: m.UsernameRegistrationModal,
  }))
);
import { autoSyncLeaderboardToSheet, getStoredUsername } from './utils/rankingService';
import { getExamGoal, getUserProfile, getLearnerRankInfo } from './utils/history';
import {
  getWordOverrides,
  saveWordOverride,
  removeWordOverride,
  clearAllWordOverrides,
  applyWordOverrides,
  WordOverrideMap,
  purgeLegacyMasterWords,
} from './utils/admin';
import { getMasteredWords, getWeakWords, getCustomWordLists } from './utils/wordbook';

const STORAGE_KEY = 'vocatimer_leap_settings_v4';
const THEME_STORAGE_KEY = 'vocatimer_theme_v1';

const DEFAULT_SETTINGS: TimerSettings = {
  intervalSeconds: 10,
  cooldownSeconds: 1.0,
  rangeStart: 1,
  rangeEnd: 100,
  displayMode: 'timer_only',
  studyDirection: 'en_to_jp',
  soundEnabled: true,
  soundType: 'chime',
  soundVolume: 0.8,
  speechEnabled: false,
  jpSpeechMode: 'off',
  showMeaning: true,
  showExamples: true,
  meaningTimingMode: 'immediate',
  meaningDelaySeconds: 2.0,
  shuffle: false,
  loop: false,
  onlyUnmemorized: false,
  weakWordsOnly: false,
  displayPrefs: DEFAULT_TIMER_DISPLAY_PREFS,
  fallingAlphabetEnabled: true,
};

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [emailVerified, setEmailVerified] = useState<boolean>(false);
  const [verifyBusy, setVerifyBusy] = useState<boolean>(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      setAuthUser(user);
      setEmailVerified(Boolean(user?.emailVerified));
      setVerifyNotice(null);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {}
    return 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {}
  }, [theme]);

  const [appearance, setAppearance] = useState<AppAppearanceSettings>(() => {
    const initial = getStoredAppearance();
    applyAppearanceToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyAppearanceToDocument(appearance);
    saveAppearance(appearance);
  }, [appearance]);

  const handleToggleTheme = useCallback(() => {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const [settings, setSettings] = useState<TimerSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('vocatimer_leap_settings_v3');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          intervalSeconds: parsed.unrestrictedTimeRange
            ? Math.max(0.5, Math.min(60, parsed.intervalSeconds || 10))
            : Math.max(5, Math.min(20, parsed.intervalSeconds || 10)),
          cooldownSeconds: parsed.cooldownSeconds ?? 1.0,
          displayMode: parsed.displayMode || 'timer_only',
          studyDirection: parsed.studyDirection === 'jp_to_en' ? 'jp_to_en' : 'en_to_jp',
          jpSpeechMode:
            parsed.jpSpeechMode === 'auto' || parsed.jpSpeechMode === 'manual'
              ? parsed.jpSpeechMode
              : 'off',
          showExamples: parsed.showExamples !== false,
          onlyUnmemorized: !!parsed.onlyUnmemorized,
          weakWordsOnly: !!parsed.weakWordsOnly,
          fallingAlphabetEnabled: parsed.fallingAlphabetEnabled !== false,
        };
      }
    } catch (e) {
      console.warn('Failed to parse saved settings:', e);
    }
    return DEFAULT_SETTINGS;
  });

  const [view, setView] = useState<AppPageView>('home');
  const [returnView, setReturnView] = useState<AppPageView>('home');
  const [navDirection, setNavDirection] = useState<'forward' | 'back'>('forward');
  const viewRef = useRef<AppPageView>('home');
  const returnViewRef = useRef<AppPageView>('home');
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const navigateToView = useCallback((next: AppPageView) => {
    const current = viewRef.current;
    if (next === current) return;
    const primaryOrder: Partial<Record<AppPageView, number>> = {
      home: 0,
      wordbook: 1,
      grammar: 2,
      textbook: 3,
      notebook: 4,
      etymology: 5,
      confusable: 6,
      irregular_verbs: 7,
      pronouns: 8,
      timer_setup: 9,
      timer: 10,
      quiz: 11,
      exam: 12,
    };
    if (next === 'home' || next === returnViewRef.current) {
      setNavDirection('back');
    } else if (current === 'home') {
      setNavDirection('forward');
    } else if (PAGE_MODAL_VIEWS.has(current) && !PAGE_MODAL_VIEWS.has(next)) {
      setNavDirection('back');
    } else if (
      primaryOrder[current] !== undefined &&
      primaryOrder[next] !== undefined
    ) {
      setNavDirection(primaryOrder[next]! >= primaryOrder[current]! ? 'forward' : 'back');
    } else {
      setNavDirection('forward');
    }
    if (PAGE_MODAL_VIEWS.has(next) && !PAGE_MODAL_VIEWS.has(current)) {
      returnViewRef.current = current;
      setReturnView(current);
    }
    setView(next);
  }, []);

  const [wordbookDataset, setWordbookDataset] = useState<StudyDataset>('words');
  const [pendingWordbookDetailId, setPendingWordbookDetailId] = useState<number | null>(null);
  const [quizRange, setQuizRange] = useState<{
    start: number;
    end: number;
    onlyUnmemorized?: boolean;
    customListId?: string;
    dataset?: StudyDataset;
  } | null>(null);
  const [examScope, setExamScope] = useState<ExamScopeInitial | null>(null);
  const [isExamActive, setIsExamActive] = useState(false);
  const [isQuizActive, setIsQuizActive] = useState(false);
  const [examGoal, setExamGoal] = useState<ExamGoal | null>(() => getExamGoal());
  const [settingsTab, setSettingsTab] = useState<'appearance' | 'display' | 'time' | 'range' | 'audio'>('display');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('leapest_sidebar_collapsed_v1') === '1';
    } catch {
      return false;
    }
  });
  const handleToggleSidebarCollapse = useCallback(() => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('leapest_sidebar_collapsed_v1', next ? '1' : '0');
      } catch {}
      return next;
    });
  }, []);
  const [publishedTips, setPublishedTips] = useState<PublishedWordTip[]>([]);

  useEffect(() => {
    if (!authReady || !authUser || !emailVerified) return;
    const unsub = subscribePublishedWordTips(setPublishedTips);
    return () => unsub();
  }, [authReady, authUser, emailVerified]);
  const [registeredUsername, setRegisteredUsername] = useState<string>(() => getStoredUsername());
  const [shouldShowOnboarding] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(ONBOARDING_SEEN_KEY);
    } catch {
      return false;
    }
  });
  const onboardingShownRef = useRef(false);
  useEffect(() => {
    if (
      authReady &&
      authUser &&
      registeredUsername &&
      shouldShowOnboarding &&
      !onboardingShownRef.current
    ) {
      onboardingShownRef.current = true;
      navigateToView('guide');
    }
  }, [authReady, authUser, registeredUsername, shouldShowOnboarding, navigateToView]);

  const handleClosePage = useCallback(() => {
    const latest = getStoredUsername();
    if (latest && latest !== registeredUsername) setRegisteredUsername(latest);
    const target = PAGE_MODAL_VIEWS.has(returnViewRef.current) ? 'home' : returnViewRef.current;
    navigateToView(target);
  }, [registeredUsername, navigateToView]);

  const [sessionShuffleSeed, setSessionShuffleSeed] = useState(0);
  const [savedTimerResume, setSavedTimerResume] = useState<SavedTimerSnapshot | null>(() =>
    getSavedTimerSnapshot()
  );
  const [activeTimerResume, setActiveTimerResume] = useState<SavedTimerSnapshot | null>(null);

  // Version counter bumped whenever user marks/unmarks a word as memorized
  const [masteryVersion, setMasteryVersion] = useState(0);
  const bumpMasteryVersion = useCallback(() => {
    setMasteryVersion(v => v + 1);
    autoSyncLeaderboardToSheet();
  }, []);

  const userProfile = useMemo(() => getUserProfile(), [masteryVersion, view]);
  const rankInfo = useMemo(() => getLearnerRankInfo(userProfile.xp || 0), [userProfile.xp]);
  const masteredCount = useMemo(() => getMasteredWords().size, [masteryVersion]);
  const customWordListsMemo = useMemo(
    () => getCustomWordLists(),
    [masteryVersion, view]
  );

  // Background auto-sync of stats to Google Sheets on start
  useEffect(() => {
    autoSyncLeaderboardToSheet();
  }, []);

  // Per-word overrides
  const [wordOverrides, setWordOverrides] = useState<WordOverrideMap>(() => getWordOverrides());

  // Raw CSV text & Real-time Google Sheet sync
  const [rawCsvText, setRawCsvText] = useState<string>(() => getStoredRawCsvText() || getLatestRawCsvText());
  const [sheetWords, setSheetWords] = useState<WordItem[]>(() => getInitialSheetWords());
  const [idiomWords, setIdiomWords] = useState<WordItem[]>(() => getInitialIdioms());
  const [syntaxWords, setSyntaxWords] = useState<WordItem[]>(() => getInitialSyntaxItems());
  const [grammarItems, setGrammarItems] = useState<GrammarSentenceItem[]>(() =>
    getInitialGrammarSentences()
  );
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<number | null>(() => getLastSyncTimestamp());
  const [grammarLastSyncedTime, setGrammarLastSyncedTime] = useState<number | null>(() =>
    getLastGrammarSyncTimestamp()
  );
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Google Spreadsheet real-time CSV sync (LEAP words + 英熟語 + 英語構文 + 論表例文データ)
  const handleSyncSheet = useCallback(async (isManual = true) => {
    setIsSyncingSheet(true);
    try {
      const [wordsRes, idiomsRes, syntaxRes, grammarRes] = await Promise.allSettled([
        fetchRealtimeGoogleSheetWords(),
        fetchRealtimeIdioms(),
        fetchRealtimeSyntaxItems(),
        fetchRealtimeGrammarSentences(),
      ]);

      let syncedWordsCount: number | null = null;
      let syncedIdiomsCount: number | null = null;
      let syncedSyntaxCount: number | null = null;
      let syncedGrammarCount: number | null = null;

      if (wordsRes.status === 'fulfilled') {
        setSheetWords(wordsRes.value.words);
        setLastSyncedTime(wordsRes.value.timestamp);
        setRawCsvText(getStoredRawCsvText() || getLatestRawCsvText());
        syncedWordsCount = wordsRes.value.words.length;
      } else {
        console.warn('Realtime LEAP Google Sheet fetch error:', wordsRes.reason);
      }

      if (idiomsRes.status === 'fulfilled') {
        setIdiomWords(idiomsRes.value.items);
        syncedIdiomsCount = idiomsRes.value.items.length;
      } else {
        console.warn('Realtime Idioms Google Sheet fetch error:', idiomsRes.reason);
      }

      if (syntaxRes.status === 'fulfilled') {
        setSyntaxWords(syntaxRes.value.items);
        syncedSyntaxCount = syntaxRes.value.items.length;
      } else {
        console.warn('Realtime Syntax Google Sheet fetch error:', syntaxRes.reason);
      }

      if (grammarRes.status === 'fulfilled') {
        setGrammarItems(grammarRes.value.items);
        setGrammarLastSyncedTime(grammarRes.value.timestamp);
        syncedGrammarCount = grammarRes.value.items.length;
      } else {
        console.warn('Realtime Grammar Google Sheet fetch error:', grammarRes.reason);
      }

      if (isManual) {
        const parts: string[] = [];
        if (syncedWordsCount !== null) parts.push(`単語 ${syncedWordsCount}語`);
        if (syncedIdiomsCount !== null) parts.push(`英熟語 ${syncedIdiomsCount}熟語`);
        if (syncedSyntaxCount !== null) parts.push(`英語構文 ${syncedSyntaxCount}構文`);
        if (syncedGrammarCount !== null) parts.push(`論表例文 ${syncedGrammarCount}文`);
        if (parts.length > 0) {
          setSyncFeedback(`最新データ取得完了（${parts.join(' / ')}）`);
          setTimeout(() => setSyncFeedback(null), 3500);
        } else {
          setSyncFeedback('スプレッドシートの取得に失敗しました。ローカルデータを使用します。');
          setTimeout(() => setSyncFeedback(null), 4000);
        }
      }
    } finally {
      setIsSyncingSheet(false);
    }
  }, []);

  useEffect(() => {
    purgeLegacyMasterWords();
    handleSyncSheet(false);
  }, [handleSyncSheet]);

  const handleOpenSettings = useCallback(
    (tab: 'appearance' | 'display' | 'time' | 'range' | 'audio' = 'display') => {
      setSettingsTab(tab);
      navigateToView('settings');
    },
    [navigateToView]
  );

  const handleOpenWordbook = useCallback((dataset: StudyDataset = 'words') => {
    setPendingWordbookDetailId(null);
    setWordbookDataset(dataset);
    navigateToView('wordbook');
  }, [navigateToView]);

  const handleJumpToDeckItem = useCallback((dataset: StudyDataset, itemId: number) => {
    setWordbookDataset(dataset);
    setPendingWordbookDetailId(itemId);
    navigateToView('wordbook');
  }, [navigateToView]);

  const handleConsumePendingDetail = useCallback(() => {
    setPendingWordbookDetailId(null);
  }, []);

  const handleStartWithRange = useCallback(
    (
      start: number,
      end: number,
      onlyUnmem?: boolean,
      customListId?: string,
      dataset: StudyDataset = 'words'
    ) => {
      setSettings(prev => ({
        ...prev,
        dataset,
        rangeStart: start,
        rangeEnd: end,
        onlyUnmemorized: onlyUnmem !== undefined ? onlyUnmem : prev.onlyUnmemorized,
        customListId: customListId || undefined,
      }));
      navigateToView('timer_setup');
    },
    [navigateToView]
  );

  const handleOpenQuiz = useCallback(
    (
      start?: number,
      end?: number,
      onlyUnmem?: boolean,
      customListId?: string,
      dataset?: StudyDataset
    ) => {
      const ds = dataset ?? 'words';
      const defaultEnd =
        ds === 'syntax'
          ? Math.max(209, syntaxWords.length)
          : ds === 'idioms'
          ? Math.max(875, idiomWords.length)
          : 2300;
      if (start !== undefined && end !== undefined) {
        setQuizRange({ start, end, onlyUnmemorized: onlyUnmem, customListId, dataset: ds });
      } else if (customListId) {
        setQuizRange({
          start: 1,
          end: defaultEnd,
          onlyUnmemorized: onlyUnmem,
          customListId,
          dataset: ds,
        });
      } else {
        setQuizRange(dataset ? { start: 1, end: defaultEnd, dataset: ds } : null);
      }
      navigateToView('quiz');
    },
    [idiomWords.length, syntaxWords.length, navigateToView]
  );

  const handleOpenExam = useCallback((scope?: ExamScopeInitial | null) => {
    setExamScope(scope || null);
    navigateToView('exam');
  }, [navigateToView]);

  const handleOpenSpeedReview = useCallback(() => {
    setQuizRange({ start: 1, end: 2300, onlyUnmemorized: true });
    navigateToView('quiz');
  }, [navigateToView]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save settings:', e);
    }
  }, [settings]);

  const masterWords: WordItem[] = useMemo(() => {
    let base: WordItem[];
    if (settings.customCsvText && settings.customCsvText.trim()) {
      const parsed = parseCsv(settings.customCsvText);
      base = parsed.length > 0 ? parsed : sheetWords.length > 0 ? sheetWords : getLeapWords();
    } else {
      base = sheetWords.length > 0 ? sheetWords : getLeapWords();
    }
    return applyWordOverrides(base, wordOverrides);
  }, [settings.customCsvText, sheetWords, wordOverrides]);

  const handleSaveWordOverride = useCallback(
    (id: number, patch: { word?: string; meaning?: string; example?: string; exampleJp?: string }) => {
      const updated = saveWordOverride(id, patch);
      setWordOverrides({ ...updated });
    },
    []
  );

  const handleRemoveWordOverride = useCallback((id: number) => {
    const updated = removeWordOverride(id);
    setWordOverrides({ ...updated });
  }, []);

  const handleClearAllWordOverrides = useCallback(() => {
    clearAllWordOverrides();
    setWordOverrides({});
  }, []);

  useEffect(() => {
    if (settings.rangeEnd > masterWords.length || settings.rangeEnd < 1) {
      setSettings(prev => ({
        ...prev,
        rangeEnd: Math.max(1, Math.min(prev.rangeEnd, masterWords.length)),
      }));
    }
  }, [masterWords.length, settings.rangeEnd]);

  const sessionWords: WordItem[] = useMemo(() => {
    const activeDs: StudyDataset =
      settings.dataset === 'syntax' && syntaxWords.length > 0
        ? 'syntax'
        : settings.dataset === 'idioms' && idiomWords.length > 0
        ? 'idioms'
        : 'words';
    const deck =
      activeDs === 'syntax' ? syntaxWords : activeDs === 'idioms' ? idiomWords : masterWords;
    let slice: WordItem[];

    if (settings.customListId) {
      const targetList = getCustomWordLists(activeDs).find(l => l.id === settings.customListId);
      if (targetList && targetList.wordIds.length > 0) {
        const idSet = new Set(targetList.wordIds);
        slice = deck.filter(w => idSet.has(w.id));
      } else {
        slice = [];
      }
    } else {
      const startIdx = Math.max(0, settings.rangeStart - 1);
      const endIdx = Math.min(deck.length, settings.rangeEnd);
      slice = deck.slice(startIdx, endIdx);

      if (slice.length === 0) {
        slice = deck.slice(0, Math.min(100, deck.length));
      }
    }

    if (settings.onlyUnmemorized) {
      const mastered = getMasteredWords(activeDs);
      slice = slice.filter(w => !mastered.has(w.id));
    }

    if (settings.weakWordsOnly) {
      slice = getWeakWords(slice, undefined, activeDs);
    }

    if (settings.shuffle) {
      const shuffled = [...slice];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return shuffled;
    }

    return slice;
  }, [
    masterWords,
    idiomWords,
    syntaxWords,
    settings.dataset,
    settings.rangeStart,
    settings.rangeEnd,
    settings.customListId,
    settings.shuffle,
    settings.onlyUnmemorized,
    settings.weakWordsOnly,
    sessionShuffleSeed,
  ]);

  const timerSessionWords: WordItem[] = useMemo(() => {
    const resumeDs = activeTimerResume?.dataset ?? activeTimerResume?.settings?.dataset;
    const deck =
      resumeDs === 'syntax' && syntaxWords.length > 0
        ? syntaxWords
        : resumeDs === 'idioms' && idiomWords.length > 0
        ? idiomWords
        : masterWords;
    if (activeTimerResume && activeTimerResume.wordIds.length > 0) {
      const byId = new Map<number, WordItem>();
      for (const w of deck) {
        byId.set(w.id, w);
      }
      const mapped = activeTimerResume.wordIds
        .map(id => byId.get(id))
        .filter((w): w is WordItem => Boolean(w));
      if (mapped.length > 0) return mapped;
    }
    return sessionWords;
  }, [activeTimerResume, masterWords, idiomWords, syntaxWords, sessionWords]);

  const handleStart = useCallback(() => {
    navigateToView('timer_setup');
  }, [navigateToView]);

  const handleExit = useCallback(() => {
    setActiveTimerResume(null);
    navigateToView('home');
  }, [navigateToView]);

  const handleQuickIntervalChange = useCallback((sec: number) => {
    setSettings(prev => ({
      ...prev,
      intervalSeconds: Math.max(prev.unrestrictedTimeRange ? 0.5 : 5, Math.min(prev.unrestrictedTimeRange ? 60 : 20, sec)),
    }));
  }, []);

  const handleQuickRangeChange = useCallback(
    (start: number, end: number) => {
      setSettings(prev => ({
        ...prev,
        rangeStart: Math.max(1, start),
        rangeEnd: Math.min(masterWords.length, end),
      }));
    },
    [masterWords.length]
  );

  const handleDisplayModeChange = useCallback((mode: ScreenDisplayMode) => {
    setSettings(prev => ({
      ...prev,
      displayMode: mode,
    }));
  }, []);

  const handleToggleOnlyUnmemorized = useCallback(() => {
    setSettings(prev => ({
      ...prev,
      onlyUnmemorized: !prev.onlyUnmemorized,
    }));
  }, []);

  // Keyboard shortcuts on home screen
  // Global Ctrl+K / Cmd+K Quick Dictionary Shortcut
  useEffect(() => {
    if (!authUser) return;
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (viewRef.current === 'quick_search') {
          handleClosePage();
        } else {
          navigateToView('quick_search');
        }
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [authUser, handleClosePage, navigateToView]);

  useEffect(() => {
    if (!authUser) return;
    if (view !== 'home' || !registeredUsername || isMenuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleStart();
      } else if (e.code === 'KeyQ') {
        e.preventDefault();
        handleOpenQuiz();
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        handleOpenExam();
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        navigateToView('profile');
      } else if (e.code === 'KeyS') {
        e.preventDefault();
        handleOpenSettings('display');
      } else if (e.code === 'KeyW') {
        e.preventDefault();
        navigateToView('wordbook');
      } else if (e.code === 'KeyG') {
        e.preventDefault();
        navigateToView('grammar');
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        navigateToView('history');
      } else if (e.code === 'KeyD') {
        e.preventDefault();
        navigateToView('dashboard');
      } else if (e.code === 'KeyA') {
        e.preventDefault();
        navigateToView('admin');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    authUser,
    view,
    registeredUsername,
    isMenuOpen,
    handleStart,
    handleOpenQuiz,
    handleOpenExam,
    handleOpenSettings,
    navigateToView,
  ]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [view]);

  const isConvertedPage = PAGE_MODAL_VIEWS.has(view);
  const showMobileBottomNav =
    view !== 'timer' &&
    !(view === 'exam' && isExamActive) &&
    !(view === 'quiz' && isQuizActive);

  const mobileNavActiveTab: MobileNavTab =
    view === 'timer_setup'
      ? 'timer_setup'
      : view === 'wordbook' ||
        view === 'etymology' ||
        view === 'confusable' ||
        view === 'irregular_verbs' ||
        view === 'pronouns' ||
        view === 'notebook' ||
        view === 'textbook'
      ? 'wordbook'
      : view === 'grammar'
      ? 'grammar'
      : view === 'exam'
      ? 'exam'
      : 'home';

  if (!authReady) {
    return (
      <div className="min-h-screen warm-canvas-bg flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/assets/aistudio/IMG_0088_76d3f81d.png"
            alt="Leapest"
            className="w-14 h-14 rounded-full object-cover border-2 border-[#C9A45C]/70 animate-pulse"
          />
          <p className="text-xs font-bold text-[#6D5B8A] dark:text-purple-300">
            認証状態を確認中...
          </p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <AuthGateScreen theme={theme} onToggleTheme={handleToggleTheme} />;
  }

  return (
    <div className="min-h-screen font-sans antialiased relative overflow-x-clip">
      {!emailVerified && (
        <div className="sticky top-0 z-30 px-3 py-2 bg-amber-50/95 dark:bg-amber-950/90 border-b border-amber-300/80 dark:border-amber-800/70 backdrop-blur-sm">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-900 dark:text-amber-100">
            <span className="font-bold leading-snug">
              Firebase手書き同期を有効にするため、{authUser.email} 宛の確認メールリンクを開いてください。
              {verifyNotice ? `（${verifyNotice}）` : ''}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={async () => {
                  setVerifyBusy(true);
                  setVerifyNotice(null);
                  try {
                    await resendVerificationEmail();
                    setVerifyNotice('再送しました');
                  } catch {
                    setVerifyNotice('再送に失敗しました。少し待ってお試しください');
                  } finally {
                    setVerifyBusy(false);
                  }
                }}
                className="px-2.5 py-1 rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-[#1F183B] font-bold hover:bg-amber-100/70 dark:hover:bg-amber-900/40 disabled:opacity-50 cursor-pointer"
              >
                確認メール再送
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={async () => {
                  if (!auth.currentUser) return;
                  setVerifyBusy(true);
                  setVerifyNotice(null);
                  try {
                    await auth.currentUser.reload();
                    await auth.currentUser.getIdToken(true);
                    const verified = Boolean(auth.currentUser.emailVerified);
                    setEmailVerified(verified);
                    if (!verified) {
                      setVerifyNotice('まだ確認が完了していません');
                    }
                  } catch {
                    setVerifyNotice('更新に失敗しました');
                  } finally {
                    setVerifyBusy(false);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold disabled:opacity-50 cursor-pointer"
              >
                確認済みを反映
              </button>
            </div>
          </div>
        </div>
      )}
      <FallingAlphabetOverlay enabled={settings.fallingAlphabetEnabled !== false} />

      <div
        className={`w-full overflow-x-clip warm-canvas-bg text-[#1E1638] dark:text-[#F5F3FF] flex ${
          view === 'quiz' && isQuizActive ? 'h-dvh max-h-dvh overflow-hidden' : 'min-h-screen'
        }`}
      >
        {/* Persistent Desktop Left Sidebar across the entire app */}
        <LeapestSidebar
          activeView={view}
          onNavigate={navigateToView}
          onOpenSettings={() => handleOpenSettings('appearance')}
          onOpenGuide={() => navigateToView('guide')}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleSidebarCollapse}
        />

        {/* Shared Workspace Column with Atmospheric Castle Sky Backdrop */}
        <div
          className={`flex-1 min-w-0 relative flex flex-col ${
            view === 'quiz' && isQuizActive ? 'h-dvh max-h-dvh overflow-hidden' : ''
          }`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 left-0 h-[360px] sm:h-[420px] overflow-hidden z-0"
          >
            <ParallaxLayer speed={0.22} maxOffset={90} className="w-full h-full">
              <img
                src={theme === 'dark' ? heroDarkImg : heroLightImg}
                alt=""
                className="w-full h-full object-cover object-right scale-[1.12] -translate-y-4 opacity-95 dark:opacity-90"
              />
            </ParallaxLayer>
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#F4F2FA] dark:to-[#141026]" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#F4F2FA] via-[#F4F2FA]/75 to-transparent sm:via-[#F4F2FA]/35 dark:from-[#141026] dark:via-[#141026]/80 dark:to-transparent sm:dark:via-[#141026]/40" />
          </div>

          {/* Crisp editorial transition sweep line when navigating between views */}
          {!(view === 'quiz' && isQuizActive) && (
            <div
              key={`sweep-${view}`}
              aria-hidden="true"
              className="pointer-events-none fixed top-0 left-0 right-0 h-[2px] z-[60] bg-gradient-to-r from-purple-400 via-violet-600 to-purple-300 animate-page-sweep"
            />
          )}

          <div
            key={view}
            className={`relative z-10 flex-1 min-w-0 leapest-workspace-main ${
              view === 'quiz' && isQuizActive
                ? 'h-full min-h-0 flex flex-col overflow-hidden'
                : navDirection === 'back'
                ? 'animate-page-slide-back'
                : 'animate-page-slide-forward'
            } ${
              showMobileBottomNav ? 'pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] md:pb-0' : ''
            }`}
          >
            {view === 'home' && (
              <HomeScreen
                settings={settings}
                words={masterWords}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                onStart={handleStart}
                onOpenQuiz={() => handleOpenQuiz()}
                onOpenExam={() => handleOpenExam()}
                onOpenProfile={() => navigateToView('profile')}
                onOpenLeaderboard={() => navigateToView('leaderboard')}
                onOpenSettings={handleOpenSettings}
                onOpenHistory={() => navigateToView('history')}
                onOpenDashboard={() => navigateToView('dashboard')}
                onOpenWordbook={() => handleOpenWordbook('words')}
                onOpenIdioms={() => handleOpenWordbook('idioms')}
                idiomsCount={idiomWords.length}
                onOpenSyntax={() => handleOpenWordbook('syntax')}
                syntaxCount={syntaxWords.length}
                onOpenEtymology={() => navigateToView('etymology')}
                onOpenConfusable={() => navigateToView('confusable')}
                onOpenIrregularVerbs={() => navigateToView('irregular_verbs')}
                onOpenPronouns={() => navigateToView('pronouns')}
                onOpenGrammar={() => navigateToView('grammar')}
                grammarCount={grammarItems.length}
                onOpenTextbook={() => navigateToView('textbook')}
                onOpenNotebook={() => navigateToView('notebook')}
                onOpenAdmin={() => navigateToView('admin')}
                onOpenGuide={() => navigateToView('guide')}
                onOpenMenu={() => setIsMenuOpen(true)}
                onOpenQuickSearch={() => navigateToView('quick_search')}
                onOpenSpeedReview={handleOpenSpeedReview}
                publishedTips={publishedTips}
                onOpenWordTips={() => navigateToView('word_tips')}
                examGoal={examGoal}
                onOpenExamCountdown={() => navigateToView('exam_countdown')}
                onOpenCalendar={() => navigateToView('calendar')}
                onQuickIntervalChange={handleQuickIntervalChange}
                onQuickRangeChange={handleQuickRangeChange}
                onDisplayModeChange={handleDisplayModeChange}
                onToggleOnlyUnmemorized={handleToggleOnlyUnmemorized}
                onMasteryChanged={bumpMasteryVersion}
                masteryVersion={masteryVersion}
                isSyncingSheet={isSyncingSheet}
                lastSyncedTime={lastSyncedTime}
                onSyncSheet={() => handleSyncSheet(true)}
              />
            )}

            {/* Slim Frosted Top Bar for All Converted Full Pages */}
            {isConvertedPage && (
              <header className="relative z-20 px-4 sm:px-6 lg:px-8 pt-3.5 sm:pt-5 pb-2">
                <div className="max-w-[1220px] mx-auto flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setIsMenuOpen(true)}
                      aria-label="メニューを開く"
                      className="lg:hidden w-10 h-10 rounded-xl bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/70 dark:border-purple-400/20 flex items-center justify-center text-[#3A2D5C] dark:text-purple-100 shrink-0 cursor-pointer"
                    >
                      <Menu className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleClosePage}
                      className="h-10 px-3 sm:px-3.5 rounded-full bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/75 dark:border-purple-400/20 text-[#3A2D5C] dark:text-purple-100 hover:border-purple-400/60 flex items-center gap-1.5 text-xs font-bold shrink-0 cursor-pointer transition shadow-xs"
                    >
                      <ArrowLeft className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline">
                        {returnView === 'home' ? 'ホーム' : '戻る'}
                      </span>
                    </button>
                    <h1 className="text-lg sm:text-xl font-extrabold text-[#241748] dark:text-white tracking-wide truncate leading-none">
                      {PAGE_VIEW_TITLES[view] ? (
                        <RubyLabel
                          jp={PAGE_VIEW_TITLES[view]!.jp}
                          en={PAGE_VIEW_TITLES[view]!.en}
                          jpClassName="text-lg sm:text-xl font-extrabold leading-tight"
                          enClassName="text-[9.5px] text-purple-500/80 dark:text-[#E4C988]/80 font-sans not-italic tracking-[0.1em]"
                        />
                      ) : (
                        'Leapest'
                      )}
                    </h1>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {view !== 'quick_search' && (
                      <button
                        type="button"
                        onClick={() => navigateToView('quick_search')}
                        aria-label="クイック検索"
                        className="h-10 px-3 sm:w-52 rounded-full bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/75 dark:border-purple-400/20 text-[#6F628B] dark:text-[#BFB5DB] hover:border-purple-400/60 transition flex items-center gap-2 text-xs font-semibold cursor-pointer shadow-xs"
                      >
                        <Search className="w-4 h-4 shrink-0 text-purple-600/80 dark:text-purple-300" />
                        <span className="hidden sm:inline truncate">キーワードで検索...</span>
                        <span className="hidden md:inline ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-100/80 dark:bg-white/10 text-purple-700/80 dark:text-purple-200">
                          ⌘K
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleToggleTheme}
                      aria-label={theme === 'dark' ? 'ライトモードに切替' : 'ダークモードに切替'}
                      className="w-10 h-10 rounded-full bg-white/85 dark:bg-[#231B42]/85 backdrop-blur-md border border-purple-200/75 dark:border-purple-400/20 text-[#594E78] dark:text-amber-300 hover:border-purple-400/60 flex items-center justify-center transition cursor-pointer shadow-xs"
                    >
                      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateToView('profile')}
                      aria-label="プロフィールを開く"
                      className="w-10 h-10 rounded-full bg-purple-100/95 dark:bg-purple-500/30 border border-purple-300/75 dark:border-purple-300/35 text-purple-700 dark:text-white flex items-center justify-center hover:scale-105 transition cursor-pointer shadow-xs"
                    >
                      <UserCircle2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </header>
            )}

            <Suspense fallback={null}>
              {view === 'timer_setup' && (
                <TimerSetupScreen
                  words={masterWords}
                  idioms={idiomWords}
                  syntaxItems={syntaxWords}
                  settings={settings}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onBack={handleExit}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onOpenAdvancedSettings={() => handleOpenSettings('display')}
                  savedTimerResume={savedTimerResume}
                  onResumeTimer={snapshot => {
                    setSettings(snapshot.settings);
                    setActiveTimerResume(snapshot);
                    navigateToView('timer');
                  }}
                  onDiscardTimerResume={() => {
                    clearSavedTimerSnapshot();
                    setSavedTimerResume(null);
                    setActiveTimerResume(null);
                  }}
                  onStartTimer={newSettings => {
                    clearSavedTimerSnapshot();
                    setSavedTimerResume(null);
                    setActiveTimerResume(null);
                    setSettings(newSettings);
                    setSessionShuffleSeed(s => s + 1);
                    navigateToView('timer');
                  }}
                />
              )}

              {view === 'timer' && (
                <TimerScreen
                  key={activeTimerResume ? `resume-${activeTimerResume.savedAt}` : `fresh-${sessionShuffleSeed}`}
                  words={timerSessionWords}
                  settings={settings}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onExit={handleExit}
                  onDisableUnmemorizedFilter={() => {
                    setActiveTimerResume(null);
                    setSettings(prev => ({
                      ...prev,
                      onlyUnmemorized: false,
                      weakWordsOnly: false,
                      customListId: undefined,
                    }));
                    navigateToView('home');
                  }}
                  onOpenHistory={() => navigateToView('history')}
                  onOpenDashboard={() => navigateToView('dashboard')}
                  onUpdateDisplayPrefs={prefs =>
                    setSettings(prev => ({ ...prev, displayPrefs: prefs }))
                  }
                  onMasteryChanged={bumpMasteryVersion}
                  resumeSnapshot={activeTimerResume}
                  onSavedSnapshotChange={setSavedTimerResume}
                />
              )}

              {view === 'wordbook' && (
                <WordbookScreen
                  words={masterWords}
                  idioms={idiomWords}
                  syntaxItems={syntaxWords}
                  dataset={wordbookDataset}
                  onChangeDataset={setWordbookDataset}
                  settings={settings}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onOpenGrammar={() => navigateToView('grammar')}
                  onStartWithRange={handleStartWithRange}
                  onStartQuizWithWords={handleOpenQuiz}
                  onOpenExamWithScope={scope => handleOpenExam(scope)}
                  onOpenDashboard={() => navigateToView('dashboard')}
                  onMasteryChanged={bumpMasteryVersion}
                  isSyncingSheet={isSyncingSheet}
                  onSyncSheet={() => handleSyncSheet(true)}
                  initialDetailWordId={pendingWordbookDetailId}
                  onConsumeInitialDetail={handleConsumePendingDetail}
                />
              )}

              {view === 'quiz' && (
                <QuizScreen
                  words={masterWords}
                  idioms={idiomWords}
                  syntaxItems={syntaxWords}
                  grammarItems={grammarItems}
                  initialDataset={quizRange?.dataset ?? 'words'}
                  settings={settings}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onOpenDashboard={() => navigateToView('dashboard')}
                  onQuizComplete={bumpMasteryVersion}
                  onMasteryChanged={bumpMasteryVersion}
                  initialRangeStart={quizRange?.start}
                  initialRangeEnd={quizRange?.end}
                  initialOnlyUnmemorized={quizRange?.onlyUnmemorized}
                  initialCustomListId={quizRange?.customListId}
                  onUpdateQuizActive={setIsQuizActive}
                />
              )}

              {view === 'exam' && (
                <ExamModeScreen
                  words={masterWords}
                  idioms={idiomWords}
                  syntaxItems={syntaxWords}
                  initialDataset={examScope?.dataset ?? 'words'}
                  theme={theme}
                  soundVolume={settings.soundVolume}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onExamComplete={bumpMasteryVersion}
                  onMasteryChanged={bumpMasteryVersion}
                  onUpdateExamActive={setIsExamActive}
                  initialScope={examScope}
                />
              )}

              {view === 'etymology' && (
                <EtymologyReferenceScreen
                  words={masterWords}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onMasteryChanged={bumpMasteryVersion}
                />
              )}

              {view === 'confusable' && (
                <ConfusableWordsScreen
                  words={masterWords}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onMasteryChanged={bumpMasteryVersion}
                />
              )}

              {view === 'irregular_verbs' && (
                <IrregularVerbsScreen
                  words={masterWords}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onMasteryChanged={bumpMasteryVersion}
                />
              )}

              {view === 'pronouns' && (
                <PronounsReferenceScreen
                  words={masterWords}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onMasteryChanged={bumpMasteryVersion}
                />
              )}

              {view === 'grammar' && (
                <GrammarStudioScreen
                  items={grammarItems}
                  allWords={masterWords}
                  customLists={customWordListsMemo}
                  theme={theme}
                  soundVolume={settings.soundVolume}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenWordbook={() => navigateToView('wordbook')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  isSyncingSheet={isSyncingSheet}
                  lastSyncedTime={grammarLastSyncedTime}
                  onSyncSheet={() => handleSyncSheet(true)}
                  onMasteryChanged={bumpMasteryVersion}
                />
              )}

              {view === 'notebook' && (
                <HandwritingNotebookScreen
                  words={masterWords}
                  idioms={idiomWords}
                  syntaxItems={syntaxWords}
                  grammarItems={grammarItems}
                  initialDataset={wordbookDataset}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onMasteryChanged={bumpMasteryVersion}
                />
              )}

              {view === 'textbook' && (
                <TextbookReaderScreen
                  words={masterWords}
                  idioms={idiomWords}
                  syntaxItems={syntaxWords}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onBackToHome={() => navigateToView('home')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  onJumpToDeckItem={handleJumpToDeckItem}
                  onMasteryChanged={bumpMasteryVersion}
                />
              )}

              {/* All Formerly-Floating Windows Rendered as Full Pages */}
              {isConvertedPage && (
                <div className="leapest-page-host w-full max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8 pt-2 sm:pt-4 pb-10">
                  {view === 'settings' && (
                    <SettingsModal
                      isOpen={true}
                      onClose={handleClosePage}
                      settings={settings}
                      onSave={newSettings => setSettings(newSettings)}
                      theme={theme}
                      onChangeTheme={setTheme}
                      appearance={appearance}
                      onChangeAppearance={setAppearance}
                      totalAvailableWords={masterWords.length}
                      initialTab={settingsTab}
                    />
                  )}

                  {view === 'history' && (
                    <HistoryModal
                      isOpen={true}
                      onClose={handleClosePage}
                      onOpenDashboard={() => navigateToView('dashboard')}
                    />
                  )}

                  {view === 'dashboard' && (
                    <DashboardModal
                      isOpen={true}
                      onClose={handleClosePage}
                      words={masterWords}
                      idioms={idiomWords}
                      syntaxItems={syntaxWords}
                      onOpenWordbook={() => handleOpenWordbook('words')}
                      onOpenIdioms={() => handleOpenWordbook('idioms')}
                      onOpenSyntax={() => handleOpenWordbook('syntax')}
                      onOpenQuiz={() => handleOpenQuiz()}
                    />
                  )}

                  {view === 'admin' && (
                    <AdminModal
                      isOpen={true}
                      onClose={handleClosePage}
                      masterWords={masterWords}
                      settings={settings}
                      onUpdateSettings={s => setSettings(s)}
                      isSyncingSheet={isSyncingSheet}
                      lastSyncedTime={lastSyncedTime}
                      onSyncSheet={() => handleSyncSheet(true)}
                      rawCsvText={rawCsvText}
                      wordOverrides={wordOverrides}
                      onSaveWordOverride={handleSaveWordOverride}
                      onRemoveWordOverride={handleRemoveWordOverride}
                      onClearAllWordOverrides={handleClearAllWordOverrides}
                      onForceSyncWithCsv={async () => {
                        await handleSyncSheet(true);
                        setRawCsvText(getStoredRawCsvText() || getLatestRawCsvText());
                      }}
                      onMasteryChanged={bumpMasteryVersion}
                    />
                  )}

                  {view === 'leaderboard' && (
                    <LeaderboardModal
                      isOpen={true}
                      onClose={handleClosePage}
                      words={masterWords}
                      theme={theme}
                    />
                  )}

                  {view === 'profile' && (
                    <LearnerProfileModal
                      isOpen={true}
                      onClose={handleClosePage}
                      words={masterWords}
                      idioms={idiomWords}
                      syntaxItems={syntaxWords}
                      examGoal={examGoal}
                      onOpenExamCountdown={() => navigateToView('exam_countdown')}
                      onOpenDashboard={() => navigateToView('dashboard')}
                      onStartWeakTimer={() => {
                        setActiveTimerResume(null);
                        setSettings(prev => ({
                          ...prev,
                          dataset: 'words',
                          rangeStart: 1,
                          rangeEnd: masterWords.length,
                          weakWordsOnly: true,
                          customListId: undefined,
                        }));
                        setSessionShuffleSeed(s => s + 1);
                        navigateToView('timer');
                      }}
                    />
                  )}

                  {view === 'exam_countdown' && (
                    <ExamCountdownModal
                      isOpen={true}
                      onClose={handleClosePage}
                      currentGoal={examGoal}
                      onGoalChanged={goal => setExamGoal(goal)}
                    />
                  )}

                  {view === 'calendar' && (
                    <SchoolCalendarModal
                      isOpen={true}
                      onClose={handleClosePage}
                      examGoal={examGoal}
                      totalWords={masterWords.length}
                      masteredCount={masteredCount}
                      weakCount={getWeakWords(masterWords).length}
                      onOpenExamCountdown={() => navigateToView('exam_countdown')}
                    />
                  )}

                  {view === 'guide' && (
                    <OnboardingGuideModal
                      isOpen={true}
                      onClose={handleClosePage}
                      onStartTimer={() => navigateToView('timer_setup')}
                      onOpenQuiz={() => handleOpenQuiz()}
                    />
                  )}

                  {view === 'quick_search' && (
                    <QuickDictionaryModal
                      isOpen={true}
                      onClose={handleClosePage}
                      words={masterWords}
                      idioms={idiomWords}
                      syntaxItems={syntaxWords}
                      onMasteryChanged={bumpMasteryVersion}
                    />
                  )}

                  {view === 'pdf_print' && (
                    <WordbookPrintModal
                      isOpen={true}
                      onClose={handleClosePage}
                      allWords={masterWords}
                      filteredWords={masterWords}
                      allIdioms={idiomWords}
                      filteredIdioms={idiomWords}
                      allSyntaxItems={syntaxWords}
                      filteredSyntaxItems={syntaxWords}
                      customLists={customWordListsMemo}
                      initialScopeLabel={`全単語 (${masterWords.length}語)`}
                      initialMode="quiz"
                      allGrammarItems={grammarItems}
                    />
                  )}

                  {view === 'word_tips' && (
                    <WordTipsModal
                      isOpen={true}
                      onClose={handleClosePage}
                      tips={publishedTips}
                    />
                  )}
                </div>
              )}
            </Suspense>
          </div>
        </div>
      </div>

      {showMobileBottomNav && (
        <MobileBottomNav
          activeTab={mobileNavActiveTab}
          onSelectHome={() => navigateToView('home')}
          onSelectWordbook={() => navigateToView('wordbook')}
          onSelectGrammar={() => navigateToView('grammar')}
          onSelectTimer={() => navigateToView('timer_setup')}
          onSelectExam={() => handleOpenExam()}
        />
      )}

      {/* Sync Feedback Toast */}
      {syncFeedback && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-white/95 dark:bg-[#261F47] border border-purple-200/80 dark:border-purple-400/35 text-[#2B1F4A] dark:text-purple-50 text-xs px-4 py-2.5 rounded-2xl shadow-lg dark:shadow-2xl flex items-center gap-2 backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
          <span className="font-medium">{syncFeedback}</span>
        </div>
      )}

      {/* Mandatory First-Launch Username Registration Gate */}
      {!registeredUsername && (
        <Suspense fallback={null}>
          <UsernameRegistrationModal
            isOpen={!registeredUsername}
            onRegistered={name => {
              setRegisteredUsername(name);
              bumpMasteryVersion();
            }}
          />
        </Suspense>
      )}

      {/* Mobile Left-Sliding Navigation Drawer (mirrors LeapestSidebar) */}
      <HamburgerMenuDrawer
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        activeView={view}
        onSelectHome={() => {
          setIsMenuOpen(false);
          navigateToView('home');
        }}
        onStartTimer={() => {
          setIsMenuOpen(false);
          navigateToView('timer_setup');
        }}
        onOpenWordbook={() => {
          setIsMenuOpen(false);
          handleOpenWordbook('words');
        }}
        onOpenIdioms={() => {
          setIsMenuOpen(false);
          handleOpenWordbook('idioms');
        }}
        onOpenSyntax={() => {
          setIsMenuOpen(false);
          handleOpenWordbook('syntax');
        }}
        onOpenQuickSearch={() => {
          setIsMenuOpen(false);
          navigateToView('quick_search');
        }}
        onOpenSpeedReview={() => {
          setIsMenuOpen(false);
          handleOpenSpeedReview();
        }}
        onOpenPdfQuiz={() => {
          setIsMenuOpen(false);
          navigateToView('pdf_print');
        }}
        onOpenEtymology={() => {
          setIsMenuOpen(false);
          navigateToView('etymology');
        }}
        onOpenConfusable={() => {
          setIsMenuOpen(false);
          navigateToView('confusable');
        }}
        onOpenIrregularVerbs={() => {
          setIsMenuOpen(false);
          navigateToView('irregular_verbs');
        }}
        onOpenPronouns={() => {
          setIsMenuOpen(false);
          navigateToView('pronouns');
        }}
        onOpenGrammar={() => {
          setIsMenuOpen(false);
          navigateToView('grammar');
        }}
        onOpenTextbook={() => {
          setIsMenuOpen(false);
          navigateToView('textbook');
        }}
        onOpenNotebook={() => {
          setIsMenuOpen(false);
          navigateToView('notebook');
        }}
        onOpenQuiz={() => {
          setIsMenuOpen(false);
          handleOpenQuiz();
        }}
        onOpenExam={() => {
          setIsMenuOpen(false);
          handleOpenExam();
        }}
        onOpenProfile={() => {
          setIsMenuOpen(false);
          navigateToView('profile');
        }}
        onOpenExamCountdown={() => {
          setIsMenuOpen(false);
          navigateToView('exam_countdown');
        }}
        onOpenSchoolCalendar={() => {
          setIsMenuOpen(false);
          navigateToView('calendar');
        }}
        onOpenLeaderboard={() => {
          setIsMenuOpen(false);
          navigateToView('leaderboard');
        }}
        onOpenDashboard={() => {
          setIsMenuOpen(false);
          navigateToView('dashboard');
        }}
        onOpenHistory={() => {
          setIsMenuOpen(false);
          navigateToView('history');
        }}
        onOpenSettings={tab => {
          setIsMenuOpen(false);
          handleOpenSettings(tab);
        }}
        onOpenAdmin={() => {
          setIsMenuOpen(false);
          navigateToView('admin');
        }}
        onOpenWordTips={() => {
          setIsMenuOpen(false);
          navigateToView('word_tips');
        }}
        onOpenGuide={() => {
          setIsMenuOpen(false);
          navigateToView('guide');
        }}
        onSyncSheet={() => handleSyncSheet(true)}
        isSyncingSheet={isSyncingSheet}
        rankTitle={rankInfo.title}
        level={rankInfo.level}
        xp={userProfile.xp || 0}
        masteredCount={masteredCount}
        totalWordsCount={masterWords.length}
        userEmail={authUser.email}
        userDisplayName={authUser.displayName}
        userPhotoUrl={authUser.photoURL}
        onSignOut={() => {
          void signOutAccount();
        }}
      />
    </div>
  );
}
