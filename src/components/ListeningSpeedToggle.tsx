import React, { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import {
  SpeechSpeedPreset,
  SPEECH_SPEED_LABELS,
  getSpeechSpeedPreset,
  setSpeechSpeedPreset,
  subscribeSpeechSpeed,
} from '../utils/audio';

const SPEED_OPTIONS: SpeechSpeedPreset[] = ['slow', 'normal', 'fast'];

export function useSpeechSpeed(): [SpeechSpeedPreset, (next: SpeechSpeedPreset) => void] {
  const [preset, setPreset] = useState<SpeechSpeedPreset>(() => getSpeechSpeedPreset());
  useEffect(() => subscribeSpeechSpeed(setPreset), []);
  return [preset, setSpeechSpeedPreset];
}

interface ListeningSpeedToggleProps {
  compact?: boolean;
  includeNormal?: boolean;
  className?: string;
}

/**
 * Global listening speed switcher synchronized across every audio/TTS feature in the app.
 */
export const ListeningSpeedToggle: React.FC<ListeningSpeedToggleProps> = ({
  compact = false,
  includeNormal = true,
  className = '',
}) => {
  const [speed, setSpeed] = useSpeechSpeed();
  const options = includeNormal ? SPEED_OPTIONS : (['slow', 'fast'] as SpeechSpeedPreset[]);

  return (
    <div
      className={`inline-flex items-center rounded-xl border border-[#C9A45C]/45 dark:border-purple-700/60 bg-white/90 dark:bg-[#1E1533]/90 p-0.5 shadow-xs ${className}`}
      role="group"
      aria-label="リスニング再生速度"
    >
      {!compact && (
        <span className="hidden sm:inline-flex items-center gap-1 pl-2 pr-1 text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300 select-none whitespace-nowrap">
          <Gauge className="w-3 h-3" />
          <span>速度</span>
        </span>
      )}
      {options.map(opt => {
        const active = speed === opt;
        return (
          <button
            key={opt}
            type="button"
            onClick={() => setSpeed(opt)}
            aria-pressed={active}
            className={`${
              compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[11px]'
            } rounded-lg font-extrabold transition cursor-pointer whitespace-nowrap ${
              active
                ? opt === 'slow'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : opt === 'fast'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-purple-600 text-white shadow-xs'
                : 'text-[#5D4B7A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44]'
            }`}
          >
            {SPEECH_SPEED_LABELS[opt]}
          </button>
        );
      })}
    </div>
  );
};
