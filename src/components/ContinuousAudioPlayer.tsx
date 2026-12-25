import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Repeat,
  Headphones,
  Mic,
  ChevronUp,
  ChevronDown,
  Volume2,
} from 'lucide-react';
import {
  speakWord,
  speakJapanese,
  stopSpeech,
  estimateShadowingPauseMs,
  SPEECH_SPEED_RATES,
  SPEECH_SPEED_LABELS,
  SpeechSpeedPreset,
  getSpeechSpeedRate,
  setSpeechSpeedPreset,
  subscribeSpeechSpeed,
} from '../utils/audio';

export interface AudioPlayableItem {
  id: number;
  primaryEn: string;
  secondaryEn?: string;
  meaningJp: string;
  subLabel?: string;
}

export type AudioSequenceMode = 'en_only' | 'en_jp' | 'jp_en';
export type AudioPracticeMode = 'listening' | 'shadowing';

interface ContinuousAudioPlayerProps {
  items: AudioPlayableItem[];
  isActive: boolean;
  onStop: () => void;
  showExampleToggle?: boolean;
  cardElementPrefix?: string;
  onActiveItemChange?: (id: number | null) => void;
  onStartFromBeginning?: () => void;
}

const PRESET_KEYS: SpeechSpeedPreset[] = ['slow', 'normal', 'fast'];

export const ContinuousAudioPlayer: React.FC<ContinuousAudioPlayerProps> = ({
  items,
  isActive,
  onStop,
  showExampleToggle = false,
  cardElementPrefix,
  onActiveItemChange,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [practiceMode, setPracticeMode] = useState<AudioPracticeMode>('listening');
  const [sequenceMode, setSequenceMode] = useState<AudioSequenceMode>('en_jp');
  const [speed, setSpeed] = useState<number>(() => getSpeechSpeedRate());
  const [repeatCount, setRepeatCount] = useState<1 | 2 | 3>(1);

  useEffect(() => subscribeSpeechSpeed(preset => setSpeed(SPEECH_SPEED_RATES[preset])), []);
  const [loopAll, setLoopAll] = useState<boolean>(false);
  const [includeExample, setIncludeExample] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [phaseLabel, setPhaseLabel] = useState<'en' | 'shadow' | 'jp' | 'wait'>('en');
  const [shadowProgressPct, setShadowProgressPct] = useState(0);

  const runIdRef = useRef(0);
  const timerIdsRef = useRef<number[]>([]);
  const intervalIdRef = useRef<number | null>(null);

  const clearPendingTimers = useCallback(() => {
    for (const id of timerIdsRef.current) {
      window.clearTimeout(id);
    }
    timerIdsRef.current = [];
    if (intervalIdRef.current !== null) {
      window.clearInterval(intervalIdRef.current);
      intervalIdRef.current = null;
    }
  }, []);

  const handleFullStop = useCallback(() => {
    runIdRef.current += 1;
    clearPendingTimers();
    stopSpeech();
    setIsPaused(false);
    setShadowProgressPct(0);
    onActiveItemChange?.(null);
    onStop();
  }, [clearPendingTimers, onActiveItemChange, onStop]);

  // Reset index when started fresh
  useEffect(() => {
    if (isActive) {
      setCurrentIndex(0);
      setIsPaused(false);
    } else {
      runIdRef.current += 1;
      clearPendingTimers();
      stopSpeech();
      onActiveItemChange?.(null);
    }
  }, [isActive, clearPendingTimers, onActiveItemChange]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearPendingTimers();
      stopSpeech();
    };
  }, [clearPendingTimers]);

  // Clamp index if filtered list shrinks
  useEffect(() => {
    if (!isActive) return;
    if (items.length === 0) {
      handleFullStop();
      return;
    }
    if (currentIndex >= items.length) {
      setCurrentIndex(0);
    }
  }, [isActive, items.length, currentIndex, handleFullStop]);

  // Sequential audio execution engine
  useEffect(() => {
    if (!isActive || isPaused || items.length === 0) return;
    const item = items[currentIndex];
    if (!item) return;

    const myRun = ++runIdRef.current;
    clearPendingTimers();
    setShadowProgressPct(0);
    onActiveItemChange?.(item.id);

    if (cardElementPrefix) {
      const el = document.getElementById(`${cardElementPrefix}${item.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    const isCancelled = () => runIdRef.current !== myRun;

    const waitMs = (ms: number) =>
      new Promise<void>(resolve => {
        const id = window.setTimeout(() => resolve(), ms);
        timerIdsRef.current.push(id);
      });

    const speakEnPromise = (text: string) =>
      new Promise<void>(resolve => {
        if (!text.trim()) {
          resolve();
          return;
        }
        let finished = false;
        const finish = () => {
          if (!finished) {
            finished = true;
            resolve();
          }
        };
        const wordCount = text.split(/\s+/).filter(Boolean).length;
        const safetyMs = Math.max(4500, Math.round((wordCount * 750 + 2500) / speed));
        const safetyId = window.setTimeout(finish, safetyMs);
        timerIdsRef.current.push(safetyId);
        speakWord(
          text,
          () => {
            window.clearTimeout(safetyId);
            finish();
          },
          { rate: speed, cancelPrevious: true }
        );
      });

    const speakJpPromise = (text: string) =>
      new Promise<void>(resolve => {
        if (!text.trim()) {
          resolve();
          return;
        }
        let finished = false;
        const finish = () => {
          if (!finished) {
            finished = true;
            resolve();
          }
        };
        const safetyMs = Math.max(4500, Math.round((text.length * 260 + 2400) / speed));
        const safetyId = window.setTimeout(finish, safetyMs);
        timerIdsRef.current.push(safetyId);
        speakJapanese(
          text,
          () => {
            window.clearTimeout(safetyId);
            finish();
          },
          true,
          Math.min(1.4, Math.max(0.65, speed))
        );
      });

    const runShadowPause = (textForTiming: string) =>
      new Promise<void>(resolve => {
        const totalMs = estimateShadowingPauseMs(textForTiming, speed);
        const start = performance.now();
        setPhaseLabel('shadow');
        setShadowProgressPct(0);

        intervalIdRef.current = window.setInterval(() => {
          if (isCancelled()) {
            if (intervalIdRef.current !== null) {
              window.clearInterval(intervalIdRef.current);
              intervalIdRef.current = null;
            }
            resolve();
            return;
          }
          const pct = Math.min(100, Math.round(((performance.now() - start) / totalMs) * 100));
          setShadowProgressPct(pct);
        }, 60);

        const doneId = window.setTimeout(() => {
          if (intervalIdRef.current !== null) {
            window.clearInterval(intervalIdRef.current);
            intervalIdRef.current = null;
          }
          setShadowProgressPct(100);
          resolve();
        }, totalMs);
        timerIdsRef.current.push(doneId);
      });

    const playSequence = async () => {
      for (let rep = 0; rep < repeatCount; rep++) {
        if (isCancelled()) return;

        if (sequenceMode === 'jp_en') {
          setPhaseLabel('jp');
          await speakJpPromise(item.meaningJp);
          if (isCancelled()) return;
          await waitMs(280);
          if (isCancelled()) return;
        }

        setPhaseLabel('en');
        await speakEnPromise(item.primaryEn);
        if (isCancelled()) return;

        if (practiceMode === 'shadowing') {
          await runShadowPause(item.primaryEn);
          if (isCancelled()) return;
        }

        if (showExampleToggle && includeExample && item.secondaryEn) {
          await waitMs(260);
          if (isCancelled()) return;
          setPhaseLabel('en');
          await speakEnPromise(item.secondaryEn);
          if (isCancelled()) return;
          if (practiceMode === 'shadowing') {
            await runShadowPause(item.secondaryEn);
            if (isCancelled()) return;
          }
        }

        if (sequenceMode === 'en_jp') {
          await waitMs(240);
          if (isCancelled()) return;
          setPhaseLabel('jp');
          await speakJpPromise(item.meaningJp);
          if (isCancelled()) return;
        }

        if (rep + 1 < repeatCount) {
          setPhaseLabel('wait');
          await waitMs(450);
        }
      }

      setPhaseLabel('wait');
      await waitMs(practiceMode === 'shadowing' ? 500 : 750);
      if (isCancelled()) return;

      setCurrentIndex(prev => {
        if (prev + 1 < items.length) return prev + 1;
        if (loopAll) return 0;
        handleFullStop();
        return 0;
      });
    };

    void playSequence();

    return () => {
      runIdRef.current += 1;
      clearPendingTimers();
    };
  }, [
    isActive,
    isPaused,
    currentIndex,
    items,
    practiceMode,
    sequenceMode,
    speed,
    repeatCount,
    loopAll,
    includeExample,
    showExampleToggle,
    cardElementPrefix,
    clearPendingTimers,
    handleFullStop,
    onActiveItemChange,
  ]);

  if (!isActive || items.length === 0) return null;

  const currentItem = items[currentIndex] || items[0];

  return (
    <div
      className="fixed bottom-[64px] md:bottom-4 inset-x-2.5 sm:inset-x-auto sm:right-4 sm:w-[430px] z-40 rounded-2xl border-2 border-[#C9A45C]/80 bg-[#23173B] text-white shadow-2xl overflow-hidden animate-card-enter"
      role="region"
      aria-label="連続音声・シャドーイングプレイヤー"
    >
      {/* Top Progress Line */}
      <div className="h-1 w-full bg-white/10">
        <div
          className={`h-full transition-all duration-150 ${
            phaseLabel === 'shadow' ? 'bg-amber-400' : 'bg-purple-400'
          }`}
          style={{
            width:
              phaseLabel === 'shadow'
                ? `${shadowProgressPct}%`
                : `${Math.round(((currentIndex + 1) / items.length) * 100)}%`,
          }}
        />
      </div>

      {/* Main Transport Bar */}
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#E4C988]">
            {practiceMode === 'shadowing' ? (
              <Mic className="w-3 h-3 text-amber-300 shrink-0" />
            ) : (
              <Headphones className="w-3 h-3 text-purple-300 shrink-0" />
            )}
            <span>
              {phaseLabel === 'shadow'
                ? '発話ポーズ中'
                : phaseLabel === 'jp'
                ? '日本語再生'
                : isPaused
                ? '一時停止中'
                : '英語再生'}
            </span>
            <span>·</span>
            <span className="tabular-nums">
              {currentIndex + 1} / {items.length}
            </span>
            {currentItem.subLabel && (
              <>
                <span>·</span>
                <span className="truncate">{currentItem.subLabel}</span>
              </>
            )}
          </div>
          <div className="text-xs sm:text-sm font-extrabold truncate text-white mt-0.5">
            {currentItem.primaryEn}
          </div>
          <div className="text-[11px] text-purple-200/80 truncate">{currentItem.meaningJp}</div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setCurrentIndex(prev => Math.max(0, prev - 1));
            }}
            disabled={currentIndex === 0}
            className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            title="前へ"
            aria-label="前の項目へ"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isPaused) stopSpeech();
              setIsPaused(p => !p);
            }}
            className="p-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white cursor-pointer"
            title={isPaused ? '再開' : '一時停止'}
            aria-label={isPaused ? '再開' : '一時停止'}
          >
            {isPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4 fill-current" />}
          </button>

          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setCurrentIndex(prev => Math.min(items.length - 1, prev + 1));
            }}
            disabled={currentIndex >= items.length - 1}
            className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            title="次へ"
            aria-label="次の項目へ"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(e => !e)}
            className="p-1.5 rounded-lg hover:bg-white/15 text-purple-200 cursor-pointer"
            title="再生設定を開閉"
            aria-label="再生設定を開閉"
          >
            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleFullStop}
            className="p-1.5 rounded-lg hover:bg-rose-500/30 text-rose-300 cursor-pointer"
            title="停止して閉じる"
            aria-label="停止して閉じる"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        </div>
      </div>

      {/* Expandable Audio & Shadowing Settings */}
      {isExpanded && (
        <div className="px-3.5 pb-3 pt-2 border-t border-white/15 bg-[#1B1230] space-y-2 text-[11px]">
          {/* Mode: Listening vs Shadowing + Language Sequence */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="inline-flex rounded-lg bg-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setPracticeMode('listening')}
                className={`px-2 py-1 rounded-md font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                  practiceMode === 'listening' ? 'bg-purple-600 text-white' : 'text-purple-200'
                }`}
              >
                <Headphones className="w-3 h-3" />
                <span>聞き流し</span>
              </button>
              <button
                type="button"
                onClick={() => setPracticeMode('shadowing')}
                className={`px-2 py-1 rounded-md font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                  practiceMode === 'shadowing' ? 'bg-amber-600 text-white' : 'text-purple-200'
                }`}
              >
                <Mic className="w-3 h-3" />
                <span>シャドーイング</span>
              </button>
            </div>

            <div className="inline-flex rounded-lg bg-white/10 p-0.5">
              {(
                [
                  { id: 'en_only', label: '英のみ' },
                  { id: 'en_jp', label: '英→日' },
                  { id: 'jp_en', label: '日→英' },
                ] as const
              ).map(seq => (
                <button
                  key={seq.id}
                  type="button"
                  onClick={() => setSequenceMode(seq.id)}
                  className={`px-2 py-1 rounded-md font-bold cursor-pointer transition whitespace-nowrap ${
                    sequenceMode === seq.id ? 'bg-purple-600 text-white' : 'text-purple-200'
                  }`}
                >
                  {seq.label}
                </button>
              ))}
            </div>
          </div>

          {/* Speed + Repeat + Loop + Optional Example */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="inline-flex items-center gap-1">
              <Volume2 className="w-3 h-3 text-purple-300 shrink-0" />
              {PRESET_KEYS.map(preset => {
                const rate = SPEECH_SPEED_RATES[preset];
                const active = Math.abs(speed - rate) < 0.05;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setSpeed(rate);
                      setSpeechSpeedPreset(preset);
                    }}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer transition whitespace-nowrap ${
                      active
                        ? preset === 'slow'
                          ? 'bg-sky-600 text-white'
                          : preset === 'fast'
                          ? 'bg-amber-600 text-white'
                          : 'bg-purple-600 text-white'
                        : 'bg-white/10 text-purple-200 hover:bg-white/20'
                    }`}
                  >
                    {SPEECH_SPEED_LABELS[preset]}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRepeatCount(r => (r === 1 ? 2 : r === 2 ? 3 : 1))}
                className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 font-mono font-bold text-purple-100 cursor-pointer whitespace-nowrap"
                title="各項目のリピート回数"
              >
                {repeatCount}回
              </button>

              {showExampleToggle && (
                <button
                  type="button"
                  onClick={() => setIncludeExample(v => !v)}
                  className={`px-2 py-0.5 rounded font-bold cursor-pointer whitespace-nowrap ${
                    includeExample ? 'bg-purple-600 text-white' : 'bg-white/10 text-purple-200'
                  }`}
                >
                  +例文
                </button>
              )}

              <button
                type="button"
                onClick={() => setLoopAll(v => !v)}
                className={`p-1 rounded cursor-pointer ${
                  loopAll ? 'bg-purple-600 text-white' : 'bg-white/10 text-purple-200'
                }`}
                title="リスト全体をループ"
                aria-label="ループ再生"
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
