import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Clock,
  BookOpen,
  Volume2,
  Tv,
  Shuffle,
  RotateCw,
  Eye,
  AlertTriangle,
  AlertCircle,
  ArrowRightLeft,
  Sun,
  Moon,
  Rocket,
  Hourglass,
  Timer,
  Hand,
  Filter,
  Sparkles,
  Target,
  Palette,
  ArrowRight,
  Type,
  RotateCcw,
  Check,
} from 'lucide-react';
import {
  TimerSettings,
  ThemeMode,
  StudyDirection,
  JpSpeechMode,
  TimerDisplayPrefs,
  DEFAULT_TIMER_DISPLAY_PREFS,
  AppAppearanceSettings,
} from '../types';
import {
  DEFAULT_APPEARANCE,
  STYLE_MOOD_PRESETS,
  ACCENT_COLOR_PRESETS,
  FONT_FAMILY_PRESETS,
  FONT_SCALE_PRESETS,
} from '../utils/appearance';
import { playAlertSound } from '../utils/audio';
import { ListeningSpeedToggle } from './ListeningSpeedToggle';

type SettingsTabId = 'appearance' | 'display' | 'time' | 'range' | 'audio';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: TimerSettings;
  onSave: (newSettings: TimerSettings) => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  appearance: AppAppearanceSettings;
  onChangeAppearance: (next: AppAppearanceSettings) => void;
  totalAvailableWords: number;
  initialTab?: SettingsTabId;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
  theme,
  onChangeTheme,
  appearance,
  onChangeAppearance,
  totalAvailableWords,
  initialTab = 'display',
}) => {
  const [localSettings, setLocalSettings] = useState<TimerSettings>({ ...settings });
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);

  const [rangeStartInput, setRangeStartInput] = useState<string>(String(settings.rangeStart));
  const [rangeEndInput, setRangeEndInput] = useState<string>(String(settings.rangeEnd));

  const [contradictionAlert, setContradictionAlert] = useState<{
    title: string;
    message: string;
    canSwap?: boolean;
    canClamp?: boolean;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setLocalSettings({ ...settings });
      setRangeStartInput(String(settings.rangeStart));
      setRangeEndInput(String(settings.rangeEnd));
      setActiveTab(initialTab);
      setContradictionAlert(null);
    }
  }, [isOpen, settings, initialTab]);

  const minSec = localSettings.unrestrictedTimeRange ? 0.5 : 5;
  const maxSec = localSettings.unrestrictedTimeRange ? 60 : 20;

  const handleTimeChange = (seconds: number) => {
    const clamped = Math.max(minSec, Math.min(maxSec, Math.round(seconds * 2) / 2));
    setLocalSettings(prev => ({ ...prev, intervalSeconds: clamped }));
  };

  const handleCooldownChange = (seconds: number) => {
    const clamped = Math.max(0.5, Math.min(3.0, Math.round(seconds * 10) / 10));
    setLocalSettings(prev => ({ ...prev, cooldownSeconds: clamped }));
  };

  const rangeValidation = useMemo(() => {
    const rawStart = rangeStartInput.trim();
    const rawEnd = rangeEndInput.trim();

    if (!rawStart || !rawEnd) {
      return {
        isValid: false,
        error: '開始番号と終了番号の両方を入力してください。',
      };
    }

    const start = Number(rawStart);
    const end = Number(rawEnd);

    if (!Number.isFinite(start) || !Number.isInteger(start) || !Number.isFinite(end) || !Number.isInteger(end)) {
      return {
        isValid: false,
        error: '番号は半角の整数値で入力してください。',
      };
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
        error: `終了番号（${end}）がLEAPの最大単語数（${totalAvailableWords}語）を超えています。1〜${totalAvailableWords}の範囲で指定してください。`,
        startNum: start,
        endNum: end,
        canClamp: true,
      };
    }

    if (start > end) {
      return {
        isValid: false,
        error: `開始番号（No. ${start}）が終了番号（No. ${end}）より大きくなっています。開始番号は終了番号以下にしてください。`,
        startNum: start,
        endNum: end,
        canSwap: true,
      };
    }

    return {
      isValid: true,
      error: null,
      startNum: start,
      endNum: end,
    };
  }, [rangeStartInput, rangeEndInput, totalAvailableWords]);

  const applyQuickRange = (start: number, end: number) => {
    setRangeStartInput(String(start));
    setRangeEndInput(String(end));
    setLocalSettings(prev => ({ ...prev, rangeStart: start, rangeEnd: end }));
    setContradictionAlert(null);
  };

  const handleSaveAndClose = () => {
    if (!rangeValidation.isValid) {
      setContradictionAlert({
        title: '単語範囲の入力に矛盾があります',
        message: rangeValidation.error || '範囲の設定内容を確認してください。',
        canSwap: rangeValidation.canSwap,
        canClamp: rangeValidation.canClamp,
      });
      setActiveTab('range');
      return;
    }

    onSave({
      ...localSettings,
      rangeStart: rangeValidation.startNum!,
      rangeEnd: rangeValidation.endNum!,
    });
    onClose();
  };

  const activeWordCount =
    rangeValidation.isValid && rangeValidation.startNum !== undefined && rangeValidation.endNum !== undefined
      ? Math.max(1, rangeValidation.endNum - rangeValidation.startNum + 1)
      : 0;
  const totalEstimatedSec = activeWordCount * (localSettings.intervalSeconds + localSettings.cooldownSeconds);
  const estMin = Math.floor(totalEstimatedSec / 60);
  const estSec = Math.round(totalEstimatedSec % 60);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#241738]/60 dark:bg-black/80 backdrop-blur-md animate-backdrop-fade">
      <div className="relative w-full max-w-3xl bg-[#FAF7FF] dark:bg-[#161024] border border-purple-200 dark:border-purple-800/60 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-modal-enter">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-purple-200/80 dark:border-purple-900/50 bg-purple-50/70 dark:bg-[#23193A]/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover shadow-xs border border-purple-300/70"
            />
            <h2 className="text-sm sm:text-base font-extrabold tracking-wide text-[#241738] dark:text-white">
              Leapest 詳細設定
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#5D4B7A] hover:text-[#241738] dark:text-purple-300/70 dark:hover:text-white hover:bg-purple-100 dark:hover:bg-purple-900/40 transition cursor-pointer"
            aria-label="閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Split Body: Left Tab Sidebar + Right Content Pane */}
        <div className="flex-1 min-h-0 flex flex-row overflow-hidden">
          {/* Left Tab Navigation */}
          <nav
            aria-label="設定カテゴリー"
            className="shrink-0 w-[96px] sm:w-48 md:w-52 border-r border-purple-200/80 dark:border-purple-900/50 bg-purple-50/55 dark:bg-[#1E1533] p-1.5 sm:p-3 flex flex-col gap-1.5 overflow-y-auto"
          >
            {[
              { id: 'appearance', label: '外観・テーマ', icon: Palette },
              { id: 'display', label: 'タイマー表示', icon: Tv },
              { id: 'time', label: '時間設定', icon: Clock },
              { id: 'range', label: '単語範囲', icon: BookOpen },
              { id: 'audio', label: 'サウンド', icon: Volume2 },
            ].map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as SettingsTabId)}
                  className={`flex items-center gap-1.5 sm:gap-2.5 px-2 sm:px-3.5 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold rounded-xl border transition whitespace-nowrap text-left w-full cursor-pointer ${
                    isActive
                      ? 'bg-white dark:bg-[#2D1F4B] border-purple-300 dark:border-purple-600/70 text-purple-700 dark:text-purple-200 shadow-xs'
                      : 'border-transparent text-[#5D4B7A] dark:text-purple-200/65 hover:text-[#241738] dark:hover:text-purple-100 hover:bg-white/60 dark:hover:bg-[#271B42]/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Scrollable Settings Content */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-6 space-y-5 sm:space-y-6">
          {/* TAB 0: 外観・テーマスタジオ */}
          {activeTab === 'appearance' && (
            <div className="space-y-5 animate-view-slide-in">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#241738] dark:text-white text-sm">
                    全体のデザイン・外観カスタマイズ
                  </h3>
                  <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">
                    選んだ瞬間に画面全体へリアルタイム反映されます
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onChangeAppearance(DEFAULT_APPEARANCE);
                    onChangeTheme('light');
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#23193A] text-[11px] font-bold text-[#4B386B] dark:text-purple-200 inline-flex items-center gap-1 hover:border-purple-400 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>標準に戻す</span>
                </button>
              </div>

              {/* 1. デザインテイスト */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>1. デザインテイスト</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STYLE_MOOD_PRESETS.map(preset => {
                    const active = appearance.styleMood === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onChangeAppearance({
                            ...appearance,
                            styleMood: preset.id,
                            accentColor: preset.suggestedAccent,
                            fontFamily: preset.suggestedFont,
                          })
                        }
                        className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${
                          active
                            ? 'bg-purple-600 border-purple-600 text-white shadow-md'
                            : 'bg-white dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 text-[#241738] dark:text-purple-100 hover:border-purple-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold">{preset.label}</span>
                          {active && <Check className="w-4 h-4 shrink-0" />}
                        </div>
                        <p
                          className={`text-[11px] mt-1 leading-snug ${
                            active ? 'text-purple-50' : 'text-[#5D4B7A] dark:text-purple-200/70'
                          }`}
                        >
                          {preset.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. テーマカラー */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>2. テーマカラー</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {ACCENT_COLOR_PRESETS.map(color => {
                    const active = appearance.accentColor === color.id;
                    return (
                      <button
                        key={color.id}
                        type="button"
                        onClick={() =>
                          onChangeAppearance({ ...appearance, accentColor: color.id })
                        }
                        className={`p-2.5 rounded-xl border-2 flex items-center gap-2 transition cursor-pointer ${
                          active
                            ? 'bg-purple-50 dark:bg-[#2D1F4B] border-purple-500 text-[#241738] dark:text-white shadow-sm'
                            : 'bg-white dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full shrink-0 border border-white/60 shadow-xs flex items-center justify-center"
                          style={{ backgroundColor: color.swatchHex }}
                        >
                          {active && <Check className="w-3 h-3 text-white" />}
                        </span>
                        <span className="text-xs font-bold truncate">{color.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. フォント & 文字サイズ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    <span>3. フォント</span>
                  </div>
                  <div className="space-y-1.5">
                    {FONT_FAMILY_PRESETS.map(f => {
                      const active = appearance.fontFamily === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() =>
                            onChangeAppearance({ ...appearance, fontFamily: f.id })
                          }
                          className={`w-full p-2.5 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                              : 'bg-white dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 text-[#241738] dark:text-purple-100'
                          }`}
                        >
                          <div className="text-xs font-bold">{f.label}</div>
                          <div
                            className={`text-[10px] ${
                              active ? 'text-purple-100' : 'text-[#5D4B7A] dark:text-purple-200/70'
                            }`}
                          >
                            {f.sample}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[#3D2B5A] dark:text-purple-200">
                    4. アプリ全体の文字の大きさ
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {FONT_SCALE_PRESETS.map(sz => {
                      const active = appearance.fontScale === sz.id;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() =>
                            onChangeAppearance({ ...appearance, fontScale: sz.id })
                          }
                          className={`py-3 rounded-xl border font-bold text-xs transition cursor-pointer ${
                            active
                              ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                              : 'bg-white dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 text-[#3D2B5A] dark:text-purple-200'
                          }`}
                        >
                          {sz.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 space-y-1.5">
                    <div className="text-xs font-extrabold text-[#3D2B5A] dark:text-purple-200">
                      5. 明暗モード
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeTheme('light')}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                          theme === 'light'
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'bg-white dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 text-[#3D2B5A] dark:text-purple-200'
                        }`}
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>ライト</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeTheme('dark')}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                          theme === 'dark'
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'bg-white dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 text-[#3D2B5A] dark:text-purple-200'
                        }`}
                      >
                        <Moon className="w-3.5 h-3.5" />
                        <span>ダーク</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 1: 表示・タイマー外観設定 */}
          {activeTab === 'display' && (
            <div className="space-y-4 sm:space-y-5 animate-view-slide-in">
              {/* Theme Switcher */}
              <div className="space-y-2">
                <h3 className="font-bold text-[#241738] dark:text-white text-sm">画面テーマ（淡紫・視認性設定）</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => onChangeTheme('light')}
                    className={`p-3 sm:p-3.5 rounded-2xl border-2 text-left flex items-center gap-2.5 sm:gap-3 transition cursor-pointer ${
                      theme === 'light'
                        ? 'bg-purple-50 border-purple-500 text-[#241738] shadow-sm'
                        : 'bg-white dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-purple-600 text-white">
                      <Sun className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">ソフトラベンダー（淡紫）</div>
                      <div className="text-[10px] text-[#5D4B7A] dark:text-purple-200/65">優しい淡紫でクッキリ読める</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTheme('dark')}
                    className={`p-3.5 rounded-2xl border-2 text-left flex items-center gap-3 transition cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-[#251B3D] border-purple-400 text-white shadow-sm'
                        : 'bg-white dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-[#170F29] text-purple-300 border border-purple-700/60">
                      <Moon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">トワイライトアメジスト（濃紫）</div>
                      <div className="text-[10px] text-[#5D4B7A] dark:text-purple-200/65">落ち着いた濃紫の夜空背景</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Falling Alphabet Animation Toggle */}
              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-purple-600 text-white shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#241738] dark:text-white">
                      アルファベット舞い落ちる演出
                    </div>
                    <div className="text-xs text-[#5D4B7A] dark:text-purple-200/70">
                      画面背景に英字一文字一文字が優しく舞い落ちるアニメーションを表示
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={localSettings.fallingAlphabetEnabled !== false}
                  onChange={e =>
                    setLocalSettings(prev => ({ ...prev, fallingAlphabetEnabled: e.target.checked }))
                  }
                  className="w-5 h-5 rounded accent-purple-500 cursor-pointer shrink-0"
                />
              </div>

              <div>
                <h3 className="font-bold text-[#241738] dark:text-white text-sm">画面の表示モード選択</h3>
                <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-1">
                  画面に英単語・意味・例文を表示するか、紙のLEAP単語帳を見ながらタイマーと番号のみで進めるかを選べます。
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <button
                  onClick={() => setLocalSettings(prev => ({ ...prev, displayMode: 'timer_only' }))}
                  className={`text-left p-4 rounded-2xl border-2 transition flex items-start gap-3.5 cursor-pointer ${
                    localSettings.displayMode === 'timer_only'
                      ? 'bg-purple-600 border-purple-600 text-white shadow-md'
                      : 'bg-purple-50/50 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 hover:border-purple-400'
                  }`}
                >
                  <div
                    className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                      localSettings.displayMode === 'timer_only'
                        ? 'bg-white/20 text-white'
                        : 'bg-white dark:bg-[#1B142B] text-purple-600 dark:text-purple-400'
                    }`}
                  >
                    <Clock className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <div className="font-bold text-sm">タイマーのみ表示（単語番号のみ）</div>
                    <p
                      className={`text-xs mt-1 ${
                        localSettings.displayMode === 'timer_only' ? 'text-purple-50' : 'text-[#5D4B7A] dark:text-purple-200/70'
                      }`}
                    >
                      手元の紙のLEAP単語帳を開いてペースメーカーとして学習する時に最適です。
                    </p>
                  </div>
                </button>

                <button
                  onClick={() => setLocalSettings(prev => ({ ...prev, displayMode: 'word_and_timer' }))}
                  className={`text-left p-4 rounded-2xl border-2 transition flex items-start gap-3.5 cursor-pointer ${
                    localSettings.displayMode === 'word_and_timer'
                      ? 'bg-purple-600 border-purple-600 text-white shadow-md'
                      : 'bg-purple-50/50 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/50 hover:border-purple-400'
                  }`}
                >
                  <div
                    className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                      localSettings.displayMode === 'word_and_timer'
                        ? 'bg-white/20 text-white'
                        : 'bg-white dark:bg-[#1B142B] text-purple-600 dark:text-purple-400'
                    }`}
                  >
                    <Eye className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <div className="font-bold text-sm">単語をともなって表示（単語＋意味・例文＋タイマー）</div>
                    <p
                      className={`text-xs mt-1 ${
                        localSettings.displayMode === 'word_and_timer' ? 'text-purple-50' : 'text-[#5D4B7A] dark:text-purple-200/70'
                      }`}
                    >
                      画面上に英単語・番号分けされた意味・対応例文をすべて表示します。
                    </p>
                  </div>
                </button>
              </div>

              {localSettings.displayMode === 'word_and_timer' && (
                <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-4">
                  <div className="pb-3 border-b border-purple-200/70 dark:border-purple-900/50 space-y-2">
                    <div className="text-sm font-semibold text-[#241738] dark:text-white">
                      学習方向（英語と日本語の向き）
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'en_to_jp', from: '英語', to: '日本語', desc: '意味を隠して訳を思い出す' },
                          { id: 'jp_to_en', from: '日本語', to: '英語', desc: '英単語を赤シートで隠す' },
                        ] as { id: StudyDirection; from: string; to: string; desc: string }[]
                      ).map(dir => {
                        const active = (localSettings.studyDirection || 'en_to_jp') === dir.id;
                        return (
                          <button
                            key={dir.id}
                            type="button"
                            onClick={() => setLocalSettings(prev => ({ ...prev, studyDirection: dir.id }))}
                            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                              active
                                ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                                : 'bg-white dark:bg-[#1B142B] border-purple-200 dark:border-purple-800/50 text-[#3D2B5A] dark:text-purple-200'
                            }`}
                          >
                            <div className="text-xs font-bold inline-flex items-center gap-1">
                              <span>{dir.from}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                              <span>{dir.to}</span>
                            </div>
                            <div className={`text-[11px] ${active ? 'text-purple-50' : 'text-[#5D4B7A] dark:text-purple-200/70'}`}>
                              {dir.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pb-3 border-b border-purple-200/70 dark:border-purple-900/50">
                    <div>
                      <div className="text-sm font-semibold text-[#241738] dark:text-white">日本語訳（意味）の表示</div>
                      <div className="text-xs text-[#5D4B7A] dark:text-purple-200/70">英単語と一緒に意味を表示する</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={localSettings.showMeaning}
                      onChange={e => setLocalSettings(prev => ({ ...prev, showMeaning: e.target.checked }))}
                      className="w-5 h-5 rounded accent-purple-500 cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between pb-3 border-b border-purple-200/70 dark:border-purple-900/50">
                    <div>
                      <div className="text-sm font-semibold text-[#241738] dark:text-white">例文と日本語訳の表示</div>
                      <div className="text-xs text-[#5D4B7A] dark:text-purple-200/70">
                        それぞれの意味番号に対応した例文・訳を表示
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={localSettings.showExamples !== false}
                      onChange={e => setLocalSettings(prev => ({ ...prev, showExamples: e.target.checked }))}
                      className="w-5 h-5 rounded accent-purple-500 cursor-pointer"
                    />
                  </div>

                  {localSettings.showMeaning && (
                    <div className="space-y-3">
                      <div className="text-sm font-semibold text-[#241738] dark:text-white">
                        意味を表示するタイミング
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {[
                          { id: 'immediate', Icon: Rocket, title: '最初から表示 (0秒)', desc: '単語が出た瞬間に意味も表示' },
                          { id: 'after_delay', Icon: Hourglass, title: '開始 X秒後に表示', desc: '思い出す時間を設けて自動表示' },
                          { id: 'last_seconds', Icon: Timer, title: '残り X秒で表示', desc: 'タイムアップ直前の答え合わせ' },
                          { id: 'manual', Icon: Hand, title: 'タップ / キーで表示', desc: 'クリック/Vキーでめくる' },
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
                              className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                                active
                                  ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                                  : 'bg-white dark:bg-[#1B142B] border-purple-200 dark:border-purple-800/50 text-[#3D2B5A] dark:text-purple-200'
                              }`}
                            >
                              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-white' : 'text-purple-600 dark:text-purple-400'}`} />
                              <div>
                                <div className="text-xs font-bold">{opt.title}</div>
                                <div className={`text-[11px] ${active ? 'text-purple-50' : 'text-[#5D4B7A] dark:text-purple-200/70'}`}>
                                  {opt.desc}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {(localSettings.meaningTimingMode === 'after_delay' ||
                        localSettings.meaningTimingMode === 'last_seconds') && (
                        <div className="bg-white dark:bg-[#1B142B] p-3.5 rounded-xl border border-purple-200 dark:border-purple-800/50 space-y-2 mt-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#3D2B5A] dark:text-purple-200 font-medium">
                              {localSettings.meaningTimingMode === 'after_delay'
                                ? '表示までの遅延秒数:'
                                : '答え合わせ開始の残り秒数:'}
                            </span>
                            <span className="font-mono font-bold text-sm text-[#241738] dark:text-white">
                              {(localSettings.meaningDelaySeconds || 2).toFixed(1)} 秒
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0.5"
                            max={Math.max(1, localSettings.intervalSeconds - 0.5)}
                            step="0.5"
                            value={localSettings.meaningDelaySeconds || 2}
                            onChange={e =>
                              setLocalSettings(prev => ({ ...prev, meaningDelaySeconds: parseFloat(e.target.value) }))
                            }
                            className="w-full h-2 bg-purple-200 dark:bg-purple-900 rounded-lg appearance-none cursor-pointer accent-purple-500"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Timer Screen Appearance Customization */}
              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-4">
                <div>
                  <h3 className="font-bold text-[#241738] dark:text-white text-sm">タイマー画面の見た目カスタマイズ</h3>
                  <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">
                    単語の文字サイズや時計のスタイル、各種表示項目を自分好みに設定できます
                  </p>
                </div>

                {(() => {
                  const prefs: TimerDisplayPrefs = {
                    ...DEFAULT_TIMER_DISPLAY_PREFS,
                    ...(localSettings.displayPrefs || {}),
                  };
                  const setPref = <K extends keyof TimerDisplayPrefs>(key: K, val: TimerDisplayPrefs[K]) => {
                    setLocalSettings(prev => ({
                      ...prev,
                      displayPrefs: {
                        ...DEFAULT_TIMER_DISPLAY_PREFS,
                        ...(prev.displayPrefs || {}),
                        [key]: val,
                      },
                    }));
                  };
                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <div className="text-xs font-semibold text-[#3D2B5A] dark:text-purple-200">単語の文字サイズ</div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {([
                              { id: 'compact', label: '小さめ' },
                              { id: 'standard', label: '標準' },
                              { id: 'large', label: '大きめ' },
                            ] as const).map(opt => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setPref('fontScale', opt.id)}
                                className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                  prefs.fontScale === opt.id
                                    ? 'bg-purple-600 border-purple-600 text-white'
                                    : 'bg-white dark:bg-[#1B142B] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-xs font-semibold text-[#3D2B5A] dark:text-purple-200">時計スタイル</div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {([
                              { id: 'digital', label: '7セグ' },
                              { id: 'minimal', label: 'シンプル' },
                              { id: 'hidden', label: '非表示' },
                            ] as const).map(opt => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setPref('clockStyle', opt.id)}
                                className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                  prefs.clockStyle === opt.id
                                    ? 'bg-purple-600 border-purple-600 text-white'
                                    : 'bg-white dark:bg-[#1B142B] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {([
                          { key: 'showPhonetic', label: '発音記号を表示' },
                          { key: 'showMemoryTip', label: '覚え方・トピックを表示' },
                          { key: 'showWordStats', label: '単語別の正解・誤答数を表示' },
                          { key: 'showProgressBar', label: 'プログレスバーを表示' },
                        ] as const).map(item => (
                          <label
                            key={item.key}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/60 cursor-pointer"
                          >
                            <span className="text-xs font-semibold text-[#241738] dark:text-white">{item.label}</span>
                            <input
                              type="checkbox"
                              checked={prefs[item.key]}
                              onChange={e => setPref(item.key, e.target.checked)}
                              className="w-4 h-4 rounded accent-purple-500 cursor-pointer"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* TAB 2: 時間設定 */}
          {activeTab === 'time' && (
            <div className="space-y-6 animate-view-slide-in">
              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-[#241738] dark:text-white text-sm">1単語あたりの秒数</h3>
                    <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">
                      {minSec}秒から{maxSec}秒の間隔で設定
                    </p>
                  </div>
                  <div className="flex items-baseline gap-1 bg-[#2D1F4B] dark:bg-[#120D1D] px-4 py-2 rounded-xl border border-purple-700/60">
                    <span className="font-7seg text-3xl font-bold italic text-purple-200">
                      {localSettings.intervalSeconds.toFixed(1)}
                    </span>
                    <span className="text-sm font-medium text-purple-200/80">秒</span>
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

                <div className="flex flex-wrap gap-2 pt-1">
                  {[5, 7, 10, 12, 15, 20].map(sec => (
                    <button
                      key={sec}
                      onClick={() => handleTimeChange(sec)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        localSettings.intervalSeconds === sec
                          ? 'bg-purple-600 text-white'
                          : 'bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200'
                      }`}
                    >
                      {sec}秒
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-[#241738] dark:text-white text-sm">単語切り替えクールタイム</h3>
                    <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">
                      時間が終了後、次の単語に移るまでの待機時間
                    </p>
                  </div>
                  <div className="flex items-baseline gap-1 bg-[#2D1F4B] dark:bg-[#120D1D] px-3 py-1.5 rounded-xl border border-purple-700/60">
                    <span className="font-7seg text-xl font-bold italic text-purple-200">
                      {localSettings.cooldownSeconds.toFixed(1)}
                    </span>
                    <span className="text-xs font-medium text-purple-200/80">秒</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {[0.5, 1.0, 1.5, 2.0].map(cd => (
                    <button
                      key={cd}
                      onClick={() => handleCooldownChange(cd)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        localSettings.cooldownSeconds === cd
                          ? 'bg-purple-600 text-white'
                          : 'bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200'
                      }`}
                    >
                      {cd.toFixed(1)}秒 {cd === 1.0 && '（基本）'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 flex items-center justify-between text-xs text-[#4B386B] dark:text-purple-200">
                <span>選択範囲の総時間（推定）:</span>
                <span className="text-[#241738] dark:text-white font-mono font-bold">
                  約 {estMin}分 {estSec}秒 （{activeWordCount}単語）
                </span>
              </div>
            </div>
          )}

          {/* TAB 3: 単語範囲設定 */}
          {activeTab === 'range' && (
            <div className="space-y-6 animate-view-slide-in">
              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-5">
                <div>
                  <h3 className="font-semibold text-[#241738] dark:text-white text-base">やる単語範囲設定</h3>
                  <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">
                    LEAP の全 {totalAvailableWords} 単語から学習したい番号を指定します
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-[#4B386B] dark:text-purple-200 flex items-center justify-between">
                      <span>開始番号</span>
                      <span className="text-[10px] font-mono">1〜{totalAvailableWords}</span>
                    </label>
                    <div
                      className={`flex items-center gap-2 bg-white dark:bg-[#1B142B] border rounded-xl p-2.5 transition ${
                        !rangeValidation.isValid
                          ? 'border-rose-500 ring-1 ring-rose-500/40'
                          : 'border-purple-300 dark:border-purple-700'
                      }`}
                    >
                      <span className="text-xs text-purple-600 dark:text-purple-400 font-mono">No.</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={rangeStartInput}
                        onChange={e => {
                          setRangeStartInput(e.target.value);
                          const parsed = parseInt(e.target.value, 10);
                          if (!isNaN(parsed)) {
                            setLocalSettings(prev => ({ ...prev, rangeStart: parsed }));
                          }
                        }}
                        className="w-full bg-transparent text-[#241738] dark:text-white font-mono font-bold text-lg outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-[#4B386B] dark:text-purple-200 flex items-center justify-between">
                      <span>終了番号</span>
                      <span className="text-[10px] font-mono">1〜{totalAvailableWords}</span>
                    </label>
                    <div
                      className={`flex items-center gap-2 bg-white dark:bg-[#1B142B] border rounded-xl p-2.5 transition ${
                        !rangeValidation.isValid
                          ? 'border-rose-500 ring-1 ring-rose-500/40'
                          : 'border-purple-300 dark:border-purple-700'
                      }`}
                    >
                      <span className="text-xs text-purple-600 dark:text-purple-400 font-mono">No.</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={rangeEndInput}
                        onChange={e => {
                          setRangeEndInput(e.target.value);
                          const parsed = parseInt(e.target.value, 10);
                          if (!isNaN(parsed)) {
                            setLocalSettings(prev => ({ ...prev, rangeEnd: parsed }));
                          }
                        }}
                        className="w-full bg-transparent text-[#241738] dark:text-white font-mono font-bold text-lg outline-none"
                      />
                    </div>
                  </div>
                </div>

                {!rangeValidation.isValid && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                    <div className="flex-1 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">入力範囲に矛盾があります</span>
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
                            className="text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-500 px-2.5 py-0.5 rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>入替</span>
                          </button>
                        )}
                      </div>
                      <p>{rangeValidation.error}</p>
                    </div>
                  </div>
                )}

                <div className="space-y-3 pt-2 border-t border-purple-200/70 dark:border-purple-900/50">
                  <div className="text-[11px] text-[#5D4B7A] dark:text-purple-300/80 font-semibold">LEAP パート別ワンタップ指定:</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { label: 'Part 1', sub: '1〜400', s: 1, e: 400 },
                      { label: 'Part 2', sub: '401〜1000', s: 401, e: 1000 },
                      { label: 'Part 3', sub: '1001〜1400', s: 1001, e: 1400 },
                      { label: 'Part 4', sub: '1401〜2000', s: 1401, e: 2000 },
                      { label: '+α', sub: '2001〜2300', s: 2001, e: 2300 },
                      { label: '全単語', sub: `1〜${totalAvailableWords}`, s: 1, e: totalAvailableWords },
                    ].map(p => (
                      <button
                        key={p.label}
                        onClick={() => applyQuickRange(p.s, p.e)}
                        className="p-2.5 rounded-xl text-xs bg-white dark:bg-[#1B142B] hover:bg-purple-100/70 dark:hover:bg-purple-900/40 border border-purple-200 dark:border-purple-800/50 text-left transition cursor-pointer"
                      >
                        <span className="font-bold text-[#241738] dark:text-white">{p.label}</span>{' '}
                        <span className="text-[#5D4B7A] dark:text-purple-300/75 font-mono">({p.sub})</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-3">
                <h4 className="font-semibold text-[#241738] dark:text-white text-sm">出題フィルタ・リピート設定</h4>

                <label className="flex items-center justify-between cursor-pointer p-2 rounded-lg hover:bg-white dark:hover:bg-[#271C3F] transition">
                  <div className="flex items-center gap-3">
                    <Filter className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <div>
                      <div className="text-sm text-[#241738] dark:text-white font-medium">未暗記の単語のみ出題</div>
                      <div className="text-xs text-[#5D4B7A] dark:text-purple-200/70">暗記済みチェックが付いた単語をスキップ</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!localSettings.onlyUnmemorized}
                    onChange={e => setLocalSettings(prev => ({ ...prev, onlyUnmemorized: e.target.checked }))}
                    className="w-5 h-5 rounded accent-purple-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer p-2 rounded-lg hover:bg-white dark:hover:bg-[#271C3F] transition">
                  <div className="flex items-center gap-3">
                    <Target className="w-4 h-4 text-rose-500" />
                    <div>
                      <div className="text-sm text-[#241738] dark:text-white font-medium">苦手単語を自動抽出</div>
                      <div className="text-xs text-[#5D4B7A] dark:text-purple-200/70">間違い回数が多い単語や「微妙」の単語を優先出題</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!localSettings.weakWordsOnly}
                    onChange={e => setLocalSettings(prev => ({ ...prev, weakWordsOnly: e.target.checked }))}
                    className="w-5 h-5 rounded accent-rose-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer p-2 rounded-lg hover:bg-white dark:hover:bg-[#271C3F] transition">
                  <div className="flex items-center gap-3">
                    <Shuffle className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <div>
                      <div className="text-sm text-[#241738] dark:text-white font-medium">シャッフル出題</div>
                      <div className="text-xs text-[#5D4B7A] dark:text-purple-200/70">選択範囲の単語をランダムな順序で出題</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={localSettings.shuffle}
                    onChange={e => setLocalSettings(prev => ({ ...prev, shuffle: e.target.checked }))}
                    className="w-5 h-5 rounded accent-purple-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer p-2 rounded-lg hover:bg-white dark:hover:bg-[#271C3F] transition">
                  <div className="flex items-center gap-3">
                    <RotateCw className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <div>
                      <div className="text-sm text-[#241738] dark:text-white font-medium">ループ再生</div>
                      <div className="text-xs text-[#5D4B7A] dark:text-purple-200/70">最後の単語が終わったら自動で最初に戻る</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={localSettings.loop}
                    onChange={e => setLocalSettings(prev => ({ ...prev, loop: e.target.checked }))}
                    className="w-5 h-5 rounded accent-purple-500 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 4: サウンド */}
          {activeTab === 'audio' && (
            <div className="space-y-6 animate-view-slide-in">
              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-[#241738] dark:text-white text-base">タイムアップ時のアラート音</h3>
                    <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">時間経過時に音を鳴らします</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={localSettings.soundEnabled}
                    onChange={e => setLocalSettings(prev => ({ ...prev, soundEnabled: e.target.checked }))}
                    className="w-5 h-5 rounded accent-purple-500 cursor-pointer"
                  />
                </div>

                {localSettings.soundEnabled && (
                  <div className="space-y-4 pt-2 border-t border-purple-200/70 dark:border-purple-900/50">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {([
                        { id: 'chime', label: 'チャイム' },
                        { id: 'whistle', label: '笛 (ホイッスル)' },
                        { id: 'bell', label: 'ベル' },
                        { id: 'marimba', label: 'マリンバ' },
                        { id: 'beep', label: '電子音' },
                        { id: 'ping', label: 'ピン' },
                      ] as const).map(({ id, label }) => (
                        <button
                          key={id}
                          onClick={() => {
                            setLocalSettings(prev => ({ ...prev, soundType: id }));
                            playAlertSound(id, localSettings.soundVolume);
                          }}
                          className={`px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-between transition cursor-pointer ${
                            localSettings.soundType === id
                              ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                              : 'bg-white dark:bg-[#1B142B] border-purple-200 dark:border-purple-800/50 text-[#3D2B5A] dark:text-purple-200'
                          }`}
                        >
                          <span>{label}</span>
                          <Volume2 className="w-3.5 h-3.5 opacity-75" />
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-xs text-[#4B386B] dark:text-purple-200">
                        <span>音量</span>
                        <span className="font-mono font-bold">{Math.round(localSettings.soundVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={localSettings.soundVolume}
                        onChange={e => setLocalSettings(prev => ({ ...prev, soundVolume: parseFloat(e.target.value) }))}
                        className="w-full h-2 bg-purple-200 dark:bg-purple-900 rounded-lg appearance-none cursor-pointer accent-purple-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="font-semibold text-[#241738] dark:text-white text-base">リスニング再生速度（全機能共通）</h3>
                  <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">すべての画面・クイズ・単語詳細の音声速度を一括で切り替え</p>
                </div>
                <ListeningSpeedToggle />
              </div>

              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-[#241738] dark:text-white text-base">単語の英語音声読み上げ</h3>
                  <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">新しい単語が表示された時に英語を発音</p>
                </div>
                <input
                  type="checkbox"
                  checked={localSettings.speechEnabled}
                  onChange={e => setLocalSettings(prev => ({ ...prev, speechEnabled: e.target.checked }))}
                  className="w-5 h-5 rounded accent-purple-500 cursor-pointer"
                />
              </div>

              <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-5 space-y-3">
                <div>
                  <h3 className="font-semibold text-[#241738] dark:text-white text-base">日本語訳の音声読み上げ</h3>
                  <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70 mt-0.5">タイマー上で日本語の意味を読み上げる方法を選べます</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'off', label: 'OFF', desc: '読み上げない' },
                      { id: 'auto', label: '自動', desc: '意味表示時に再生' },
                      { id: 'manual', label: '手動', desc: 'ボタン / Jキー' },
                    ] as { id: JpSpeechMode; label: string; desc: string }[]
                  ).map(opt => {
                    const active = (localSettings.jpSpeechMode || 'off') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLocalSettings(prev => ({ ...prev, jpSpeechMode: opt.id }))}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                            : 'bg-white dark:bg-[#1B142B] border-purple-200 dark:border-purple-800/50 text-[#3D2B5A] dark:text-purple-200'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className={`text-[10px] mt-0.5 ${active ? 'text-purple-50' : 'text-[#5D4B7A] dark:text-purple-200/70'}`}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 sm:py-4 border-t border-purple-200/80 dark:border-purple-900/50 bg-purple-50/70 dark:bg-[#23193A]/70 shrink-0">
          <div className="text-[11px] sm:text-xs text-[#5D4B7A] dark:text-purple-200/75 truncate">
            モード:{' '}
            <span className="text-[#241738] dark:text-white font-semibold">
              {localSettings.displayMode === 'timer_only' ? 'タイマーのみ' : '単語＋タイマー'}
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={onClose}
              className="px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold text-[#5D4B7A] hover:text-[#241738] dark:text-purple-200 dark:hover:text-white transition cursor-pointer"
            >
              キャンセル
            </button>
            <button
              onClick={handleSaveAndClose}
              className={`px-4 sm:px-6 py-2 rounded-xl text-xs font-bold transition shadow-md cursor-pointer ${
                !rangeValidation.isValid
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-purple-600 hover:bg-purple-500 text-white'
              }`}
            >
              設定を保存
            </button>
          </div>
        </div>

        {/* Contradiction Alert Modal */}
        {contradictionAlert && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-[#241738]/70 dark:bg-black/85 backdrop-blur-md animate-backdrop-fade">
            <div className="w-full max-w-md bg-white dark:bg-[#1B142B] border border-rose-500 rounded-2xl p-6 shadow-2xl space-y-4 animate-modal-enter">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/20 text-rose-500 border border-rose-200 dark:border-rose-500/40 shrink-0">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <h3 className="font-bold text-[#241738] dark:text-white text-base">{contradictionAlert.title}</h3>
                  <p className="text-xs text-[#4B386B] dark:text-purple-100/80 mt-2 leading-relaxed bg-purple-50 dark:bg-[#23193A] p-3 rounded-xl border border-purple-200 dark:border-purple-800">
                    {contradictionAlert.message}
                  </p>
                </div>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                {contradictionAlert.canSwap && (
                  <button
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
                      setContradictionAlert(null);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>開始と終了を入れ替えて修正（No. {rangeEndInput} 〜 {rangeStartInput}）</span>
                  </button>
                )}

                {contradictionAlert.canClamp && (
                  <button
                    onClick={() => {
                      const s = Math.max(1, parseInt(rangeStartInput, 10) || 1);
                      const e = Math.min(totalAvailableWords, Math.max(s, parseInt(rangeEndInput, 10) || totalAvailableWords));
                      setRangeStartInput(String(s));
                      setRangeEndInput(String(e));
                      setLocalSettings(prev => ({ ...prev, rangeStart: s, rangeEnd: e }));
                      setContradictionAlert(null);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition cursor-pointer"
                  >
                    <span>有効な範囲（1〜{totalAvailableWords}）内に調整</span>
                  </button>
                )}

                <button
                  onClick={() => setContradictionAlert(null)}
                  className="w-full py-2.5 px-4 rounded-xl bg-purple-50 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200 font-medium text-xs transition cursor-pointer"
                >
                  入力欄に戻って修正する
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
