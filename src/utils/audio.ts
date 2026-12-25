import { SoundType } from '../types';
import { stripWordMarkup } from './wordFormat';

export type SpeechSpeedPreset = 'slow' | 'normal' | 'fast';

export const SPEECH_SPEED_RATES: Record<SpeechSpeedPreset, number> = {
  slow: 0.68,
  normal: 1.0,
  fast: 1.32,
};

export const SPEECH_SPEED_LABELS: Record<SpeechSpeedPreset, string> = {
  slow: 'スロー',
  normal: '標準',
  fast: 'ファスト',
};

const SPEECH_SPEED_KEY = 'leapest_speech_speed_v1';
const speechSpeedListeners = new Set<(preset: SpeechSpeedPreset) => void>();

export function getSpeechSpeedPreset(): SpeechSpeedPreset {
  if (typeof window === 'undefined') return 'normal';
  try {
    const raw = window.localStorage.getItem(SPEECH_SPEED_KEY);
    if (raw === 'slow' || raw === 'normal' || raw === 'fast') return raw;
  } catch {}
  return 'normal';
}

export function getSpeechSpeedRate(): number {
  return SPEECH_SPEED_RATES[getSpeechSpeedPreset()];
}

export function setSpeechSpeedPreset(preset: SpeechSpeedPreset): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SPEECH_SPEED_KEY, preset);
    } catch {}
  }
  for (const listener of speechSpeedListeners) {
    listener(preset);
  }
}

export function subscribeSpeechSpeed(listener: (preset: SpeechSpeedPreset) => void): () => void {
  speechSpeedListeners.add(listener);
  return () => {
    speechSpeedListeners.delete(listener);
  };
}

export const SPEECH_RATE_PRESETS = [0.68, 0.85, 1.0, 1.15, 1.32, 1.5] as const;
export const SPEECH_RATE_CHANGED_EVENT = 'leapest-speech-rate-changed';
const SPEECH_RATE_KEY = 'leapest_speech_rate_v1';

export function getGlobalSpeechRate(): number {
  if (typeof window === 'undefined') return getSpeechSpeedRate();
  try {
    const raw = window.localStorage.getItem(SPEECH_RATE_KEY);
    if (raw) {
      const parsed = parseFloat(raw);
      if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 1.75) {
        return parsed;
      }
    }
  } catch {}
  return getSpeechSpeedRate();
}

export function setGlobalSpeechRate(rate: number): number {
  const clamped = Math.max(0.5, Math.min(1.75, Math.round(rate * 100) / 100));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SPEECH_RATE_KEY, String(clamped));
    } catch {}
    window.dispatchEvent(new CustomEvent<number>(SPEECH_RATE_CHANGED_EVENT, { detail: clamped }));
  }
  const nearestPreset: SpeechSpeedPreset =
    clamped <= 0.8 ? 'slow' : clamped >= 1.2 ? 'fast' : 'normal';
  setSpeechSpeedPreset(nearestPreset);
  return clamped;
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  } catch (e) {
    console.warn('AudioContext not available:', e);
    return null;
  }
}

/**
 * Play a synthesized chime / tone when the word timer completes
 */
export function playAlertSound(type: SoundType = 'chime', volume: number = 0.8) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now);
  masterGain.connect(ctx.destination);

  switch (type) {
    case 'chime': {
      const notes = [
        { freq: 783.99, delay: 0, duration: 0.35 },
        { freq: 1046.5, delay: 0.1, duration: 0.55 },
      ];
      notes.forEach(({ freq, delay, duration }) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);

        noteGain.gain.setValueAtTime(0, now + delay);
        noteGain.gain.linearRampToValueAtTime(0.3, now + delay + 0.02);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);

        osc.connect(noteGain);
        noteGain.connect(masterGain);
        osc.start(now + delay);
        osc.stop(now + delay + duration);
      });
      break;
    }

    case 'marimba': {
      const notes = [659.25, 830.61, 987.77];
      notes.forEach((freq, idx) => {
        const delay = idx * 0.04;
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + delay);

        noteGain.gain.setValueAtTime(0.4, now + delay);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.28);

        osc.connect(noteGain);
        noteGain.connect(masterGain);
        osc.start(now + delay);
        osc.stop(now + delay + 0.3);
      });
      break;
    }

    case 'bell': {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(1174.66, now);
      osc2.frequency.setValueAtTime(2349.32, now);

      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(masterGain);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.7);
      osc2.stop(now + 0.7);
      break;
    }

    case 'beep': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.12);
      break;
    }

    case 'ping': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1318.51, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);

      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
      break;
    }

    case 'whistle': {
      const freq1 = 2520;
      const freq2 = 2880;
      const duration = 0.35;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(28, now);
      lfoGain.gain.setValueAtTime(110, now);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const whistleGain = ctx.createGain();

      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq1, now);
      osc2.frequency.setValueAtTime(freq2, now);

      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);
      lfoGain.connect(osc2.frequency);

      whistleGain.gain.setValueAtTime(0.001, now);
      whistleGain.gain.linearRampToValueAtTime(0.42, now + 0.018);
      whistleGain.gain.setValueAtTime(0.42, now + duration - 0.06);
      whistleGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc1.connect(whistleGain);
      osc2.connect(whistleGain);
      whistleGain.connect(masterGain);

      lfo.start(now);
      osc1.start(now);
      osc2.start(now);

      lfo.stop(now + duration);
      osc1.stop(now + duration);
      osc2.stop(now + duration);
      break;
    }
  }
}

/**
 * Play crisp quiz feedback sounds (correct, wrong, complete)
 */
export function playQuizSound(kind: 'correct' | 'wrong' | 'fanfare', volume: number = 0.65) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now);
  master.connect(ctx.destination);

  if (kind === 'correct') {
    [
      { freq: 880, delay: 0, dur: 0.14 },
      { freq: 1174.66, delay: 0.08, dur: 0.28 },
    ].forEach(({ freq, delay, dur }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      g.gain.setValueAtTime(0.28, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(now + delay);
      osc.stop(now + delay + dur);
    });
  } else if (kind === 'wrong') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.linearRampToValueAtTime(160, now + 0.22);
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.25);
  } else {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const delay = idx * 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);
      g.gain.setValueAtTime(0.28, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.45);
      osc.connect(g);
      g.connect(master);
      osc.start(now + delay);
      osc.stop(now + delay + 0.46);
    });
  }
}

/**
 * Text-to-speech pronunciation for English word or example sentence
 */
export function speakWord(
  text: string,
  onEnd?: () => void,
  options?: { rate?: number; cancelPrevious?: boolean }
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  try {
    if (options?.cancelPrevious !== false) {
      window.speechSynthesis.cancel();
    }
    const cleanWord = stripWordMarkup(text)
      .replace(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g, '')
      .replace(/(?:感情を表す)?(?:過去分詞|現在分詞|比較級|最上級|形容詞|名詞|動詞|副詞|金額|時間|人|前置詞句|数詞|原形)/g, ' ')
      .replace(/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]+/g, ' ')
      .replace(/[～〜~…・《》+]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanWord) {
      onEnd?.();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(cleanWord);
    utterance.lang = 'en-US';
    const baseRate = cleanWord.includes(' ') ? 0.92 : 0.95;
    const rateMult = options?.rate ?? getSpeechSpeedRate();
    utterance.rate = Math.max(0.5, Math.min(1.6, baseRate * rateMult));
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const enVoice = voices.find(
      v =>
        v.lang.startsWith('en') &&
        (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha'))
    );
    if (enVoice) {
      utterance.voice = enVoice;
    }

    if (onEnd) {
      let called = false;
      const done = () => {
        if (!called) {
          called = true;
          onEnd();
        }
      };
      utterance.onend = done;
      utterance.onerror = done;
    }

    window.speechSynthesis.speak(utterance);
  } catch (e) {
    console.warn('SpeechSynthesis error:', e);
    onEnd?.();
  }
}

/**
 * Stop any currently active Text-to-Speech playback
 */
export function stopSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
}

/**
 * Text-to-speech pronunciation for Japanese meaning text
 */
export function speakJapanese(
  text: string,
  onEnd?: () => void,
  cancelPrevious = true,
  rate?: number
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  try {
    if (cancelPrevious) {
      window.speechSynthesis.cancel();
    }
    const cleanText = stripWordMarkup(text)
      .replace(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g, '、')
      .replace(/\[[^\]]+\]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/^、+/, '')
      .trim();

    if (!cleanText) {
      onEnd?.();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'ja-JP';
    const effectiveRate = rate ?? getSpeechSpeedRate();
    utterance.rate = Math.max(0.6, Math.min(1.6, effectiveRate));
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const jaVoice =
      voices.find(
        v =>
          v.lang.startsWith('ja') &&
          (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Kyoko') || v.name.includes('O-Ren'))
      ) || voices.find(v => v.lang.startsWith('ja'));
    if (jaVoice) {
      utterance.voice = jaVoice;
    }

    if (onEnd) {
      let called = false;
      const done = () => {
        if (!called) {
          called = true;
          onEnd();
        }
      };
      utterance.onend = done;
      utterance.onerror = done;
    }

    window.speechSynthesis.speak(utterance);
  } catch (e) {
    console.warn('Japanese SpeechSynthesis error:', e);
    onEnd?.();
  }
}

/**
 * Computes natural shadowing pause duration (ms) proportional to English length and speed rate.
 */
export function estimateShadowingPauseMs(englishText: string, rate = 1.0): number {
  const words = stripWordMarkup(englishText)
    .split(/\s+/)
    .filter(Boolean).length;
  const baseMs = words <= 2 ? 1700 : 1200 + words * 420;
  return Math.min(7000, Math.max(1400, Math.round(baseMs / Math.max(0.65, rate))));
}

/**
 * Play authentic smooth slide sound effect for red sheet reveal / cover
 */
export function playRedSheetSlideSound(isRevealing: boolean, volume = 0.5) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now);
  master.connect(ctx.destination);

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = isRevealing ? 'sine' : 'triangle';
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(isRevealing ? 420 : 320, now);
  filter.frequency.exponentialRampToValueAtTime(isRevealing ? 780 : 220, now + 0.16);

  osc.frequency.setValueAtTime(isRevealing ? 340 : 520, now);
  osc.frequency.exponentialRampToValueAtTime(isRevealing ? 640 : 260, now + 0.17);

  gain.gain.setValueAtTime(0.01, now);
  gain.gain.linearRampToValueAtTime(0.22, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(master);

  osc.start(now);
  osc.stop(now + 0.19);
}

/**
 * Play mode switcher sound effect
 */
export function playSheetModeSound(volume = 0.4) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now);
  master.connect(ctx.destination);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(587.33, now); // D5
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.08); // A5

  gain.gain.setValueAtTime(0.01, now);
  gain.gain.linearRampToValueAtTime(0.2, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  osc.connect(gain);
  gain.connect(master);

  osc.start(now);
  osc.stop(now + 0.13);
}

