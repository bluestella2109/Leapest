import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode } from './types';
import { getLeapWords, parseCsv, getLatestRawCsvText } from './utils/csv';
import {
  getInitialSheetWords,
  getLastSyncTimestamp,
  fetchRealtimeGoogleSheetWords,
  getStoredRawCsvText,
} from './utils/googleSheets';
import { HomeScreen } from './components/HomeScreen';
import { TimerScreen } from './components/TimerScreen';
import { SettingsModal } from './components/SettingsModal';
import { HistoryModal } from './components/HistoryModal';
import { RankingModal } from './components/RankingModal';
import { NicknameModal } from './components/NicknameModal';
import { AdminModal } from './components/AdminModal';
import { WordbookScreen } from './components/WordbookScreen';
import { QuizScreen } from './components/QuizScreen';
import {
  getWordOverrides,
  saveWordOverride,
  removeWordOverride,
  clearAllWordOverrides,
  applyWordOverrides,
  WordOverrideMap,
  purgeLegacyMasterWords,
} from './utils/admin';
import {
  auth,
  onAuthStateChanged,
  signInWithGoogle,
  signOutGoogle,
  User as FirebaseUser,
} from './firebase';
import {
  CloudLeaderboardDoc,
  subscribeToCloudLeaderboard,
  syncUserRankingToFirestore,
  adminDeleteLeaderboardEntry,
  adminResetLeaderboardEntry,
  buildMergedLeaderboard,
  getUserRankingSummaryFromList,
} from './utils/ranking';
import { getUserProfile } from './utils/history';

const STORAGE_KEY = 'vocatimer_leap_settings_v4';
const THEME_STORAGE_KEY = 'vocatimer_theme_v1';

const DEFAULT_SETTINGS: TimerSettings = {
  intervalSeconds: 10,
  cooldownSeconds: 1.0,
  rangeStart: 1,
  rangeEnd: 100,
  displayMode: 'timer_only',
  soundEnabled: true,
  soundType: 'chime',
  soundVolume: 0.8,
  speechEnabled: false,
  showMeaning: true,
  showExamples: true,
  meaningTimingMode: 'immediate',
  meaningDelaySeconds: 2.0,
  shuffle: false,
  loop: false,
};

export default function App() {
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
          showExamples: parsed.showExamples !== false,
        };
      }
    } catch (e) {
      console.warn('Failed to parse saved settings:', e);
    }
    return DEFAULT_SETTINGS;
  });

  const [view, setView] = useState<'home' | 'timer' | 'wordbook' | 'quiz'>('home');
  const [quizRange, setQuizRange] = useState<{ start: number; end: number } | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'display' | 'time' | 'range' | 'audio'>('display');
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isRankingOpen, setIsRankingOpen] = useState(false);
  const [isNicknameOpen, setIsNicknameOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);

  // Firebase Auth & Real-time Leaderboard
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudEntries, setCloudEntries] = useState<CloudLeaderboardDoc[]>([]);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [currentSessionElapsed, setCurrentSessionElapsed] = useState(0);
  const lastCloudSyncElapsedRef = useRef<number>(0);

  // Per-word overrides
  const [wordOverrides, setWordOverrides] = useState<WordOverrideMap>(() => getWordOverrides());

  // Raw CSV text & Real-time Google Sheet sync
  const [rawCsvText, setRawCsvText] = useState<string>(() => getStoredRawCsvText() || getLatestRawCsvText());
  const [sheetWords, setSheetWords] = useState<WordItem[]>(() => getInitialSheetWords());
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<number | null>(() => getLastSyncTimestamp());
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, user => {
      setFirebaseUser(user);
      if (user) {
        const profile = getUserProfile();
        syncUserRankingToFirestore(user, profile, 'online', 0).catch(err => {
          console.warn('Initial cloud sync warning:', err);
        });
      }
    });
    return () => unsub();
  }, []);

  // Firestore real-time leaderboard listener
  useEffect(() => {
    const unsub = subscribeToCloudLeaderboard(
      entries => {
        setCloudEntries(entries);
        setCloudError(null);
      },
      err => {
        console.warn('Cloud leaderboard listener error:', err);
        setCloudError('クラウドランキングの読み込み中に問題が発生しました。');
      }
    );
    return () => unsub();
  }, []);

  const handleSyncToCloudNow = useCallback(
    async (status: 'studying' | 'online' | 'offline' = 'online', bonusSeconds = 0) => {
      if (!firebaseUser) return;
      setIsSyncingCloud(true);
      try {
        const profile = getUserProfile();
        await syncUserRankingToFirestore(firebaseUser, profile, status, bonusSeconds);
        setCloudError(null);
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'ランキング同期に失敗しました');
      } finally {
        setIsSyncingCloud(false);
      }
    },
    [firebaseUser]
  );

  const handleGoogleSignIn = useCallback(async () => {
    setCloudError(null);
    setIsSyncingCloud(true);
    try {
      const user = await signInWithGoogle();
      const profile = getUserProfile();
      await syncUserRankingToFirestore(user, profile, view === 'timer' ? 'studying' : 'online', 0);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Googleログインに失敗しました');
    } finally {
      setIsSyncingCloud(false);
    }
  }, [view]);

  const handleGoogleSignOut = useCallback(async () => {
    try {
      await signOutGoogle();
    } catch (err) {
      console.warn('Sign out warning:', err);
    }
  }, []);

  const handleElapsedTick = useCallback(
    (elapsedSec: number) => {
      setCurrentSessionElapsed(elapsedSec);
      if (firebaseUser && elapsedSec - lastCloudSyncElapsedRef.current >= 20) {
        lastCloudSyncElapsedRef.current = elapsedSec;
        syncUserRankingToFirestore(firebaseUser, getUserProfile(), 'studying', elapsedSec).catch(() => {});
      }
    },
    [firebaseUser]
  );

  // Merged leaderboard & rank summary for headers
  const mergedLeaderboard = useMemo(
    () => buildMergedLeaderboard(cloudEntries, 'total', currentSessionElapsed, firebaseUser?.uid),
    [cloudEntries, currentSessionElapsed, firebaseUser?.uid]
  );

  const userRankSummary = useMemo(
    () => getUserRankingSummaryFromList(mergedLeaderboard, 'total'),
    [mergedLeaderboard]
  );

  // Google Spreadsheet real-time CSV sync
  const handleSyncSheet = useCallback(async (isManual = true) => {
    setIsSyncingSheet(true);
    try {
      const result = await fetchRealtimeGoogleSheetWords();
      setSheetWords(result.words);
      setLastSyncedTime(result.timestamp);
      setRawCsvText(getStoredRawCsvText() || getLatestRawCsvText());
      if (isManual) {
        setSyncFeedback(`スプレッドシートから最新 ${result.words.length} 単語を取得しました！`);
        setTimeout(() => setSyncFeedback(null), 3500);
      }
    } catch (err) {
      console.warn('Realtime Google Sheet fetch error:', err);
      if (isManual) {
        setSyncFeedback('スプレッドシートの取得に失敗しました。ローカルデータを使用します。');
        setTimeout(() => setSyncFeedback(null), 4000);
      }
    } finally {
      setIsSyncingSheet(false);
    }
  }, []);

  useEffect(() => {
    purgeLegacyMasterWords();
    handleSyncSheet(false);
  }, [handleSyncSheet]);

  const handleOpenSettings = useCallback((tab: 'display' | 'time' | 'range' | 'audio' = 'display') => {
    setSettingsTab(tab);
    setIsSettingsOpen(true);
  }, []);

  const handleStartWithRange = useCallback((start: number, end: number) => {
    setSettings(prev => ({
      ...prev,
      rangeStart: start,
      rangeEnd: end,
    }));
    lastCloudSyncElapsedRef.current = 0;
    setCurrentSessionElapsed(0);
    setView('timer');
  }, []);

  const handleOpenQuiz = useCallback((start?: number, end?: number) => {
    if (start !== undefined && end !== undefined) {
      setQuizRange({ start, end });
    } else {
      setQuizRange(null);
    }
    setView('quiz');
  }, []);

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
    const startIdx = Math.max(0, settings.rangeStart - 1);
    const endIdx = Math.min(masterWords.length, settings.rangeEnd);
    let slice = masterWords.slice(startIdx, endIdx);

    if (slice.length === 0) {
      slice = masterWords.slice(0, Math.min(100, masterWords.length));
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
  }, [masterWords, settings.rangeStart, settings.rangeEnd, settings.shuffle]);

  const handleStart = useCallback(() => {
    lastCloudSyncElapsedRef.current = 0;
    setCurrentSessionElapsed(0);
    setView('timer');
  }, []);

  const handleExit = useCallback(() => {
    setCurrentSessionElapsed(0);
    lastCloudSyncElapsedRef.current = 0;
    setView('home');
    handleSyncToCloudNow('online', 0);
  }, [handleSyncToCloudNow]);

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

  // Keyboard shortcuts on home screen
  useEffect(() => {
    const isAnyModalOpen = isSettingsOpen || isHistoryOpen || isRankingOpen || isNicknameOpen || isAdminOpen;
    if (view !== 'home' || isAnyModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleStart();
      } else if (e.code === 'KeyQ') {
        e.preventDefault();
        handleOpenQuiz();
      } else if (e.code === 'KeyS') {
        e.preventDefault();
        handleOpenSettings('display');
      } else if (e.code === 'KeyW') {
        e.preventDefault();
        setView('wordbook');
      } else if (e.code === 'KeyL') {
        e.preventDefault();
        setIsRankingOpen(true);
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        setIsHistoryOpen(true);
      } else if (e.code === 'KeyN') {
        e.preventDefault();
        setIsNicknameOpen(true);
      } else if (e.code === 'KeyA') {
        e.preventDefault();
        setIsAdminOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    view,
    isSettingsOpen,
    isHistoryOpen,
    isRankingOpen,
    isNicknameOpen,
    isAdminOpen,
    handleStart,
    handleOpenQuiz,
    handleOpenSettings,
  ]);

  return (
    <div className="min-h-screen font-sans antialiased">
      {view === 'home' && (
        <HomeScreen
          settings={settings}
          words={masterWords}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onStart={handleStart}
          onOpenQuiz={() => handleOpenQuiz()}
          onOpenSettings={handleOpenSettings}
          onOpenHistory={() => setIsHistoryOpen(true)}
          onOpenRanking={() => setIsRankingOpen(true)}
          onOpenNickname={() => setIsNicknameOpen(true)}
          onOpenWordbook={() => setView('wordbook')}
          onOpenAdmin={() => setIsAdminOpen(true)}
          onQuickIntervalChange={handleQuickIntervalChange}
          onQuickRangeChange={handleQuickRangeChange}
          onDisplayModeChange={handleDisplayModeChange}
          isSyncingSheet={isSyncingSheet}
          lastSyncedTime={lastSyncedTime}
          onSyncSheet={() => handleSyncSheet(true)}
          userRank={userRankSummary.rank}
          totalParticipants={userRankSummary.totalParticipants}
          isCloudSynced={Boolean(firebaseUser)}
        />
      )}

      {view === 'timer' && (
        <TimerScreen
          words={sessionWords}
          settings={settings}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onExit={handleExit}
          onOpenRanking={() => setIsRankingOpen(true)}
          onOpenHistory={() => setIsHistoryOpen(true)}
          onSessionRecorded={() => handleSyncToCloudNow('online', 0)}
          onElapsedTick={handleElapsedTick}
          userRank={userRankSummary.rank}
          totalParticipants={userRankSummary.totalParticipants}
        />
      )}

      {view === 'wordbook' && (
        <WordbookScreen
          words={masterWords}
          settings={settings}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onBackToHome={() => setView('home')}
          onStartWithRange={handleStartWithRange}
          onStartQuizWithWords={(s, e) => handleOpenQuiz(s, e)}
          isSyncingSheet={isSyncingSheet}
          onSyncSheet={() => handleSyncSheet(true)}
        />
      )}

      {view === 'quiz' && (
        <QuizScreen
          words={masterWords}
          settings={settings}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onBackToHome={() => setView('home')}
          onQuizComplete={() => handleSyncToCloudNow('online', 0)}
          initialRangeStart={quizRange?.start}
          initialRangeEnd={quizRange?.end}
        />
      )}

      {/* Sync Feedback Toast */}
      {syncFeedback && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 dark:bg-slate-800 border border-emerald-500/80 text-emerald-200 text-xs px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-medium">{syncFeedback}</span>
        </div>
      )}

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSave={newSettings => setSettings(newSettings)}
        theme={theme}
        onChangeTheme={setTheme}
        totalAvailableWords={masterWords.length}
        initialTab={settingsTab}
      />

      {/* History Modal */}
      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onOpenRanking={() => {
          setIsHistoryOpen(false);
          setIsRankingOpen(true);
        }}
      />

      {/* Ranking Modal */}
      <RankingModal
        isOpen={isRankingOpen}
        onClose={() => setIsRankingOpen(false)}
        onOpenNicknameModal={() => setIsNicknameOpen(true)}
        cloudEntries={cloudEntries}
        firebaseUser={firebaseUser}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleSignOut={handleGoogleSignOut}
        isSyncingCloud={isSyncingCloud}
        cloudError={cloudError}
        currentSessionElapsed={currentSessionElapsed}
      />

      {/* Nickname Modal */}
      <NicknameModal
        isOpen={isNicknameOpen}
        onClose={() => setIsNicknameOpen(false)}
        onSaved={() => {
          handleSyncToCloudNow(view === 'timer' ? 'studying' : 'online', 0);
        }}
        firebaseUser={firebaseUser}
        onGoogleSignIn={handleGoogleSignIn}
      />

      {/* Admin Modal */}
      <AdminModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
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
        cloudEntries={cloudEntries}
        firebaseUser={firebaseUser}
        onGoogleSignIn={handleGoogleSignIn}
        onDeleteLeaderboardEntry={adminDeleteLeaderboardEntry}
        onResetLeaderboardEntry={adminResetLeaderboardEntry}
      />
    </div>
  );
}
