import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode } from './types';
import { getLeapWords, parseCsv, getLatestRawCsvText } from './utils/csv';
import {
  getInitialSheetWords,
  getLastSyncTimestamp,
  fetchRealtimeGoogleSheetWords,
  getStoredRawCsvText,
} from './utils/googleSheets';
import { HomeScreen } from './components/HomeScreen';
import { TimerSetupScreen } from './components/TimerSetupScreen';
import { TimerScreen } from './components/TimerScreen';
import { SettingsModal } from './components/SettingsModal';
import { HistoryModal } from './components/HistoryModal';
import { AdminModal } from './components/AdminModal';
import { DashboardModal } from './components/DashboardModal';
import { WordbookScreen } from './components/WordbookScreen';
import { QuizScreen } from './components/QuizScreen';
import { LeaderboardModal } from './components/LeaderboardModal';
import { FallingAlphabetOverlay } from './components/FallingAlphabetOverlay';
import { autoSyncLeaderboardToSheet } from './utils/rankingService';
import {
  getWordOverrides,
  saveWordOverride,
  removeWordOverride,
  clearAllWordOverrides,
  applyWordOverrides,
  WordOverrideMap,
  purgeLegacyMasterWords,
} from './utils/admin';
import { getMasteredWords } from './utils/wordbook';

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
  onlyUnmemorized: false,
  fallingAlphabetEnabled: true,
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
          onlyUnmemorized: !!parsed.onlyUnmemorized,
          fallingAlphabetEnabled: parsed.fallingAlphabetEnabled !== false,
        };
      }
    } catch (e) {
      console.warn('Failed to parse saved settings:', e);
    }
    return DEFAULT_SETTINGS;
  });

  const [view, setView] = useState<'home' | 'timer_setup' | 'timer' | 'wordbook' | 'quiz'>('home');
  const [quizRange, setQuizRange] = useState<{
    start: number;
    end: number;
    onlyUnmemorized?: boolean;
  } | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'display' | 'time' | 'range' | 'audio'>('display');
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);

  // Version counter bumped whenever user marks/unmarks a word as memorized
  const [masteryVersion, setMasteryVersion] = useState(0);
  const bumpMasteryVersion = useCallback(() => {
    setMasteryVersion(v => v + 1);
    autoSyncLeaderboardToSheet();
  }, []);

  // Background auto-sync of stats to Google Sheets on start
  useEffect(() => {
    autoSyncLeaderboardToSheet();
  }, []);

  // Per-word overrides
  const [wordOverrides, setWordOverrides] = useState<WordOverrideMap>(() => getWordOverrides());

  // Raw CSV text & Real-time Google Sheet sync
  const [rawCsvText, setRawCsvText] = useState<string>(() => getStoredRawCsvText() || getLatestRawCsvText());
  const [sheetWords, setSheetWords] = useState<WordItem[]>(() => getInitialSheetWords());
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<number | null>(() => getLastSyncTimestamp());
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Google Spreadsheet real-time CSV sync
  const handleSyncSheet = useCallback(async (isManual = true) => {
    setIsSyncingSheet(true);
    try {
      const result = await fetchRealtimeGoogleSheetWords();
      setSheetWords(result.words);
      setLastSyncedTime(result.timestamp);
      setRawCsvText(getStoredRawCsvText() || getLatestRawCsvText());
      if (isManual) {
        setSyncFeedback(`スプレッドシートから最新 ${result.words.length} 単語を取得しました`);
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

  const handleStartWithRange = useCallback((start: number, end: number, onlyUnmem?: boolean) => {
    setSettings(prev => ({
      ...prev,
      rangeStart: start,
      rangeEnd: end,
      onlyUnmemorized: onlyUnmem !== undefined ? onlyUnmem : prev.onlyUnmemorized,
    }));
    setView('timer_setup');
  }, []);

  const handleOpenQuiz = useCallback((start?: number, end?: number, onlyUnmem?: boolean) => {
    if (start !== undefined && end !== undefined) {
      setQuizRange({ start, end, onlyUnmemorized: onlyUnmem });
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

    if (settings.onlyUnmemorized) {
      const mastered = getMasteredWords();
      slice = slice.filter(w => !mastered.has(w.id));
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
    settings.rangeStart,
    settings.rangeEnd,
    settings.shuffle,
    settings.onlyUnmemorized,
    masteryVersion,
  ]);

  const handleStart = useCallback(() => {
    setView('timer_setup');
  }, []);

  const handleExit = useCallback(() => {
    setView('home');
  }, []);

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
  useEffect(() => {
    const isAnyModalOpen = isSettingsOpen || isHistoryOpen || isDashboardOpen || isAdminOpen;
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
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        setIsHistoryOpen(true);
      } else if (e.code === 'KeyD') {
        e.preventDefault();
        setIsDashboardOpen(true);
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
    isDashboardOpen,
    isAdminOpen,
    handleStart,
    handleOpenQuiz,
    handleOpenSettings,
  ]);

  return (
    <div className="min-h-screen font-sans antialiased relative">
      <FallingAlphabetOverlay enabled={settings.fallingAlphabetEnabled !== false} />
      {view === 'home' && (
        <HomeScreen
          settings={settings}
          words={masterWords}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onStart={handleStart}
          onOpenQuiz={() => handleOpenQuiz()}
          onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
          onOpenSettings={handleOpenSettings}
          onOpenHistory={() => setIsHistoryOpen(true)}
          onOpenDashboard={() => setIsDashboardOpen(true)}
          onOpenWordbook={() => setView('wordbook')}
          onOpenAdmin={() => setIsAdminOpen(true)}
          onQuickIntervalChange={handleQuickIntervalChange}
          onQuickRangeChange={handleQuickRangeChange}
          onDisplayModeChange={handleDisplayModeChange}
          onToggleOnlyUnmemorized={handleToggleOnlyUnmemorized}
          onMasteryChanged={bumpMasteryVersion}
          isSyncingSheet={isSyncingSheet}
          lastSyncedTime={lastSyncedTime}
          onSyncSheet={() => handleSyncSheet(true)}
        />
      )}

      {view === 'timer_setup' && (
        <TimerSetupScreen
          words={masterWords}
          settings={settings}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onBack={handleExit}
          onOpenAdvancedSettings={() => handleOpenSettings('display')}
          onStartTimer={newSettings => {
            setSettings(newSettings);
            setView('timer');
          }}
        />
      )}

      {view === 'timer' && (
        <TimerScreen
          words={sessionWords}
          settings={settings}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onExit={handleExit}
          onDisableUnmemorizedFilter={() => {
            setSettings(prev => ({ ...prev, onlyUnmemorized: false }));
            setView('home');
          }}
          onOpenHistory={() => setIsHistoryOpen(true)}
          onOpenDashboard={() => setIsDashboardOpen(true)}
          onMasteryChanged={bumpMasteryVersion}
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
          onStartQuizWithWords={handleOpenQuiz}
          onOpenDashboard={() => setIsDashboardOpen(true)}
          onMasteryChanged={bumpMasteryVersion}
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
          onOpenDashboard={() => setIsDashboardOpen(true)}
          onQuizComplete={bumpMasteryVersion}
          onMasteryChanged={bumpMasteryVersion}
          initialRangeStart={quizRange?.start}
          initialRangeEnd={quizRange?.end}
          initialOnlyUnmemorized={quizRange?.onlyUnmemorized}
        />
      )}

      {/* Sync Feedback Toast */}
      {syncFeedback && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#2D1F4B] dark:bg-[#23193A] border border-purple-400/70 text-purple-50 text-xs px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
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
        onOpenDashboard={() => setIsDashboardOpen(true)}
      />

      {/* Analytics & Mastery Dashboard Modal */}
      <DashboardModal
        isOpen={isDashboardOpen}
        onClose={() => setIsDashboardOpen(false)}
        words={masterWords}
        onOpenWordbook={() => setView('wordbook')}
        onOpenQuiz={() => handleOpenQuiz()}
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
        onMasteryChanged={bumpMasteryVersion}
      />
      {/* Leaderboard Modal */}
      <LeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        words={masterWords}
        theme={theme}
      />
    </div>
  );
}
