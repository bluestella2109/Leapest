import { TimerCustomPreset, SavedTimerSnapshot } from '../types';

const TIMER_PRESETS_STORAGE_KEY = 'leapest_timer_custom_presets_v1';
const TIMER_RESUME_STORAGE_KEY = 'leapest_timer_resume_v1';

/**
 * Formats a duration in seconds to 1/100 second string "SS.ss"
 * e.g., 7.456 -> "07.45"
 */
export function formatWordTimer(seconds: number): { whole: string; hundredths: string; full: string } {
  const safeSec = Math.max(0, seconds);
  const wholeSec = Math.floor(safeSec);
  const hundredthsVal = Math.floor((safeSec - wholeSec) * 100);

  const whole = wholeSec < 10 ? `0${wholeSec}` : `${wholeSec}`;
  const hundredths = hundredthsVal < 10 ? `0${hundredthsVal}` : `${hundredthsVal}`;

  return {
    whole,
    hundredths,
    full: `${whole}.${hundredths}`,
  };
}

/**
 * Formats total elapsed time in seconds to "MM:SS.ss" or "HH:MM:SS.ss"
 * e.g., 125.42 -> "02:05.42"
 */
export function formatTotalTime(seconds: number): string {
  const safeSec = Math.max(0, seconds);
  const hours = Math.floor(safeSec / 3600);
  const minutes = Math.floor((safeSec % 3600) / 60);
  const secs = Math.floor(safeSec % 60);
  const hundredths = Math.floor((safeSec - Math.floor(safeSec)) * 100);

  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(secs)}.${pad(hundredths)}`;
  }
  return `${pad(minutes)}:${pad(secs)}.${pad(hundredths)}`;
}

export function getTimerCustomPresets(): TimerCustomPreset[] {
  try {
    const raw = localStorage.getItem(TIMER_PRESETS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          p =>
            p &&
            typeof p.id === 'string' &&
            typeof p.name === 'string' &&
            typeof p.intervalSeconds === 'number' &&
            typeof p.cooldownSeconds === 'number'
        );
      }
    }
  } catch {}
  return [];
}

export function saveTimerCustomPreset(
  name: string,
  intervalSeconds: number,
  cooldownSeconds: number
): TimerCustomPreset[] {
  const existing = getTimerCustomPresets();
  const cleanName =
    name.trim() || `${intervalSeconds.toFixed(1)}秒 / 間隔${cooldownSeconds.toFixed(1)}秒`;
  const newPreset: TimerCustomPreset = {
    id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName.slice(0, 24),
    intervalSeconds,
    cooldownSeconds,
    createdAt: Date.now(),
  };
  const next = [newPreset, ...existing].slice(0, 12);
  try {
    localStorage.setItem(TIMER_PRESETS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function deleteTimerCustomPreset(id: string): TimerCustomPreset[] {
  const next = getTimerCustomPresets().filter(p => p.id !== id);
  try {
    localStorage.setItem(TIMER_PRESETS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function getSavedTimerSnapshot(): SavedTimerSnapshot | null {
  try {
    const raw = localStorage.getItem(TIMER_RESUME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedTimerSnapshot;
    if (
      parsed &&
      Array.isArray(parsed.wordIds) &&
      parsed.wordIds.length > 0 &&
      typeof parsed.currentIndex === 'number' &&
      parsed.currentIndex >= 0 &&
      parsed.currentIndex < parsed.wordIds.length &&
      parsed.settings
    ) {
      return parsed;
    }
  } catch {}
  return null;
}

export function persistSavedTimerSnapshot(snapshot: SavedTimerSnapshot): void {
  try {
    localStorage.setItem(TIMER_RESUME_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {}
}

export function clearSavedTimerSnapshot(): void {
  try {
    localStorage.removeItem(TIMER_RESUME_STORAGE_KEY);
  } catch {}
}

