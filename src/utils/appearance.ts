import {
  AppAppearanceSettings,
  AppStyleMood,
  AppAccentColor,
  AppFontFamily,
  AppFontScale,
} from '../types';

const APPEARANCE_STORAGE_KEY = 'leapest_appearance_settings_v1';

export const DEFAULT_APPEARANCE: AppAppearanceSettings = {
  styleMood: 'standard',
  accentColor: 'purple',
  fontFamily: 'gothic',
  fontScale: 'md',
};

export const STYLE_MOOD_PRESETS: Array<{
  id: AppStyleMood;
  label: string;
  desc: string;
  suggestedAccent: AppAccentColor;
  suggestedFont: AppFontFamily;
}> = [
  {
    id: 'standard',
    label: 'スタンダード',
    desc: '澄んだラベンダー基調のバランス良い学習空間',
    suggestedAccent: 'purple',
    suggestedFont: 'gothic',
  },
  {
    id: 'cool',
    label: 'クール',
    desc: 'シャープな輪郭と爽快なブルー系コントラスト',
    suggestedAccent: 'blue',
    suggestedFont: 'gothic',
  },
  {
    id: 'cute',
    label: '可愛い',
    desc: '丸みのあるカードとやさしいローズ系トーン',
    suggestedAccent: 'pink',
    suggestedFont: 'rounded',
  },
  {
    id: 'stylish',
    label: 'おしゃれ',
    desc: '品のあるゴールドの縁取りと洗練された明朝風',
    suggestedAccent: 'amber',
    suggestedFont: 'serif',
  },
];

export const ACCENT_COLOR_PRESETS: Array<{
  id: AppAccentColor;
  label: string;
  swatchHex: string;
}> = [
  { id: 'purple', label: 'パープル', swatchHex: '#7C3AED' },
  { id: 'blue', label: 'ブルー', swatchHex: '#2563EB' },
  { id: 'pink', label: 'ピンク', swatchHex: '#DB2777' },
  { id: 'emerald', label: 'グリーン', swatchHex: '#059669' },
  { id: 'amber', label: 'ゴールド', swatchHex: '#B45309' },
];

export const FONT_FAMILY_PRESETS: Array<{
  id: AppFontFamily;
  label: string;
  sample: string;
}> = [
  { id: 'gothic', label: '標準 (Inter × Noto Sans JP)', sample: '英語 Inter・日本語 Noto Sans JP に統一' },
  { id: 'rounded', label: '標準ゴシック', sample: '英語 Inter・日本語 Noto Sans JP で統一表示' },
  { id: 'serif', label: 'すっきり表示', sample: '英語 Inter・日本語 Noto Sans JP で統一表示' },
];

export const FONT_SCALE_PRESETS: Array<{
  id: AppFontScale;
  label: string;
  px: string;
}> = [
  { id: 'sm', label: '小', px: '14.5px' },
  { id: 'md', label: '標準', px: '16px' },
  { id: 'lg', label: '大', px: '17.5px' },
];

export function getStoredAppearance(): AppAppearanceSettings {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        styleMood:
          parsed.styleMood === 'cool' ||
          parsed.styleMood === 'cute' ||
          parsed.styleMood === 'stylish'
            ? parsed.styleMood
            : 'standard',
        accentColor:
          parsed.accentColor === 'blue' ||
          parsed.accentColor === 'pink' ||
          parsed.accentColor === 'emerald' ||
          parsed.accentColor === 'amber'
            ? parsed.accentColor
            : 'purple',
        fontFamily:
          parsed.fontFamily === 'rounded' || parsed.fontFamily === 'serif'
            ? parsed.fontFamily
            : 'gothic',
        fontScale:
          parsed.fontScale === 'sm' || parsed.fontScale === 'lg' ? parsed.fontScale : 'md',
      };
    }
  } catch (e) {
    console.warn('Failed to load appearance settings', e);
  }
  return DEFAULT_APPEARANCE;
}

export function saveAppearance(settings: AppAppearanceSettings): void {
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(settings));
  } catch (e) {
    console.warn('Failed to save appearance settings', e);
  }
}

export function applyAppearanceToDocument(settings: AppAppearanceSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.style = settings.styleMood;
  root.dataset.accent = settings.accentColor;
  root.dataset.font = settings.fontFamily;
  const px =
    settings.fontScale === 'sm'
      ? '14.5px'
      : settings.fontScale === 'lg'
      ? '17.5px'
      : '16px';
  root.style.fontSize = px;
}
