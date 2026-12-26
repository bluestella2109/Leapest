/**
 * Browser Web Speech API pronunciation & listening recognition utilities.
 * Uses native SpeechRecognition / webkitSpeechRecognition with graceful fallback.
 */

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

const CONTRACTION_MAP: Record<string, string> = {
  "don't": 'do not',
  "doesn't": 'does not',
  "didn't": 'did not',
  "can't": 'cannot',
  "won't": 'will not',
  "isn't": 'is not',
  "aren't": 'are not',
  "wasn't": 'was not',
  "weren't": 'were not',
  "haven't": 'have not',
  "hasn't": 'has not',
  "hadn't": 'had not',
  "wouldn't": 'would not',
  "couldn't": 'could not',
  "shouldn't": 'should not',
  "it's": 'it is',
  "i'm": 'i am',
  "you're": 'you are',
  "we're": 'we are',
  "they're": 'they are',
  "that's": 'that is',
  "there's": 'there is',
};

// Common English homophones that STT engines frequently substitute for single-word checks
const HOMOPHONE_GROUPS: string[][] = [
  ['cent', 'sent', 'scent'],
  ['see', 'sea'],
  ['to', 'too', 'two'],
  ['there', 'their', 'theyre'],
  ['write', 'right', 'rite'],
  ['know', 'no'],
  ['new', 'knew'],
  ['hear', 'here'],
  ['piece', 'peace'],
  ['wait', 'weight'],
  ['wear', 'where'],
  ['hour', 'our'],
  ['flower', 'flour'],
  ['meet', 'meat'],
  ['week', 'weak'],
  ['steal', 'steel'],
  ['son', 'sun'],
  ['one', 'won'],
  ['for', 'four'],
  ['be', 'bee'],
  ['by', 'buy', 'bye'],
  ['read', 'red'],
  ['plain', 'plane'],
  ['mail', 'male'],
  ['tail', 'tale'],
  ['role', 'roll'],
  ['sole', 'soul'],
  ['sight', 'site', 'cite'],
  ['accept', 'except'],
  ['affect', 'effect'],
];

const HOMOPHONE_LOOKUP = new Map<string, string>();
for (const group of HOMOPHONE_GROUPS) {
  const canonical = group[0];
  for (const word of group) {
    HOMOPHONE_LOOKUP.set(word, canonical);
  }
}

export function normalizeEnglishSpeech(raw: string): string {
  let text = raw
    .replace(/\*\*|\*|#|~/g, ' ')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .trim();

  for (const [contraction, expanded] of Object.entries(CONTRACTION_MAP)) {
    const rx = new RegExp(`\\b${contraction}\\b`, 'gi');
    text = text.replace(rx, expanded);
  }

  return text
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function wordsEquivalent(a: string, b: string): boolean {
  if (a === b) return true;
  const ha = HOMOPHONE_LOOKUP.get(a);
  const hb = HOMOPHONE_LOOKUP.get(b);
  if (ha && hb && ha === hb) return true;
  return false;
}

export interface SpeechEvaluationResult {
  matched: boolean;
  score: number; // 0..100
  transcript: string;
  normalizedTarget: string;
  normalizedSpoken: string;
  matchedWords: string[];
  missedWords: string[];
}

/**
 * Evaluates one or more STT transcript alternatives against the expected English target.
 * Supports single words, idioms, and full textbook sentences.
 */
export function evaluatePronunciationMatch(
  targetRaw: string,
  alternatives: string[]
): SpeechEvaluationResult {
  const normTarget = normalizeEnglishSpeech(targetRaw);
  const targetTokens = normTarget.split(' ').filter(Boolean);

  let best: SpeechEvaluationResult = {
    matched: false,
    score: 0,
    transcript: alternatives[0] || '',
    normalizedTarget: normTarget,
    normalizedSpoken: normalizeEnglishSpeech(alternatives[0] || ''),
    matchedWords: [],
    missedWords: targetTokens,
  };

  if (!normTarget || alternatives.length === 0) return best;

  for (const alt of alternatives) {
    const normSpoken = normalizeEnglishSpeech(alt);
    if (!normSpoken) continue;
    const spokenTokens = normSpoken.split(' ').filter(Boolean);

    // Exact match or contained exact phrase (for short word/idiom)
    if (normSpoken === normTarget) {
      return {
        matched: true,
        score: 100,
        transcript: alt,
        normalizedTarget: normTarget,
        normalizedSpoken: normSpoken,
        matchedWords: targetTokens,
        missedWords: [],
      };
    }

    // Single-word check with homophone + Levenshtein tolerance
    if (targetTokens.length === 1) {
      const tWord = targetTokens[0];
      let localScore = 0;

      for (const sWord of spokenTokens) {
        if (wordsEquivalent(tWord, sWord)) {
          localScore = 100;
          break;
        }
        const maxLen = Math.max(tWord.length, sWord.length);
        const dist = levenshtein(tWord, sWord);
        const sim = maxLen > 0 ? Math.round(((maxLen - dist) / maxLen) * 100) : 0;
        if (sim > localScore) localScore = sim;
      }

      if (localScore > best.score) {
        best = {
          matched: localScore >= 78,
          score: localScore,
          transcript: alt,
          normalizedTarget: normTarget,
          normalizedSpoken: normSpoken,
          matchedWords: localScore >= 78 ? [tWord] : [],
          missedWords: localScore >= 78 ? [] : [tWord],
        };
      }
      continue;
    }

    // Multi-word phrase / full sentence word-overlap + edit similarity
    const spokenPool = [...spokenTokens];
    const matchedWords: string[] = [];
    const missedWords: string[] = [];

    for (const tWord of targetTokens) {
      const idx = spokenPool.findIndex(
        sWord =>
          wordsEquivalent(tWord, sWord) ||
          (tWord.length >= 4 && levenshtein(tWord, sWord) <= 1)
      );
      if (idx !== -1) {
        matchedWords.push(tWord);
        spokenPool.splice(idx, 1);
      } else {
        missedWords.push(tWord);
      }
    }

    const tokenRatio = matchedWords.length / Math.max(1, targetTokens.length);
    const maxStrLen = Math.max(normTarget.length, normSpoken.length);
    const charRatio = maxStrLen > 0 ? (maxStrLen - levenshtein(normTarget, normSpoken)) / maxStrLen : 0;
    const score = Math.round(Math.max(tokenRatio, tokenRatio * 0.72 + charRatio * 0.28) * 100);
    const matched = tokenRatio >= 0.75 || score >= 78;

    if (score > best.score) {
      best = {
        matched,
        score,
        transcript: alt,
        normalizedTarget: normTarget,
        normalizedSpoken: normSpoken,
        matchedWords,
        missedWords,
      };
    }
  }

  return best;
}

export function getSpeechErrorMessageJp(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'マイクの使用が許可されていません。ブラウザの設定で許可してください。';
    case 'no-speech':
      return '音声が検出されませんでした。もう少し近づいて発音してみてください。';
    case 'audio-capture':
      return 'マイクが見つかりません。接続を確認してください。';
    case 'network':
      return '音声認識の通信に失敗しました。通信環境を確認してください。';
    case 'aborted':
      return '';
    default:
      return '音声認識に失敗しました。もう一度お試しください。';
  }
}
