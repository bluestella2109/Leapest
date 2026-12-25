import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Play,
  Clock,
  BookOpen,
  Volume2,
  Eye,
  Filter,
  Shuffle,
  RotateCw,
  Rocket,
  Hourglass,
  Timer,
  Hand,
  Sun,
  Moon,
  AlertTriangle,
  ArrowRightLeft,
  Settings,
  Sparkles,
  Target,
  FolderHeart,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Bookmark,
  Plus,
  X,
  RotateCcw,
  Trash2,
  Menu,
} from 'lucide-react';
import {
  TimerSettings,
  WordItem,
  ThemeMode,
  StudyDataset,
  getPartsForDataset,
  StudyDirection,
  JpSpeechMode,
  TimerCustomPreset,
  SavedTimerSnapshot,
} from '../types';
import { getMasteredWords, getWeakWords, getCustomWordLists } from '../utils/wordbook';
import { playAlertSound } from '../utils/audio';
import { formatDateNice, formatDurationHuman } from '../utils/history';
import {
  getTimerCustomPresets,
  saveTimerCustomPreset,
  deleteTimerCustomPreset,
} from '../utils/timer';
import { RpgSigilDivider } from './RpgDecorations';

interface TimerSetupScreenProps {
  words: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBack: () => void;
  onOpenAdvancedSettings: () => void;
  onStartTimer: (updatedSettings: TimerSettings) => void;
  onOpenMenu?: () => void;
  savedTimerResume?: SavedTimerSnapshot | null;
  onResumeTimer?: (snapshot: SavedTimerSnapshot) => void;
  onDiscardTimerResume?: () => void;
}

export const TimerSetupScreen: React.FC<TimerSetupScreenProps> = ({
  words: leapWords,
  idioms = [],
  syntaxItems = [],
  settings,
  theme,
  onToggleTheme,
  onBack,
  onOpenAdvancedSettings,
  onStartTimer,
  onOpenMenu,
  savedTimerResume,
  onResumeTimer,
  onDiscardTimerResume,
}) => {
  const [localSettings, setLocalSettings] = useState<TimerSettings>({
    ...settings,
    dataset: settings.dataset || 'words',
  });
  const [rangeStartInput, setRangeStartInput] = useState<string>(String(settings.rangeStart));
  const [rangeEndInput, setRangeEndInput] = useState<string>(String(settings.rangeEnd));
  const [showRangeDetails, setShowRangeDetails] = useState<boolean>(false);
  const [showMediaOptions, setShowMediaOptions] = useState<boolean>(false);
  const [customPresets, setCustomPresets] = useState<TimerCustomPreset[]>(() => getTimerCustomPresets());
  const [isAddingPreset, setIsAddingPreset] = useState<boolean>(false);
  const [presetNameInput, setPresetNameInput] = useState<string>('');

  useEffect(() => {
    const ds: StudyDataset = settings.dataset || 'words';
    setLocalSettings({ ...settings, dataset: ds });
    setRangeStartInput(String(settings.rangeStart));
    setRangeEndInput(String(settings.rangeEnd));
  }, [settings]);

  const activeDataset: StudyDataset = localSettings.dataset || 'words';
  const isIdiom = activeDataset === 'idioms';
  const isSyntax = activeDataset === 'syntax';
  const words = isSyntax ? syntaxItems : isIdiom ? idioms : leapWords;
  const activeParts = useMemo(
    () => getPartsForDataset(activeDataset, words.length > 0 ? Math.max(...words.map(w => w.id)) : undefined),
    [activeDataset, words]
  );
  const unitLabel = isSyntax ? '構文' : isIdiom ? '熟語' : '語';

  const handleSwitchDataset = (next: StudyDataset) => {
    if (next === activeDataset) return;
    const pool = next === 'syntax' ? syntaxItems : next === 'idioms' ? idioms : leapWords;
    const maxLen = Math.max(1, pool.length);
    const defaultEnd = next === 'syntax' ? Math.min(50, maxLen) : Math.min(100, maxLen);
    setRangeStartInput('1');
    setRangeEndInput(String(defaultEnd));
    setLocalSettings(prev => ({
      ...prev,
      dataset: next,
      customListId: undefined,
      rangeStart: 1,
      rangeEnd: defaultEnd,
    }));
  };

  const totalAvailableWords = words.length;
  const minSec = localSettings.unrestrictedTimeRange ? 0.5 : 5;
  const maxSec = localSettings.unrestrictedTimeRange ? 60 : 20;

  const masteredSet = useMemo(() => getMasteredWords(activeDataset), [words, activeDataset]);
  const customLists = useMemo(() => getCustomWordLists(activeDataset), [words, activeDataset]);
  const selectedCustomList = useMemo(
    () => customLists.find(l => l.id === localSettings.customListId) || null,
    [customLists, localSettings.customListId]
  );

  const rangeValidation = useMemo(() => {
    const rawStart = rangeStartInput.trim();
    const rawEnd = rangeEndInput.trim();
    if (!rawStart || !rawEnd) {
      return { isValid: false, error: '開始番号と終了番号の両方を入力してください。' };
    }
    const start = Number(rawStart);
    const end = Number(rawEnd);
    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      return { isValid: false, error: '番号は半角の整数で入力してください。' };
    }
    if (start < 1) {
      return {
        isValid: false,
        error: `開始番号（${start}）は 1 以上を指定してください。`,
        startNum: start,
        endNum: end,
        canClamp: true,
      };
    }
    if (end > totalAvailableWords) {
      return {
        isValid: false,
        error: `終了番号（${end}）は最大単語数（${totalAvailableWords}）以下にしてください。`,
        startNum: start,
        endNum: end,
        canClamp: true,
      };
    }
    if (start > end) {
      return {
        isValid: false,
        error: `開始番号（No.${start}）が終了番号（No.${end}）を超えています。`,
        startNum: start,
        endNum: end,
        canSwap: true,
      };
    }
    return { isValid: true, error: null, startNum: start, endNum: end };
  }, [rangeStartInput, rangeEndInput, totalAvailableWords]);

  const { rangeTotalCount, unmemorizedCount, weakCount, matchedCount } = useMemo(() => {
    let slice: WordItem[];
    if (selectedCustomList) {
      const idSet = new Set(selectedCustomList.wordIds);
      slice = words.filter(w => idSet.has(w.id));
    } else {
      if (!rangeValidation.isValid || !rangeValidation.startNum || !rangeValidation.endNum) {
        return { rangeTotalCount: 0, unmemorizedCount: 0, weakCount: 0, matchedCount: 0 };
      }
      const startIdx = Math.max(0, rangeValidation.startNum - 1);
      const endIdx = Math.min(words.length, rangeValidation.endNum);
      slice = words.slice(startIdx, endIdx);
    }
    const unmemCount = slice.filter(w => !masteredSet.has(w.id)).length;
    const weakList = getWeakWords(slice, undefined, activeDataset);
    const weakSet = new Set(weakList.map(w => w.id));

    let filtered = slice;
    if (localSettings.onlyUnmemorized) {
      filtered = filtered.filter(w => !masteredSet.has(w.id));
    }
    if (localSettings.weakWordsOnly) {
      filtered = filtered.filter(w => weakSet.has(w.id));
    }
    return {
      rangeTotalCount: slice.length,
      unmemorizedCount: unmemCount,
      weakCount: weakList.length,
      matchedCount: filtered.length,
    };
  }, [rangeValidation, words, masteredSet, selectedCustomList, localSettings.onlyUnmemorized, localSettings.weakWordsOnly, activeDataset]);

  const totalEstimatedSec =
    matchedCount * (localSettings.intervalSeconds + localSettings.cooldownSeconds);
  const estMin = Math.floor(totalEstimatedSec / 60);
  const estSec = Math.round(totalEstimatedSec % 60);

  const handleTimeChange = (seconds: number) => {
    const clamped = Math.max(minSec, Math.min(maxSec, Math.round(seconds * 2) / 2));
    setLocalSettings(prev => ({ ...prev, intervalSeconds: clamped }));
  };

  const handleCooldownChange = (seconds: number) => {
    const clamped = Math.max(0.5, Math.min(3.0, Math.round(seconds * 10) / 10));
    setLocalSettings(prev => ({ ...prev, cooldownSeconds: clamped }));
  };

  const applyQuickRange = (start: number, end: number) => {
    const safeEnd = Math.min(totalAvailableWords, end);
    setRangeStartInput(String(start));
    setRangeEndInput(String(safeEnd));
    setLocalSettings(prev => ({ ...prev, customListId: undefined, rangeStart: start, rangeEnd: safeEnd }));
  };

  const handleConfirmStart = () => {
    if (!rangeValidation.isValid || !rangeValidation.startNum || !rangeValidation.endNum) return;
    if (matchedCount === 0) return;

    onStartTimer({
      ...localSettings,
      rangeStart: rangeValidation.startNum,
      rangeEnd: rangeValidation.endNum,
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onBack();
      } else if (e.key === 'Enter') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        if (rangeValidation.isValid && matchedCount > 0) {
          e.preventDefault();
          handleConfirmStart();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] flex flex-col relative z-10 overflow-x-hidden transition-colors duration-200">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="lg:hidden w-9 h-9 rounded-xl bg-white/85 dark:bg-[#231B42]/85 border border-purple-200/70 dark:border-purple-400/20 flex items-center justify-center text-[#3A2D5C] dark:text-purple-100 hover:border-purple-400/60 transition cursor-pointer shrink-0"
                aria-label="メニューを開く"
                title="メニューを開く"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#261F47] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer shrink-0"
              aria-label="ホームへ戻る"
              title="ホームへ戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shadow-sm border border-[#C9A45C]/70 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-[#1E1638] dark:text-white truncate">
                タイマー学習の準備
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAdvancedSettings}
              className="px-2.5 sm:px-3 py-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#261F47] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="詳細設定を開く"
            >
              <Settings className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300" />
              <span className="hidden sm:inline">詳細設定</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#261F47] text-purple-600 dark:text-purple-300 transition cursor-pointer"
              title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替'}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-5 sm:space-y-6 pb-24 md:pb-10">
        {/* Intro Heading */}
        <div className="text-center space-y-1.5 max-w-2xl mx-auto animate-card-enter">
          <p className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#8E6D2F] dark:text-[#E4C988]">
            TIMER SESSION SETUP
          </p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#1E1638] dark:text-white">
            学習ペースと出題範囲を設定して開始
          </h2>
        </div>

        <RpgSigilDivider label="CONFIGURE SESSION" />

        {savedTimerResume && onResumeTimer && (
          <section className="rounded-3xl border border-purple-200/75 dark:border-purple-400/22 bg-purple-50/90 dark:bg-[#211A40] p-4 sm:p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-card-enter">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-2xl bg-purple-600 text-white shadow-sm shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs sm:text-sm font-extrabold text-[#1E1638] dark:text-white">
                  途中保存されたタイマーを再開できます
                </div>
                <div className="text-[11px] font-mono text-[#594E78] dark:text-purple-200/80 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                  <span>
                    進捗: {savedTimerResume.currentIndex + 1} / {savedTimerResume.wordIds.length} 語目
                  </span>
                  <span>·</span>
                  <span>
                    経過: {formatDurationHuman(Math.round(savedTimerResume.elapsedMsTotal / 1000))}
                  </span>
                  <span>·</span>
                  <span>
                    No.{savedTimerResume.settings.rangeStart}〜{savedTimerResume.settings.rangeEnd}
                  </span>
                  <span>·</span>
                  <span>保存: {formatDateNice(savedTimerResume.savedAt)}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onDiscardTimerResume && (
                <button
                  type="button"
                  onClick={onDiscardTimerResume}
                  className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#16122B] hover:border-rose-400 hover:text-rose-600 text-xs font-bold text-[#594E78] dark:text-purple-300 flex items-center gap-1 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>破棄</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onResumeTimer(savedTimerResume)}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>前回の続きから再開</span>
              </button>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Left Column: Range + Speed + Display + Audio */}
          <div className="lg:col-span-8 space-y-4 sm:space-y-5">
            {/* Dataset Selector: 英単語 / 英熟語 / 英語構文 */}
            {(idioms.length > 0 || syntaxItems.length > 0) && (
              <section className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-3.5 sm:p-4 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
                <div className="text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>出題する教材</span>
                </div>
                <div className="inline-flex flex-wrap p-1 rounded-2xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200/65 dark:border-purple-400/18">
                  <button
                    type="button"
                    onClick={() => handleSwitchDataset('words')}
                    className={`px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                      activeDataset === 'words'
                        ? 'bg-purple-600 text-white shadow-sm'
                        : 'text-[#594E78] dark:text-purple-200/80 hover:text-[#1E1638] dark:hover:text-white'
                    }`}
                  >
                    英単語 ({leapWords.length})
                  </button>
                  {idioms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSwitchDataset('idioms')}
                      className={`px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        activeDataset === 'idioms'
                          ? 'bg-purple-600 text-white shadow-sm'
                          : 'text-[#594E78] dark:text-purple-200/80 hover:text-[#1E1638] dark:hover:text-white'
                      }`}
                    >
                      英熟語 ({idioms.length})
                    </button>
                  )}
                  {syntaxItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSwitchDataset('syntax')}
                      className={`px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        activeDataset === 'syntax'
                          ? 'bg-purple-600 text-white shadow-sm'
                          : 'text-[#594E78] dark:text-purple-200/80 hover:text-[#1E1638] dark:hover:text-white'
                      }`}
                    >
                      英語構文 ({syntaxItems.length})
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* 1. 出題範囲・フィルタ */}
            <section className="relative overflow-hidden bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-4 sm:p-6 space-y-4 shadow-sm">
              <div className="relative z-10 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-purple-100 dark:bg-[#2F2657] text-purple-700 dark:text-purple-300">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[#1E1638] dark:text-white">
                    1. 出題範囲（No.）とフィルタ
                  </h3>
                </div>
                <span className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300">
                  対象 {matchedCount}{unitLabel} / 範囲内 {rangeTotalCount}{unitLabel}
                </span>
              </div>

              {/* Part Presets */}
              <div className="relative z-10 grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
                {[
                  ...activeParts.map(p => ({
                    label: p.shortName,
                    sub: `${p.start}-${p.end}`,
                    s: p.start,
                    e: p.end,
                  })),
                  {
                    label: isSyntax ? '全構文' : isIdiom ? '全熟語' : '全単語',
                    sub: `1-${totalAvailableWords}`,
                    s: 1,
                    e: totalAvailableWords,
                  },
                ].map(p => {
                  const isActive =
                    Number(rangeStartInput) === p.s &&
                    Number(rangeEndInput) === Math.min(totalAvailableWords, p.e);
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => applyQuickRange(p.s, p.e)}
                      className={`px-2 py-2 rounded-xl text-left border transition cursor-pointer ${
                        isActive
                          ? 'bg-[#2F2657] dark:bg-purple-400 text-purple-50 dark:text-[#170F29] border-[#2F2657] dark:border-purple-300 shadow-xs'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15 text-[#3D2B5A] dark:text-purple-100 hover:border-purple-400'
                      }`}
                    >
                      <div className="text-[11px] font-bold truncate">{p.label}</div>
                      <div
                        className={`text-[10px] font-mono truncate ${
                          isActive
                            ? 'text-purple-200 dark:text-[#2F2657]'
                            : 'text-[#645785] dark:text-purple-300/75'
                        }`}
                      >
                        {p.sub}
                      </div>
                    </button>
                  );
                })}
              </div>

              {customLists.length > 0 && (
                <div className="relative z-10 space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold text-[#594E78] dark:text-purple-300/80 flex items-center gap-1">
                    <FolderHeart className="w-3.5 h-3.5 text-purple-500" />
                    <span>自分専用の{isSyntax ? '構文' : isIdiom ? '熟語' : '単語'}リストから出題:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {customLists.map(list => {
                      const active = localSettings.customListId === list.id;
                      return (
                        <button
                          key={list.id}
                          type="button"
                          onClick={() =>
                            setLocalSettings(prev => ({
                              ...prev,
                              customListId: active ? undefined : list.id,
                            }))
                          }
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                            active
                              ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                              : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                          }`}
                        >
                          {list.name} ({list.wordIds.length}{unitLabel})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {!rangeValidation.isValid && (
                <div className="relative z-10 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                    <span className="truncate">{rangeValidation.error}</span>
                  </div>
                  {rangeValidation.canSwap && (
                    <button
                      type="button"
                      onClick={() => {
                        const s = rangeEndInput;
                        const e = rangeStartInput;
                        setRangeStartInput(s);
                        setRangeEndInput(e);
                        setLocalSettings(prev => ({
                          ...prev,
                          rangeStart: parseInt(s, 10) || 1,
                          rangeEnd: parseInt(e, 10) || totalAvailableWords,
                        }));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>入替</span>
                    </button>
                  )}
                  {rangeValidation.canClamp && (
                    <button
                      type="button"
                      onClick={() => {
                        const s = Math.max(1, Math.min(totalAvailableWords, Number(rangeStartInput) || 1));
                        const e = Math.max(s, Math.min(totalAvailableWords, Number(rangeEndInput) || totalAvailableWords));
                        applyQuickRange(s, e);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      自動補正
                    </button>
                  )}
                </div>
              )}

              {/* Collapsible Fine Range & Filters */}
              <div className="relative z-10 pt-1">
                <button
                  type="button"
                  onClick={() => setShowRangeDetails(v => !v)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-purple-200/80 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#261F47] hover:border-purple-400 flex items-center justify-between gap-2 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Filter className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0" />
                    <span className="truncate">番号微調整・フィルター条件</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-purple-700 dark:text-purple-300 hidden sm:inline">
                      No.{rangeStartInput}〜{rangeEndInput}
                      {localSettings.onlyUnmemorized ? ' · 未暗記' : ''}
                      {localSettings.weakWordsOnly ? ' · 苦手' : ''}
                      {localSettings.shuffle ? ' · シャッフル' : ''}
                      {localSettings.loop ? ' · ループ' : ''}
                    </span>
                    {showRangeDetails ? (
                      <ChevronUp className="w-4 h-4 text-purple-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-purple-500" />
                    )}
                  </span>
                </button>

                {showRangeDetails && (
                  <div className="mt-3 space-y-3.5 pt-2 border-t border-purple-100 dark:border-purple-900/40 animate-card-enter">
                    {/* Custom Start / End Inputs */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[#594E78] dark:text-purple-200/80">
                          開始番号 (1〜{totalAvailableWords})
                        </label>
                        <div
                          className={`flex items-center gap-2 bg-purple-50/60 dark:bg-[#261F47] border rounded-xl px-3 py-2 ${
                            !rangeValidation.isValid
                              ? 'border-rose-500 ring-1 ring-rose-500/40'
                              : 'border-purple-200 dark:border-purple-700'
                          }`}
                        >
                          <span className="text-xs font-mono text-purple-600 dark:text-purple-400">No.</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={rangeStartInput}
                            onChange={e => {
                              setRangeStartInput(e.target.value);
                              const parsed = parseInt(e.target.value, 10);
                              if (!isNaN(parsed)) {
                                setLocalSettings(prev => ({ ...prev, customListId: undefined, rangeStart: parsed }));
                              }
                            }}
                            className="w-full min-w-0 bg-transparent text-[#1E1638] dark:text-white font-mono font-bold text-base outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[#594E78] dark:text-purple-200/80">
                          終了番号 (1〜{totalAvailableWords})
                        </label>
                        <div
                          className={`flex items-center gap-2 bg-purple-50/60 dark:bg-[#261F47] border rounded-xl px-3 py-2 ${
                            !rangeValidation.isValid
                              ? 'border-rose-500 ring-1 ring-rose-500/40'
                              : 'border-purple-200 dark:border-purple-700'
                          }`}
                        >
                          <span className="text-xs font-mono text-purple-600 dark:text-purple-400">No.</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={rangeEndInput}
                            onChange={e => {
                              setRangeEndInput(e.target.value);
                              const parsed = parseInt(e.target.value, 10);
                              if (!isNaN(parsed)) {
                                setLocalSettings(prev => ({ ...prev, customListId: undefined, rangeEnd: parsed }));
                              }
                            }}
                            className="w-full min-w-0 bg-transparent text-[#1E1638] dark:text-white font-mono font-bold text-base outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Toggles */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <label className="flex items-center justify-between gap-2 p-3 rounded-2xl border border-purple-200/80 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#261F47] cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <Filter className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">未暗記のみ</div>
                            <div className="text-[10px] text-[#645785] dark:text-purple-300/75 truncate">
                              残り {unmemorizedCount}{unitLabel}
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={!!localSettings.onlyUnmemorized}
                          onChange={e =>
                            setLocalSettings(prev => ({ ...prev, onlyUnmemorized: e.target.checked }))
                          }
                          className="w-4 h-4 accent-purple-500 cursor-pointer shrink-0"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-3 rounded-2xl border border-rose-200/80 dark:border-rose-800/40 bg-rose-50/40 dark:bg-[#2A192D] cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <Target className="w-4 h-4 text-rose-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">苦手自動抽出</div>
                            <div className="text-[10px] text-[#645785] dark:text-purple-300/75 truncate">
                              対象 {weakCount}{unitLabel}
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={!!localSettings.weakWordsOnly}
                          onChange={e =>
                            setLocalSettings(prev => ({ ...prev, weakWordsOnly: e.target.checked }))
                          }
                          className="w-4 h-4 accent-rose-500 cursor-pointer shrink-0"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-3 rounded-2xl border border-purple-200/80 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#261F47] cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <Shuffle className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">シャッフル</div>
                            <div className="text-[10px] text-[#645785] dark:text-purple-300/75 truncate">
                              毎回ランダム順
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={localSettings.shuffle}
                          onChange={e =>
                            setLocalSettings(prev => ({ ...prev, shuffle: e.target.checked }))
                          }
                          className="w-4 h-4 accent-purple-500 cursor-pointer shrink-0"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-3 rounded-2xl border border-purple-200/80 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#261F47] cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <RotateCw className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">ループ再生</div>
                            <div className="text-[10px] text-[#645785] dark:text-purple-300/75 truncate">
                              終了後先頭へ戻る
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={localSettings.loop}
                          onChange={e =>
                            setLocalSettings(prev => ({ ...prev, loop: e.target.checked }))
                          }
                          className="w-4 h-4 accent-purple-500 cursor-pointer shrink-0"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 2. ペース・時間設定 */}
            <section className="relative overflow-hidden bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-4 sm:p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-purple-100 dark:bg-[#2F2657] text-purple-700 dark:text-purple-300">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#1E1638] dark:text-white">
                      2. 1単語の秒数 & クールタイム
                    </h3>
                  </div>
                </div>
                <div className="flex items-baseline gap-1 bg-[#2F2657] dark:bg-[#141026] px-3.5 py-1.5 rounded-xl border border-purple-700/60">
                  <span className="font-7seg text-2xl font-bold italic text-purple-200">
                    {localSettings.intervalSeconds.toFixed(1)}
                  </span>
                  <span className="text-xs font-medium text-purple-200/80">秒</span>
                </div>
              </div>

              <input
                type="range"
                min={minSec}
                max={maxSec}
                step="0.5"
                value={localSettings.intervalSeconds}
                onChange={e => handleTimeChange(parseFloat(e.target.value))}
                className="w-full h-2 bg-purple-200 dark:bg-purple-900 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {[5, 7, 10, 12, 15, 20].map(sec => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleTimeChange(sec)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        localSettings.intervalSeconds === sec
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'bg-purple-50 dark:bg-[#261F47] border border-purple-200 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200'
                      }`}
                    >
                      {sec}秒
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-semibold text-[#594E78] dark:text-purple-300/80 mr-1">
                    間隔:
                  </span>
                  {[0.5, 1.0, 1.5, 2.0].map(cd => (
                    <button
                      key={cd}
                      type="button"
                      onClick={() => handleCooldownChange(cd)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold transition cursor-pointer ${
                        localSettings.cooldownSeconds === cd
                          ? 'bg-[#2F2657] dark:bg-purple-400 text-white dark:text-[#170F29]'
                          : 'bg-purple-50 dark:bg-[#261F47] border border-purple-200 dark:border-purple-400/15 text-[#594E78] dark:text-purple-200'
                      }`}
                    >
                      {cd.toFixed(1)}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Timer Presets Bar */}
              <div className="pt-3 border-t border-purple-100 dark:border-purple-400/15 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#4B386B] dark:text-purple-200">
                    <Bookmark className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    <span>カスタムプリセット (1タップ切替)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingPreset(v => !v);
                      setPresetNameInput('');
                    }}
                    className="px-2.5 py-1 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50/80 dark:bg-[#251B3D] hover:border-purple-500 text-[11px] font-bold text-purple-700 dark:text-purple-200 flex items-center gap-1 transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>今の秒数・間隔を保存</span>
                  </button>
                </div>

                {isAddingPreset && (
                  <div className="p-2.5 rounded-2xl bg-purple-50/80 dark:bg-[#261F47] border border-purple-200 dark:border-purple-800 flex flex-wrap items-center gap-2 animate-card-enter">
                    <input
                      type="text"
                      maxLength={24}
                      value={presetNameInput}
                      onChange={e => setPresetNameInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const next = saveTimerCustomPreset(
                            presetNameInput,
                            localSettings.intervalSeconds,
                            localSettings.cooldownSeconds
                          );
                          setCustomPresets(next);
                          setIsAddingPreset(false);
                          setPresetNameInput('');
                        }
                      }}
                      placeholder={`例: 朝テスト (${localSettings.intervalSeconds.toFixed(1)}秒 / ${localSettings.cooldownSeconds.toFixed(1)}s)`}
                      className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#16122B] border border-purple-300 dark:border-purple-700 text-xs text-[#1E1638] dark:text-white outline-none focus:border-purple-500"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = saveTimerCustomPreset(
                          presetNameInput,
                          localSettings.intervalSeconds,
                          localSettings.cooldownSeconds
                        );
                        setCustomPresets(next);
                        setIsAddingPreset(false);
                        setPresetNameInput('');
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddingPreset(false)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[#594E78] dark:text-purple-300 cursor-pointer"
                    >
                      閉じる
                    </button>
                  </div>
                )}

                {customPresets.length === 0 ? (
                  <p className="text-[11px] text-[#645785] dark:text-purple-300/70">
                    よく使う秒数とクールタイムの組み合わせを保存すると、ここから1タップで呼び出せます。
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {customPresets.map(preset => {
                      const isCurrent =
                        Math.abs(localSettings.intervalSeconds - preset.intervalSeconds) < 0.05 &&
                        Math.abs(localSettings.cooldownSeconds - preset.cooldownSeconds) < 0.05;
                      return (
                        <div
                          key={preset.id}
                          className={`inline-flex items-center rounded-xl border transition overflow-hidden ${
                            isCurrent
                              ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                              : 'bg-purple-50/70 dark:bg-[#261F47] border-purple-200/65 dark:border-purple-400/18 text-[#3D2B5A] dark:text-purple-100 hover:border-purple-400'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              handleTimeChange(preset.intervalSeconds);
                              handleCooldownChange(preset.cooldownSeconds);
                            }}
                            className="px-2.5 py-1.5 text-left flex items-center gap-1.5 cursor-pointer"
                          >
                            <span className="text-[11px] font-bold">{preset.name}</span>
                            <span
                              className={`text-[10px] font-mono tabular-nums ${
                                isCurrent ? 'text-purple-100' : 'text-[#645785] dark:text-purple-300/80'
                              }`}
                            >
                              {preset.intervalSeconds.toFixed(1)}s/{preset.cooldownSeconds.toFixed(1)}s
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCustomPresets(deleteTimerCustomPreset(preset.id))}
                            aria-label={`${preset.name}を削除`}
                            className={`pr-2 pl-1 py-1.5 transition cursor-pointer ${
                              isCurrent
                                ? 'text-purple-100 hover:text-white'
                                : 'text-[#645785] hover:text-rose-600 dark:text-purple-300/70 dark:hover:text-rose-400'
                            }`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* 3. 表示モード & サウンド */}
            <section className="relative overflow-hidden bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-4 sm:p-6 space-y-4 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-purple-100 dark:bg-[#2F2657] text-purple-700 dark:text-purple-300">
                  <Eye className="w-4 h-4" />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-[#1E1638] dark:text-white">
                  3. 画面表示・音声設定
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setLocalSettings(prev => ({ ...prev, displayMode: 'word_and_timer' }))
                  }
                  className={`p-3.5 rounded-2xl border-2 text-left transition flex items-start gap-3 cursor-pointer ${
                    localSettings.displayMode === 'word_and_timer'
                      ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                      : 'bg-purple-50/50 dark:bg-[#261F47] border-purple-200 dark:border-purple-400/15 hover:border-purple-400'
                  }`}
                >
                  <Eye className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">単語＋意味・例文＋タイマー</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        localSettings.displayMode === 'word_and_timer'
                          ? 'text-purple-100'
                          : 'text-[#645785] dark:text-purple-300/75'
                      }`}
                    >
                      画面の英単語・訳・例文を見ながら学習
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setLocalSettings(prev => ({ ...prev, displayMode: 'timer_only' }))
                  }
                  className={`p-3.5 rounded-2xl border-2 text-left transition flex items-start gap-3 cursor-pointer ${
                    localSettings.displayMode === 'timer_only'
                      ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                      : 'bg-purple-50/50 dark:bg-[#261F47] border-purple-200 dark:border-purple-400/15 hover:border-purple-400'
                  }`}
                >
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">タイマーのみ（番号表示）</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        localSettings.displayMode === 'timer_only'
                          ? 'text-purple-100'
                          : 'text-[#645785] dark:text-purple-300/75'
                      }`}
                    >
                      紙のLEAP単語帳を使うペースメーカー向け
                    </div>
                  </div>
                </button>
              </div>

              {localSettings.displayMode === 'word_and_timer' && (
                <div className="bg-purple-50/60 dark:bg-[#261F47] border border-purple-200/80 dark:border-purple-400/15 rounded-2xl p-3.5 sm:p-4 space-y-3">
                  {/* Study Direction Selector: 英から日 / 日から英 */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-[#594E78] dark:text-purple-300">
                      学習方向（赤シートで隠す側）
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'en_to_jp', from: '英', to: '日', sub: '意味・例文を赤シートで隠す' },
                          { id: 'jp_to_en', from: '日', to: '英', sub: '英単語・発音を赤シートで隠す' },
                        ] as { id: StudyDirection; from: string; to: string; sub: string }[]
                      ).map(dir => {
                        const active = (localSettings.studyDirection || 'en_to_jp') === dir.id;
                        return (
                          <button
                            key={dir.id}
                            type="button"
                            onClick={() =>
                              setLocalSettings(prev => ({ ...prev, studyDirection: dir.id }))
                            }
                            className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                              active
                                ? 'bg-[#2F2657] dark:bg-purple-400 text-white dark:text-[#170F29] border-[#2F2657] dark:border-purple-300'
                                : 'bg-white dark:bg-[#1F183B] border-purple-200 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200'
                            }`}
                          >
                            <div className="text-xs font-extrabold inline-flex items-center gap-1">
                              <span>{dir.from}</span>
                              <ArrowRight className="w-3 h-3" />
                              <span>{dir.to}</span>
                            </div>
                            <div
                              className={`text-[10px] ${
                                active
                                  ? 'text-purple-200 dark:text-[#2F2657]'
                                  : 'text-[#645785] dark:text-purple-300/75'
                              }`}
                            >
                              {dir.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Collapsible Display Timing & Audio Options */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowMediaOptions(v => !v)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-purple-200/80 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#261F47] hover:border-purple-400 flex items-center justify-between gap-2 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Volume2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0" />
                    <span className="truncate">詳細オプション（表示タイミング・音声・音色）</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-purple-700 dark:text-purple-300 hidden sm:inline">
                      英語音声 {localSettings.speechEnabled ? 'ON' : 'OFF'} · 日本語{' '}
                      {localSettings.jpSpeechMode === 'auto'
                        ? '自動'
                        : localSettings.jpSpeechMode === 'manual'
                        ? '手動'
                        : 'OFF'}
                    </span>
                    {showMediaOptions ? (
                      <ChevronUp className="w-4 h-4 text-purple-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-purple-500" />
                    )}
                  </span>
                </button>

                {showMediaOptions && (
                  <div className="mt-3 space-y-3 pt-2 border-t border-purple-100 dark:border-purple-900/40 animate-card-enter">
                    {localSettings.displayMode === 'word_and_timer' && (
                      <div className="bg-purple-50/60 dark:bg-[#261F47] border border-purple-200/80 dark:border-purple-400/15 rounded-2xl p-3.5 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#1F183B] border border-purple-200/70 dark:border-purple-800/40 cursor-pointer">
                            <span className="text-xs font-bold">意味を表示</span>
                            <input
                              type="checkbox"
                              checked={localSettings.showMeaning}
                              onChange={e =>
                                setLocalSettings(prev => ({ ...prev, showMeaning: e.target.checked }))
                              }
                              className="w-4 h-4 accent-purple-500 cursor-pointer"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#1F183B] border border-purple-200/70 dark:border-purple-800/40 cursor-pointer">
                            <span className="text-xs font-bold">例文を表示</span>
                            <input
                              type="checkbox"
                              checked={localSettings.showExamples !== false}
                              onChange={e =>
                                setLocalSettings(prev => ({ ...prev, showExamples: e.target.checked }))
                              }
                              className="w-4 h-4 accent-purple-500 cursor-pointer"
                            />
                          </label>
                        </div>

                        {localSettings.showMeaning && (
                          <div className="space-y-2">
                            <div className="text-[11px] font-bold text-[#594E78] dark:text-purple-300">
                              意味の表示タイミング
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {[
                                { id: 'immediate', Icon: Rocket, label: '最初から' },
                                { id: 'after_delay', Icon: Hourglass, label: 'X秒後に表示' },
                                { id: 'last_seconds', Icon: Timer, label: '残りX秒で表示' },
                                { id: 'manual', Icon: Hand, label: '手動タップ' },
                              ].map(opt => {
                                const Icon = opt.Icon;
                                const active = (localSettings.meaningTimingMode || 'immediate') === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() =>
                                      setLocalSettings(prev => ({
                                        ...prev,
                                        meaningTimingMode: opt.id as TimerSettings['meaningTimingMode'],
                                      }))
                                    }
                                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                      active
                                        ? 'bg-[#2F2657] dark:bg-purple-400 text-white dark:text-[#170F29] border-[#2F2657] dark:border-purple-300'
                                        : 'bg-white dark:bg-[#1F183B] border-purple-200 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200'
                                    }`}
                                  >
                                    <Icon className="w-3.5 h-3.5 shrink-0" />
                                    <span className="truncate">{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {(localSettings.meaningTimingMode === 'after_delay' ||
                              localSettings.meaningTimingMode === 'last_seconds') && (
                              <div className="bg-white dark:bg-[#1F183B] px-3 py-2.5 rounded-xl border border-purple-200 dark:border-purple-400/15 flex items-center gap-3">
                                <span className="text-[11px] font-semibold text-[#594E78] dark:text-purple-200 shrink-0">
                                  {localSettings.meaningTimingMode === 'after_delay'
                                    ? '遅延:'
                                    : '残り:'}{' '}
                                  {(localSettings.meaningDelaySeconds || 2).toFixed(1)}秒
                                </span>
                                <input
                                  type="range"
                                  min="0.5"
                                  max={Math.max(1, localSettings.intervalSeconds - 0.5)}
                                  step="0.5"
                                  value={localSettings.meaningDelaySeconds || 2}
                                  onChange={e =>
                                    setLocalSettings(prev => ({
                                      ...prev,
                                      meaningDelaySeconds: parseFloat(e.target.value),
                                    }))
                                  }
                                  className="flex-1 h-1.5 bg-purple-200 dark:bg-purple-900 rounded-lg appearance-none cursor-pointer accent-purple-500"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Audio Controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="flex items-center justify-between gap-2 p-3 rounded-2xl border border-purple-200/80 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#261F47] cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <Volume2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">アラート音</div>
                            <div className="text-[10px] text-[#645785] dark:text-purple-300/75 truncate">
                              タイムアップ通知
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={localSettings.soundEnabled}
                          onChange={e =>
                            setLocalSettings(prev => ({ ...prev, soundEnabled: e.target.checked }))
                          }
                          className="w-4 h-4 accent-purple-500 cursor-pointer shrink-0"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-3 rounded-2xl border border-purple-200/80 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#261F47] cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">英語読み上げ</div>
                            <div className="text-[10px] text-[#645785] dark:text-purple-300/75 truncate">
                              自動で英単語発音
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={localSettings.speechEnabled}
                          onChange={e =>
                            setLocalSettings(prev => ({ ...prev, speechEnabled: e.target.checked }))
                          }
                          className="w-4 h-4 accent-purple-500 cursor-pointer shrink-0"
                        />
                      </label>

                      <div className="p-3 rounded-2xl border border-purple-200/80 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#261F47] flex flex-col justify-between gap-1.5">
                        <div className="text-xs font-bold text-[#1E1638] dark:text-white">日本語読み上げ</div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'off', label: 'OFF' },
                              { id: 'auto', label: '自動' },
                              { id: 'manual', label: '手動' },
                            ] as { id: JpSpeechMode; label: string }[]
                          ).map(opt => {
                            const active = (localSettings.jpSpeechMode || 'off') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setLocalSettings(prev => ({ ...prev, jpSpeechMode: opt.id }))
                                }
                                className={`py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                  active
                                    ? 'bg-purple-600 text-white'
                                    : 'bg-white dark:bg-[#1F183B] text-[#594E78] dark:text-purple-300 border border-purple-200 dark:border-purple-400/15'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {localSettings.soundEnabled && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-semibold text-[#594E78] dark:text-purple-300/80 mr-1">
                          音色:
                        </span>
                        {(
                          [
                            { id: 'chime', label: 'チャイム' },
                            { id: 'whistle', label: '笛' },
                            { id: 'bell', label: 'ベル' },
                            { id: 'marimba', label: 'マリンバ' },
                            { id: 'beep', label: '電子音' },
                            { id: 'ping', label: 'ピン' },
                          ] as const
                        ).map(({ id, label }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              setLocalSettings(prev => ({ ...prev, soundType: id }));
                              playAlertSound(id, localSettings.soundVolume);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              localSettings.soundType === id
                                ? 'bg-purple-600 text-white border-purple-500'
                                : 'bg-purple-50 dark:bg-[#261F47] border-purple-200 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: Sticky Summary + Launch CTA */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            <div className="relative overflow-hidden bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border-2 border-[#C9A45C]/60 dark:border-[#C9A45C]/40 rounded-3xl p-5 sm:p-6 shadow-lg space-y-5">

              <div className="relative z-10 space-y-1">
                <div className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-[#8E6D2F] dark:text-[#E4C988]">
                  SESSION SUMMARY
                </div>
                <h3 className="text-lg font-extrabold text-[#1E1638] dark:text-white">
                  今回の学習プラン
                </h3>
              </div>

              <div className="relative z-10 space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-2 border-b border-purple-100 dark:border-purple-400/15">
                  <span className="text-[#594E78] dark:text-purple-300/75">出題範囲</span>
                  <span className="font-mono font-bold text-[#1E1638] dark:text-white">
                    {selectedCustomList
                      ? `リスト: ${selectedCustomList.name}`
                      : rangeValidation.isValid
                      ? `No.${rangeValidation.startNum} 〜 ${rangeValidation.endNum}`
                      : '未確定'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-purple-100 dark:border-purple-400/15">
                  <span className="text-[#594E78] dark:text-purple-300/75">
                    対象{isSyntax ? '構文' : isIdiom ? '熟語' : '単語'}数
                  </span>
                  <span className="font-mono font-extrabold text-purple-700 dark:text-purple-300 text-sm">
                    {matchedCount} {unitLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-purple-100 dark:border-purple-400/15">
                  <span className="text-[#594E78] dark:text-purple-300/75">1{unitLabel}あたり / 間隔</span>
                  <span className="font-mono font-bold text-[#1E1638] dark:text-white">
                    {localSettings.intervalSeconds.toFixed(1)}s / {localSettings.cooldownSeconds.toFixed(1)}s
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-purple-100 dark:border-purple-400/15">
                  <span className="text-[#594E78] dark:text-purple-300/75">表示 / 方向</span>
                  <span className="font-bold text-[#1E1638] dark:text-white inline-flex items-center gap-1">
                    {localSettings.displayMode === 'timer_only' ? (
                      'タイマーのみ'
                    ) : (localSettings.studyDirection || 'en_to_jp') === 'jp_to_en' ? (
                      <>
                        <span>日</span>
                        <ArrowRight className="w-3 h-3" />
                        <span>英 (単語)</span>
                      </>
                    ) : (
                      <>
                        <span>英</span>
                        <ArrowRight className="w-3 h-3" />
                        <span>日 (単語)</span>
                      </>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-purple-100 dark:border-purple-400/15">
                  <span className="text-[#594E78] dark:text-purple-300/75">日本語音声</span>
                  <span className="font-bold text-[#1E1638] dark:text-white">
                    {localSettings.jpSpeechMode === 'auto'
                      ? '自動読み上げ'
                      : localSettings.jpSpeechMode === 'manual'
                      ? '手動ボタン'
                      : 'OFF'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#594E78] dark:text-purple-300/75">推定合計時間</span>
                  <span className="font-mono font-bold text-[#1E1638] dark:text-white">
                    約 {estMin}分 {estSec}秒
                  </span>
                </div>
              </div>

              {rangeValidation.isValid && matchedCount === 0 && (
                <div className="relative z-10 p-3.5 rounded-2xl bg-purple-50 dark:bg-purple-950/60 border border-purple-300 dark:border-purple-700 space-y-2 text-xs">
                  <p className="font-bold text-[#1E1638] dark:text-white">
                    条件に一致する単語がありません
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setLocalSettings(prev => ({
                        ...prev,
                        onlyUnmemorized: false,
                        weakWordsOnly: false,
                      }))
                    }
                    className="w-full py-2 rounded-xl bg-purple-600 text-white font-bold text-xs cursor-pointer"
                  >
                    抽出フィルターを解除する
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={!rangeValidation.isValid || matchedCount === 0}
                onClick={handleConfirmStart}
                className="relative z-10 w-full py-4 rounded-2xl bg-[#2F2657] hover:bg-[#3A2860] dark:bg-[#E4C988] dark:hover:bg-[#D5B670] text-white dark:text-[#160D28] disabled:opacity-40 font-extrabold text-sm sm:text-base shadow-lg transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>この設定でタイマーを開始</span>
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};
