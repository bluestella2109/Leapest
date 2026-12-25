import React, { useEffect, useState } from 'react';
import { Gauge, Volume2 } from 'lucide-react';
import {
  SPEECH_RATE_PRESETS,
  SPEECH_RATE_CHANGED_EVENT,
  getGlobalSpeechRate,
  setGlobalSpeechRate,
  speakWord,
} from '../utils/audio';

export function useGlobalSpeechRate(): [number, (rate: number) => void] {
  const [rate, setRate] = useState<number>(() => getGlobalSpeechRate());

  useEffect(() => {
    const sync = (e?: Event) => {
      const custom = e as CustomEvent<number> | undefined;
      if (typeof custom?.detail === 'number') {
        setRate(custom.detail);
      } else {
        setRate(getGlobalSpeechRate());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'leapest_speech_rate_v1') sync();
    };
    window.addEventListener(SPEECH_RATE_CHANGED_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SPEECH_RATE_CHANGED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updateRate = (next: number) => {
    const clamped = setGlobalSpeechRate(next);
    setRate(clamped);
  };

  return [rate, updateRate];
}

interface SpeechRateControlProps {
  /** 'compact' shows a small select chip; 'pills' shows preset buttons; 'full' shows slider + presets + preview */
  variant?: 'compact' | 'pills' | 'full';
  className?: string;
  label?: string;
  showTestButton?: boolean;
}

export const SpeechRateControl: React.FC<SpeechRateControlProps> = ({
  variant = 'compact',
  className = '',
  label = '音声速度',
  showTestButton = false,
}) => {
  const [rate, setRate] = useGlobalSpeechRate();

  const formatRate = (value: number) =>
    Number.isInteger(value) ? `${value.toFixed(1)}x` : `${value}x`;

  if (variant === 'compact') {
    return (
      <label
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-purple-200/65 dark:border-purple-400/20 bg-white dark:bg-[#261F47] text-[#4B386B] dark:text-purple-200 text-[11px] font-bold whitespace-nowrap shrink-0 hover:border-purple-400 transition ${className}`}
        title="全機能のリスニング・発音速度"
        onClick={e => e.stopPropagation()}
      >
        <Gauge className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0" />
        <span className="sr-only">{label}</span>
        <select
          aria-label="リスニング速度"
          value={String(rate)}
          onChange={e => setRate(parseFloat(e.target.value))}
          className="bg-transparent outline-none font-mono font-extrabold text-[11px] text-[#1E1638] dark:text-white cursor-pointer pr-0.5"
        >
          {SPEECH_RATE_PRESETS.map(p => (
            <option
              key={p}
              value={String(p)}
              className="bg-white dark:bg-[#211A40] text-[#1E1638] dark:text-white"
            >
              {formatRate(p)}
            </option>
          ))}
        </select>
      </label>
    );
  }

  if (variant === 'pills') {
    return (
      <div
        className={`inline-flex items-center gap-1 flex-wrap ${className}`}
        onClick={e => e.stopPropagation()}
        role="group"
        aria-label={label}
      >
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#645785] dark:text-purple-300 mr-0.5 whitespace-nowrap">
          <Gauge className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </span>
        {SPEECH_RATE_PRESETS.map(p => {
          const active = Math.abs(rate - p) < 0.01;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setRate(p)}
              className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-extrabold tabular-nums transition cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                  : 'bg-white dark:bg-[#261F47] border-purple-200/65 dark:border-purple-400/18 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
              }`}
            >
              {formatRate(p)}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1E1638] dark:text-white">
          <Gauge className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
          <span>{label}（全機能共通）</span>
        </div>
        <span className="font-mono text-sm font-black text-purple-700 dark:text-purple-300 tabular-nums">
          {formatRate(rate)}
        </span>
      </div>

      <input
        type="range"
        min="0.5"
        max="1.75"
        step="0.05"
        value={rate}
        onChange={e => setRate(parseFloat(e.target.value))}
        className="w-full h-2 bg-purple-200 dark:bg-purple-900 rounded-lg appearance-none cursor-pointer accent-purple-500"
      />

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {SPEECH_RATE_PRESETS.map(p => {
            const active = Math.abs(rate - p) < 0.01;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setRate(p)}
                className={`px-2.5 py-1 rounded-xl border text-xs font-mono font-bold tabular-nums transition cursor-pointer ${
                  active
                    ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                    : 'bg-white dark:bg-[#1F183B] border-purple-200/65 dark:border-purple-400/18 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                }`}
              >
                {formatRate(p)}
              </button>
            );
          })}
        </div>
        {showTestButton && (
          <button
            type="button"
            onClick={() => speakWord('Practice listening at your own pace.')}
            className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1F183B] text-purple-700 dark:text-purple-200 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>試聴</span>
          </button>
        )}
      </div>
    </div>
  );
};
