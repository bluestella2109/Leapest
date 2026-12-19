export type StudyDataset = 'words' | 'idioms' | 'syntax';

export interface WordItem {
  id: number;
  word: string;
  meaning: string;
  phonetic?: string;
  example?: string;
  exampleJp?: string;
  isCustomEdited?: boolean;
  rawCsvLine?: string;
}

export interface GrammarSentenceItem {
  id: number;
  exampleEn: string;
  meaningJp: string;
  syntax?: string;
  note?: string;
  rawCsvLine?: string;
}

export type GrammarStatus = 'unmemorized' | 'vague' | 'mastered';

export type SoundType = 'chime' | 'bell' | 'marimba' | 'beep' | 'ping' | 'whistle';

export type ThemeMode = 'light' | 'dark';

/**
 * 'word_and_timer': 英単語・意味・タイマーを表示
 * 'timer_only': タイマーと単語番号（No.○○）のみを表示（紙の単語帳用）
 */
export type ScreenDisplayMode = 'word_and_timer' | 'timer_only';

/**
 * 意味の表示タイミング:
 * 'immediate': 最初から表示 (0秒)
 * 'after_delay': 単語表示から指定秒数後に表示 (思い出す練習用)
 * 'last_seconds': タイムアップ直前の指定秒数で表示 (答え合わせ)
 * 'manual': タップまたはキー操作で手動オープン
 */
export type MeaningTimingMode = 'immediate' | 'after_delay' | 'last_seconds' | 'manual';

export type WordbookViewMode = 'detailed' | 'standard' | 'list';

export type WordStatus = 'unmemorized' | 'vague' | 'mastered';

export type WordPriority = 'none' | 'low' | 'medium' | 'high';

export type AppStyleMood = 'standard' | 'cool' | 'cute' | 'stylish';
export type AppAccentColor = 'purple' | 'blue' | 'pink' | 'emerald' | 'amber';
export type AppFontFamily = 'gothic' | 'rounded' | 'serif';
export type AppFontScale = 'sm' | 'md' | 'lg';

export interface AppAppearanceSettings {
  styleMood: AppStyleMood;
  accentColor: AppAccentColor;
  fontFamily: AppFontFamily;
  fontScale: AppFontScale;
}

export type StudyDirection = 'en_to_jp' | 'jp_to_en';

export type JpSpeechMode = 'off' | 'auto' | 'manual';

export type QuizDifficulty = 'easy' | 'normal' | 'hard';

export type TimerFontScale = 'compact' | 'standard' | 'large';
export type TimerClockStyle = 'digital' | 'minimal' | 'hidden';

export interface TimerDisplayPrefs {
  fontScale: TimerFontScale;
  clockStyle: TimerClockStyle;
  showPhonetic: boolean;
  showMemoryTip: boolean;
  showWordStats: boolean;
  showProgressBar: boolean;
}

export const DEFAULT_TIMER_DISPLAY_PREFS: TimerDisplayPrefs = {
  fontScale: 'standard',
  clockStyle: 'digital',
  showPhonetic: true,
  showMemoryTip: true,
  showWordStats: true,
  showProgressBar: true,
};

export interface CustomWordList {
  id: string;
  name: string;
  wordIds: number[];
  createdAt: number;
  updatedAt: number;
}

export interface ExamGoal {
  id: string;
  title: string;
  targetDate: string; // YYYY-MM-DD
}

export interface TimerSettings {
  /** 学習対象データセット: 英単語 ('words') or 英熟語 ('idioms') or 構文 ('syntax') */
  dataset?: StudyDataset;
  /** 1単語あたりの秒数 (5 - 20秒、管理者解除時は0.5 - 60秒) */
  intervalSeconds: number;
  /** 単語切り替えクールタイム (1.0秒) */
  cooldownSeconds: number;
  /** 開始単語番号 (1 - 2300) */
  rangeStart: number;
  /** 終了単語番号 (1 - 2300) */
  rangeEnd: number;
  /** 表示モード: 単語＋タイマー or タイマーのみ（番号のみ） */
  displayMode: ScreenDisplayMode;
  /** 学習方向: 英→日 / 日→英 */
  studyDirection?: StudyDirection;
  /** テーマ: light (ウォームライト) / dark (エスプレッソダーク) */
  theme?: ThemeMode;
  /** タイムアップ時アラート音 */
  soundEnabled: boolean;
  /** サウンド種類 */
  soundType: SoundType;
  /** 音量 (0.0 - 1.0) */
  soundVolume: number;
  /** 英語ネイティブ音声読み上げ */
  speechEnabled: boolean;
  /** 日本語音声読み上げモード (off / auto / manual) */
  jpSpeechMode?: JpSpeechMode;
  /** 単語表示時に日本語訳も表示するか */
  showMeaning: boolean;
  /** タイマー中に例文を表示するか */
  showExamples?: boolean;
  /** 意味を表示するタイミングモード */
  meaningTimingMode: MeaningTimingMode;
  /** 意味表示の遅延秒数または残り秒数 (デフォルト: 2秒) */
  meaningDelaySeconds: number;
  /** シャッフル再生 */
  shuffle: boolean;
  /** ループ再生 */
  loop: boolean;
  /** 未暗記の単語のみ出題・再生 */
  onlyUnmemorized?: boolean;
  /** 苦手単語のみ自動抽出して出題・再生 */
  weakWordsOnly?: boolean;
  /** 指定したマイリストのみ再生する場合のID */
  customListId?: string;
  /** タイマー画面の見た目カスタマイズ */
  displayPrefs?: TimerDisplayPrefs;
  /** アルファベット舞い落ちる演出の有効/無効 */
  fallingAlphabetEnabled?: boolean;
  /** 自作CSVのテキスト（任意） */
  customCsvText?: string;
  customCsvName?: string;
  /** [管理者設定] お知らせバナー */
  systemNotice?: string;
  /** [管理者設定] タイマー倍速チート (1, 2, 3, 5, 10) */
  speedMultiplier?: number;
  /** [管理者設定] タイマー時間制限解除 (0.5秒〜60秒) */
  unrestrictedTimeRange?: boolean;
}

export type TimerPhase = 'idle' | 'word' | 'cooldown' | 'paused' | 'finished';

/** 1回ごとの学習セッション記録 */
export interface LearningSessionRecord {
  id: string;
  timestamp: number;
  dateFormatted: string;
  dateKey: string; // YYYY-MM-DD
  durationSeconds: number;
  wordsCount: number;
  rangeStart: number;
  rangeEnd: number;
  displayMode: ScreenDisplayMode;
  completed: boolean;
}

/** ユーザーの学習プロファイル（累計データ・経験値・連続日数） */
export interface UserLearningProfile {
  userId: string;
  totalStudySeconds: number;
  todayStudySeconds: number;
  totalWordsLearned: number;
  streakDays: number;
  quizBestScore?: number;
  xp?: number;
  dailyGoalWords?: number;
  lastActiveTimestamp: number;
  lastStudyDate: string; // YYYY-MM-DD
}

/** LEAP パート定義（Part 1: 1〜400, Part 2: 401〜1000, Part 3: 1001〜1400, Part 4: 1401〜2000, +α: 2001〜2300） */
export interface LeapPartDefinition {
  id: 'part1' | 'part2' | 'part3' | 'part4' | 'plusAlpha';
  name: string;
  shortName: string;
  start: number;
  end: number;
  description?: string;
}

export const LEAP_PARTS: LeapPartDefinition[] = [
  { id: 'part1', name: 'Part 1 (1〜400)', shortName: 'Part 1', start: 1, end: 400, description: 'Core Foundation' },
  { id: 'part2', name: 'Part 2 (401〜1000)', shortName: 'Part 2', start: 401, end: 1000, description: 'Standard Fluency' },
  { id: 'part3', name: 'Part 3 (1001〜1400)', shortName: 'Part 3', start: 1001, end: 1400, description: 'Advanced Academic' },
  { id: 'part4', name: 'Part 4 (1401〜2000)', shortName: 'Part 4', start: 1401, end: 2000, description: 'Mastery Tier' },
  { id: 'plusAlpha', name: '+α (2001〜2300)', shortName: '+α', start: 2001, end: 2300, description: 'Bonus & Derivatives' },
];

export function getLeapPart(id: number): LeapPartDefinition | undefined {
  return LEAP_PARTS.find(p => id >= p.start && id <= p.end);
}

/** 英熟語セクション定義（全875熟語を9セクションに分類） */
export interface IdiomPartDefinition {
  id: 'sec1' | 'sec2' | 'sec3' | 'sec4' | 'sec5' | 'sec6' | 'sec7' | 'sec8' | 'sec9' | 'sec10';
  name: string;
  shortName: string;
  start: number;
  end: number;
  description?: string;
}

export const IDIOM_PARTS: IdiomPartDefinition[] = [
  { id: 'sec1', name: 'Section 1 (1〜100)', shortName: 'Sec 1', start: 1, end: 100, description: 'Core Idioms' },
  { id: 'sec2', name: 'Section 2 (101〜200)', shortName: 'Sec 2', start: 101, end: 200, description: 'Standard Phrases' },
  { id: 'sec3', name: 'Section 3 (201〜300)', shortName: 'Sec 3', start: 201, end: 300, description: 'Exam Essentials' },
  { id: 'sec4', name: 'Section 4 (301〜400)', shortName: 'Sec 4', start: 301, end: 400, description: 'High-Frequency' },
  { id: 'sec5', name: 'Section 5 (401〜500)', shortName: 'Sec 5', start: 401, end: 500, description: 'Applied Verbs' },
  { id: 'sec6', name: 'Section 6 (501〜600)', shortName: 'Sec 6', start: 501, end: 600, description: 'Reading Power' },
  { id: 'sec7', name: 'Section 7 (601〜700)', shortName: 'Sec 7', start: 601, end: 700, description: 'Preposition Mastery' },
  { id: 'sec8', name: 'Section 8 (701〜800)', shortName: 'Sec 8', start: 701, end: 800, description: 'Advanced Nuance' },
  { id: 'sec9', name: 'Section 9 (801〜875)', shortName: 'Sec 9', start: 801, end: 875, description: 'Final Challenge' },
];

export function getIdiomPart(id: number): IdiomPartDefinition | undefined {
  if (id > 875) {
    return {
      id: 'sec10',
      name: 'Section +α (876〜)',
      shortName: '+α',
      start: 876,
      end: Math.max(950, id),
      description: 'Added Idioms',
    };
  }
  return IDIOM_PARTS.find(p => id >= p.start && id <= p.end);
}

/** 構文セクション定義（全209構文を4セクションに分類） */
export interface SyntaxPartDefinition {
  id: 'syn1' | 'syn2' | 'syn3' | 'syn4' | 'syn5';
  name: string;
  shortName: string;
  start: number;
  end: number;
  description?: string;
}

export const SYNTAX_PARTS: SyntaxPartDefinition[] = [
  { id: 'syn1', name: 'Section 1 (1〜50)', shortName: 'Sec 1', start: 1, end: 50, description: 'Core Patterns 1' },
  { id: 'syn2', name: 'Section 2 (51〜100)', shortName: 'Sec 2', start: 51, end: 100, description: 'Core Patterns 2' },
  { id: 'syn3', name: 'Section 3 (101〜150)', shortName: 'Sec 3', start: 101, end: 150, description: 'Exam Essentials' },
  { id: 'syn4', name: 'Section 4 (151〜209)', shortName: 'Sec 4', start: 151, end: 209, description: 'Mastery Syntax' },
];

export function getSyntaxPart(id: number): SyntaxPartDefinition | undefined {
  if (id > 209) {
    return {
      id: 'syn5',
      name: 'Section +α (210〜)',
      shortName: '+α',
      start: 210,
      end: Math.max(260, id),
      description: 'Added Syntax',
    };
  }
  return SYNTAX_PARTS.find(p => id >= p.start && id <= p.end);
}

export function getPartsForDataset(
  dataset: StudyDataset,
  maxId?: number
): Array<{ id: string; name: string; shortName: string; start: number; end: number; description?: string }> {
  if (dataset === 'idioms') {
    if (maxId && maxId > 875) {
      return [
        ...IDIOM_PARTS,
        { id: 'sec10', name: `Section +α (876〜${maxId})`, shortName: '+α', start: 876, end: maxId, description: 'Added Idioms' },
      ];
    }
    return IDIOM_PARTS;
  }
  if (dataset === 'syntax') {
    if (maxId && maxId > 209) {
      return [
        ...SYNTAX_PARTS,
        { id: 'syn5', name: `Section +α (210〜${maxId})`, shortName: '+α', start: 210, end: maxId, description: 'Added Syntax' },
      ];
    }
    return SYNTAX_PARTS;
  }
  return LEAP_PARTS;
}

export interface TimerCustomPreset {
  id: string;
  name: string;
  intervalSeconds: number;
  cooldownSeconds: number;
  createdAt: number;
}

export interface SavedTimerSnapshot {
  dataset?: StudyDataset;
  wordIds: number[];
  currentIndex: number;
  phase: 'word' | 'cooldown';
  timeLeftMs: number;
  sessionWordsDone: number;
  elapsedMsTotal: number;
  flushedSeconds: number;
  settings: TimerSettings;
  studyDirection: StudyDirection;
  jpSpeechMode: JpSpeechMode;
  savedAt: number;
}

