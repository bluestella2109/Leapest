import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  Flame,
  HelpCircle,
  Languages,
  Mic,
  PenLine,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import { TextbookLesson } from '../utils/textbookStorage';
import {
  BuiltInTextbookLesson,
  TextbookKeyPhrase,
  TextbookVerbFormQuestion,
} from '../data/textbookLessons';
import { playQuizSound, speakWord } from '../utils/audio';
import { recordQuizResult } from '../utils/history';
import {
  ComboNotification,
  ConfettiParticle,
  RetroArcadeConfettiOverlay,
  VerdictFlashEvent,
} from './RetroArcadeConfettiOverlay';
import { MicSpeechCheckButton } from './MicSpeechCheckButton';
import {
  SpeechEvaluationResult,
  normalizeEnglishSpeech,
} from '../utils/speechRecognition';

const ARCADE_CONFETTI_COLORS = [
  '#fbbf24',
  '#34d399',
  '#a78bfa',
  '#f472b6',
  '#38bdf8',
  '#fb7185',
  '#fde047',
];

export type TextbookQuestMode = 'mix' | 'vocab' | 'translate' | 'cloze' | 'verb_form' | 'pronounce';

interface QuestQuestion {
  id: string;
  type: Exclude<TextbookQuestMode, 'mix'>;
  badge: string;
  prompt: string;
  subPrompt?: string;
  baseHint?: string;
  hint?: string;
  choices?: string[];
  answer: string;
  altAnswers?: string[];
  jp?: string;
  explanation?: string;
  audioText?: string;
  isSelfGrade?: boolean;
}

const BEST_SCORES_KEY = 'leapest_textbook_quest_best_v1';

function loadBestScores(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BEST_SCORES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveBestScore(key: string, pct: number): void {
  if (typeof window === 'undefined') return;
  try {
    const map = loadBestScores();
    if ((map[key] ?? -1) < pct) {
      map[key] = pct;
      window.localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(map));
    }
  } catch {}
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickDistractors(pool: string[], correct: string, count = 3): string[] {
  const normCorrect = correct.trim().toLowerCase();
  const candidates = Array.from(
    new Set(pool.map(p => p.trim()).filter(p => p && p.toLowerCase() !== normCorrect))
  );
  return shuffle(candidates).slice(0, count);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeAnswer(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
}

interface TextbookQuestPanelProps {
  lesson: TextbookLesson;
  builtInMeta: BuiltInTextbookLesson | null;
  onXpEarned?: (xp: number) => void;
}

export const TextbookQuestPanel: React.FC<TextbookQuestPanelProps> = ({
  lesson,
  builtInMeta,
  onXpEarned,
}) => {
  const [selectedMode, setSelectedMode] = useState<TextbookQuestMode | null>(null);
  const [verbInputStyle, setVerbInputStyle] = useState<'choice' | 'typing'>('choice');
  const [translateDir, setTranslateDir] = useState<'en_to_jp' | 'jp_to_en'>('en_to_jp');
  const [pronounceScope, setPronounceScope] = useState<'words' | 'sentences'>('words');
  const [questions, setQuestions] = useState<QuestQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [chosenAnswer, setChosenAnswer] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [selfRevealed, setSelfRevealed] = useState(false);
  const [speechEval, setSpeechEval] = useState<SpeechEvaluationResult | null>(null);
  const [speechInterim, setSpeechInterim] = useState('');
  const [speechListening, setSpeechListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const [results, setResults] = useState<Array<{ q: QuestQuestion; correct: boolean }>>([]);
  const [isFinished, setIsFinished] = useState(false);
  const [bestScores, setBestScores] = useState<Record<string, number>>(() => loadBestScores());
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [earnedXp, setEarnedXp] = useState(0);
  const [wrongShake, setWrongShake] = useState(false);
  const [exitingQuestCard, setExitingQuestCard] = useState<{
    key: string;
    prompt: string;
    badge: string;
    correct?: boolean;
  } | null>(null);
  const exitQuestTimerRef = useRef<number | null>(null);

  // Arcade celebration overlay state (matching QuizScreen)
  const [arcadeParticles, setArcadeParticles] = useState<ConfettiParticle[]>([]);
  const [comboNotifs, setComboNotifs] = useState<ComboNotification[]>([]);
  const [verdictFlash, setVerdictFlash] = useState<VerdictFlashEvent | null>(null);
  const arcadeUidRef = useRef(0);
  const verdictTimerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const lastClickPointRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (verdictTimerRef.current) window.clearTimeout(verdictTimerRef.current);
      if (exitQuestTimerRef.current) window.clearTimeout(exitQuestTimerRef.current);
    };
  }, []);

  const showVerdictFlash = (kind: 'correct' | 'wrong', label?: string) => {
    const id = ++arcadeUidRef.current;
    setVerdictFlash({ id, kind, label: label ?? (kind === 'correct' ? '正解！' : '不正解') });
    if (verdictTimerRef.current) window.clearTimeout(verdictTimerRef.current);
    verdictTimerRef.current = window.setTimeout(() => {
      setVerdictFlash(prev => (prev && prev.id === id ? null : prev));
    }, 950);
  };

  const triggerArcadeCelebration = (nextCombo: number, originX?: number, originY?: number) => {
    const baseId = ++arcadeUidRef.current;
    const x =
      typeof originX === 'number'
        ? originX
        : typeof window !== 'undefined'
        ? window.innerWidth / 2
        : 200;
    const y =
      typeof originY === 'number'
        ? originY
        : typeof window !== 'undefined'
        ? window.innerHeight * 0.42
        : 320;
    const particleCount = nextCombo >= 10 ? 60 : nextCombo >= 5 ? 46 : 34;

    const newParticles: ConfettiParticle[] = Array.from({ length: particleCount }).map((_, idx) => ({
      id: baseId * 100 + idx,
      x,
      y,
      color: ARCADE_CONFETTI_COLORS[idx % ARCADE_CONFETTI_COLORS.length],
      angle: Math.round((360 / particleCount) * idx + (Math.random() - 0.5) * 18),
      distance: Math.round(95 + Math.random() * (nextCombo >= 5 ? 190 : 145)),
    }));

    const comboText =
      nextCombo >= 10
        ? `FEVER ${nextCombo}x!`
        : nextCombo >= 2
        ? `${nextCombo}x COMBO!`
        : 'NICE!';
    const newNotif: ComboNotification = {
      id: baseId,
      text: comboText,
      x,
      y: Math.max(96, y - 48),
    };

    setArcadeParticles(prev => [...prev.slice(-80), ...newParticles]);
    setComboNotifs(prev => [...prev.slice(-4), newNotif]);

    window.setTimeout(() => {
      setArcadeParticles(prev => prev.filter(p => p.id < baseId * 100 || p.id >= baseId * 100 + particleCount));
    }, 1150);
    window.setTimeout(() => {
      setComboNotifs(prev => prev.filter(n => n.id !== baseId));
    }, 1250);
  };

  const allSentences = useMemo(
    () => lesson.paragraphs.flatMap(p => p.sentences).filter(s => s.en.trim()),
    [lesson]
  );

  const keyPhrases: TextbookKeyPhrase[] = builtInMeta?.keyPhrases ?? [];
  const verbFormQuestions: TextbookVerbFormQuestion[] = builtInMeta?.verbFormQuestions ?? [];

  // Build question banks for each mode
  const buildQuestionsForMode = (mode: TextbookQuestMode): QuestQuestion[] => {
    const vocabBank: QuestQuestion[] = [];
    const meaningPool = [
      ...lesson.newWords.map(w => w.meaning || '').filter(Boolean),
      ...keyPhrases.map(p => p.meaning),
    ];
    const wordPool = [
      ...lesson.newWords.map(w => w.word),
      ...keyPhrases.map(p => p.phrase),
    ];

    lesson.newWords.forEach((nw, i) => {
      if (!nw.meaning) return;
      const toJp = i % 2 === 0;
      if (toJp) {
        const distractors = pickDistractors(meaningPool, nw.meaning, 3);
        if (distractors.length < 2) return;
        vocabBank.push({
          id: `voc_w_ej_${nw.word}`,
          type: 'vocab',
          badge: '新出語',
          prompt: nw.word,
          subPrompt: nw.phonetic || (nw.pos ? `[${nw.pos}]` : undefined),
          choices: shuffle([nw.meaning, ...distractors]),
          answer: nw.meaning,
          explanation: `${nw.word} = ${nw.meaning}`,
          audioText: nw.word,
        });
      } else {
        const distractors = pickDistractors(wordPool, nw.word, 3);
        if (distractors.length < 2) return;
        vocabBank.push({
          id: `voc_w_je_${nw.word}`,
          type: 'vocab',
          badge: '新出語',
          prompt: nw.meaning,
          subPrompt: nw.pos ? `[${nw.pos}] に当てはまる英単語は？` : '当てはまる英単語・語句は？',
          choices: shuffle([nw.word, ...distractors]),
          answer: nw.word,
          explanation: `${nw.word} = ${nw.meaning}`,
          audioText: nw.word,
        });
      }
    });

    keyPhrases.forEach(kp => {
      const distractors = pickDistractors(meaningPool, kp.meaning, 3);
      if (distractors.length < 2) return;
      vocabBank.push({
        id: `voc_p_${kp.phrase}`,
        type: 'vocab',
        badge: '重要熟語',
        prompt: kp.phrase,
        subPrompt: kp.exampleEn,
        choices: shuffle([kp.meaning, ...distractors]),
        answer: kp.meaning,
        explanation: `${kp.phrase}「${kp.meaning}」`,
        audioText: kp.exampleEn,
      });
    });

    // Translation bank
    const jpSentences = allSentences.filter(s => s.jp.trim());
    const jpPool = jpSentences.map(s => s.jp);
    const translateBank: QuestQuestion[] = jpSentences.map(s => {
      if (translateDir === 'jp_to_en') {
        return {
          id: `tr_je_${s.id}`,
          type: 'translate',
          badge: '和文英訳',
          prompt: s.jp,
          subPrompt: '英語に訳してから答えを表示し、自己採点しましょう',
          answer: s.en,
          explanation: s.note || s.slashEn || undefined,
          audioText: s.en,
          isSelfGrade: true,
        };
      }
      const distractors = pickDistractors(jpPool, s.jp, 3);
      return {
        id: `tr_ej_${s.id}`,
        type: 'translate',
        badge: '英文和訳',
        prompt: s.en,
        choices: shuffle([s.jp, ...distractors]),
        answer: s.jp,
        explanation: s.note || undefined,
        audioText: s.en,
      };
    });

    // Cloze bank (blank out a real new word inside its sentence from the passage)
    const clozeBank: QuestQuestion[] = [];
    const usedSentenceIds = new Set<string>();
    const allWordForms = lesson.newWords.map(w => w.word);

    for (const s of allSentences) {
      if (usedSentenceIds.has(s.id)) continue;
      for (const nw of shuffle(lesson.newWords)) {
        const re = new RegExp(`\\b(${escapeRegExp(nw.word)}(?:s|es|ed|ing)?)\\b`, 'i');
        const match = s.en.match(re);
        if (!match) continue;
        const foundSurface = match[1];
        const blanked = s.en.replace(re, '________');
        const distractors = pickDistractors(allWordForms, foundSurface, 3).filter(
          d => d.toLowerCase() !== nw.word.toLowerCase()
        );
        if (distractors.length < 3) {
          const extra = pickDistractors(allWordForms, nw.word, 3);
          while (distractors.length < 3 && extra.length > 0) {
            const pick = extra.shift()!;
            if (!distractors.includes(pick)) distractors.push(pick);
          }
        }
        if (distractors.length < 2) continue;

        clozeBank.push({
          id: `cloze_${s.id}_${nw.word}`,
          type: 'cloze',
          badge: '空欄埋め',
          prompt: blanked,
          jp: s.jp,
          choices: shuffle([foundSurface, ...distractors.slice(0, 3)]),
          answer: foundSurface,
          explanation: `${foundSurface}（${nw.word}）: ${nw.meaning || ''}`,
          audioText: s.en,
        });
        usedSentenceIds.add(s.id);
        break;
      }
    }

    // Verb form bank
    const verbBank: QuestQuestion[] = verbFormQuestions.map(v => ({
      id: v.id,
      type: 'verb_form',
      badge: '動詞活用',
      prompt: v.sentenceWithBlank,
      baseHint: v.baseVerb,
      hint: v.hint,
      choices: shuffle(v.choices),
      answer: v.answer,
      altAnswers: v.altAnswers,
      jp: v.jp,
      explanation: v.explanation,
      audioText: v.fullSentence,
    }));

    // Pronunciation bank (words/phrases OR full textbook sentences)
    const pronounceWordBank: QuestQuestion[] = [
      ...lesson.newWords.map(nw => ({
        id: `pron_w_${nw.word}`,
        type: 'pronounce' as const,
        badge: '発音・新出語',
        prompt: nw.word,
        subPrompt: [nw.phonetic, nw.pos ? `[${nw.pos}]` : '', nw.meaning || ''].filter(Boolean).join(' · '),
        answer: nw.word,
        jp: nw.meaning,
        audioText: nw.word,
      })),
      ...keyPhrases.map(kp => ({
        id: `pron_p_${kp.phrase}`,
        type: 'pronounce' as const,
        badge: '発音・熟語',
        prompt: kp.phrase.replace(/~/g, '').replace(/\s+/g, ' ').trim(),
        subPrompt: kp.meaning,
        answer: kp.phrase.replace(/~/g, '').replace(/\s+/g, ' ').trim(),
        jp: kp.meaning,
        audioText: kp.exampleEn,
      })),
    ];

    const pronounceSentenceBank: QuestQuestion[] = allSentences.map(s => ({
      id: `pron_s_${s.id}`,
      type: 'pronounce' as const,
      badge: '発音・本文音読',
      prompt: s.en,
      jp: s.jp,
      answer: s.en,
      audioText: s.en,
      explanation: s.note || s.slashEn || undefined,
    }));

    if (mode === 'vocab') return shuffle(vocabBank).slice(0, 12);
    if (mode === 'translate') return shuffle(translateBank).slice(0, 8);
    if (mode === 'cloze') return shuffle(clozeBank).slice(0, 10);
    if (mode === 'verb_form') return shuffle(verbBank);
    if (mode === 'pronounce') {
      const pool = pronounceScope === 'sentences' ? pronounceSentenceBank : pronounceWordBank;
      return shuffle(pool).slice(0, pronounceScope === 'sentences' ? 8 : 12);
    }

    // MIX: balanced combo (including pronunciation check!)
    return shuffle([
      ...shuffle(vocabBank).slice(0, 3),
      ...shuffle(clozeBank).slice(0, 2),
      ...shuffle(verbBank).slice(0, 3),
      ...shuffle(translateBank).slice(0, 2),
      ...shuffle(pronounceWordBank).slice(0, 2),
    ]);
  };

  const startQuest = (mode: TextbookQuestMode, retryQuestions?: QuestQuestion[]) => {
    const list = retryQuestions ?? buildQuestionsForMode(mode);
    if (list.length === 0) return;
    setSelectedMode(mode);
    setQuestions(list);
    setCurrentIdx(0);
    setChosenAnswer(null);
    setTypedAnswer('');
    setShowHint(false);
    setSelfRevealed(false);
    setSpeechEval(null);
    setSpeechInterim('');
    setResults([]);
    setIsFinished(false);
    setCombo(0);
    setMaxCombo(0);
    setEarnedXp(0);
    setWrongShake(false);
    setExitingQuestCard(null);
    startedAtRef.current = Date.now();
  };

  const currentQ = questions[currentIdx] ?? null;

  const commitAnswer = (
    isCorrect: boolean,
    displayChosen: string,
    clickEvent?: React.MouseEvent<HTMLElement>
  ) => {
    if (!currentQ || chosenAnswer !== null) return;
    setChosenAnswer(displayChosen);
    setResults(prev => [...prev, { q: currentQ, correct: isCorrect }]);
    playQuizSound(isCorrect ? 'correct' : 'wrong', 0.45);

    if (clickEvent) {
      const rect = clickEvent.currentTarget.getBoundingClientRect();
      lastClickPointRef.current = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }

    if (isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo(m => Math.max(m, nextCombo));
      const pt = lastClickPointRef.current;
      triggerArcadeCelebration(nextCombo, pt?.x, pt?.y);
      showVerdictFlash('correct', nextCombo >= 2 ? `${nextCombo}連続！` : '正解！');
    } else {
      setCombo(0);
      setWrongShake(true);
      showVerdictFlash('wrong', '不正解');
      window.setTimeout(() => setWrongShake(false), 450);
    }
    lastClickPointRef.current = null;
  };

  const handleTypingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentQ || chosenAnswer !== null || !typedAnswer.trim()) return;
    const norm = normalizeAnswer(typedAnswer);
    const valid = [currentQ.answer, ...(currentQ.altAnswers ?? [])].map(normalizeAnswer);
    const isCorrect = valid.includes(norm);
    commitAnswer(isCorrect, typedAnswer.trim());
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      const correctCount = results.filter(r => r.correct).length;
      const pct = Math.round((correctCount / Math.max(1, questions.length)) * 100);
      if (selectedMode) {
        saveBestScore(`${lesson.id}_${selectedMode}`, pct);
        setBestScores(loadBestScores());
      }
      // Award XP into the app's global profile (Home / Header Lv / Profile / Leaderboard)
      const score = correctCount * 100 + maxCombo * 25;
      const durationSeconds = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
      const xp = Math.max(10, Math.round(score / 15) + correctCount * 5);
      recordQuizResult({ score, wordsPracticed: correctCount, durationSeconds });
      setEarnedXp(xp);
      onXpEarned?.(xp);
      setIsFinished(true);
      playQuizSound('fanfare', 0.4);
      return;
    }
    if (currentQ) {
      if (exitQuestTimerRef.current) window.clearTimeout(exitQuestTimerRef.current);
      const lastRes = results[results.length - 1];
      setExitingQuestCard({
        key: `${currentQ.id}_${currentIdx}_${Date.now()}`,
        prompt: currentQ.prompt,
        badge: currentQ.badge,
        correct: lastRes?.q.id === currentQ.id ? lastRes.correct : undefined,
      });
      exitQuestTimerRef.current = window.setTimeout(() => {
        setExitingQuestCard(null);
      }, 940);
    }
    setCurrentIdx(i => i + 1);
    setChosenAnswer(null);
    setTypedAnswer('');
    setShowHint(false);
    setSelfRevealed(false);
    setSpeechEval(null);
    setSpeechInterim('');
    setSpeechListening(false);
    setSpeechError('');
  };

  const resetToMenu = () => {
    setSelectedMode(null);
    setQuestions([]);
    setResults([]);
    setIsFinished(false);
    setChosenAnswer(null);
    setTypedAnswer('');
    setShowHint(false);
    setSelfRevealed(false);
    setSpeechEval(null);
    setSpeechInterim('');
    setExitingQuestCard(null);
  };

  const modeCards: Array<{
    id: TextbookQuestMode;
    title: string;
    desc: string;
    countLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    accentClass: string;
    disabled?: boolean;
  }> = [
    {
      id: 'mix',
      title: 'おまかせMIX',
      desc: '語彙・空欄・動詞活用・翻訳をバランスよく出題',
      countLabel: '最大12問',
      icon: Shuffle,
      accentClass: 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-200',
    },
    {
      id: 'vocab',
      title: '新出語・熟語',
      desc: 'このパートの新出語と重要熟語を4択で確認',
      countLabel: `${lesson.newWords.length + keyPhrases.length}項目`,
      icon: Sparkles,
      accentClass: 'bg-amber-100 dark:bg-amber-900/45 text-amber-800 dark:text-amber-200',
      disabled: lesson.newWords.filter(w => w.meaning).length + keyPhrases.length < 2,
    },
    {
      id: 'cloze',
      title: '本文空欄埋め',
      desc: '実際の本文から新出語を空欄にして出題',
      countLabel: '文脈で暗記',
      icon: BookOpenCheck,
      accentClass: 'bg-emerald-100 dark:bg-emerald-900/45 text-emerald-800 dark:text-emerald-200',
      disabled: lesson.newWords.length < 3,
    },
    {
      id: 'verb_form',
      title: '動詞の活用形',
      desc: '原形から正しい時制・受動態・不定詞に変形',
      countLabel: verbFormQuestions.length > 0 ? `${verbFormQuestions.length}問` : '準備中',
      icon: PenLine,
      accentClass: 'bg-sky-100 dark:bg-sky-900/45 text-sky-800 dark:text-sky-200',
      disabled: verbFormQuestions.length === 0,
    },
    {
      id: 'translate',
      title: '翻訳チャレンジ',
      desc: '英→日 4択、または日→英の自己採点トレーニング',
      countLabel: `${allSentences.filter(s => s.jp.trim()).length}文`,
      icon: Languages,
      accentClass: 'bg-indigo-100 dark:bg-indigo-900/45 text-indigo-800 dark:text-indigo-200',
      disabled: allSentences.filter(s => s.jp.trim()).length < 2,
    },
    {
      id: 'pronounce',
      title: '発音クエスト',
      desc: 'マイクで英語を読み上げて自動発音判定・音読練習',
      countLabel:
        pronounceScope === 'sentences'
          ? `${allSentences.length}文`
          : `${lesson.newWords.length + keyPhrases.length}語句`,
      icon: Mic,
      accentClass: 'bg-cyan-100 dark:bg-cyan-900/45 text-cyan-800 dark:text-cyan-200',
      disabled: lesson.newWords.length + keyPhrases.length + allSentences.length === 0,
    },
  ];

  // Mode selection view
  if (!selectedMode) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/60 dark:border-purple-400/16 p-5 sm:p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#1E1638] dark:text-white">
                本文クエスト
              </h2>
              <p className="text-xs text-[#645785] dark:text-purple-300/85 mt-0.5">
                {lesson.title} の理解度をチェック
              </p>
            </div>

            {/* Compact option toggles */}
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setVerbInputStyle(s => (s === 'choice' ? 'typing' : 'choice'))}
                className="px-2.5 py-1.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 font-bold cursor-pointer"
              >
                動詞問題: {verbInputStyle === 'choice' ? '4択' : '記述入力'}
              </button>
              <button
                type="button"
                onClick={() => setTranslateDir(d => (d === 'en_to_jp' ? 'jp_to_en' : 'en_to_jp'))}
                className="px-2.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-bold cursor-pointer"
              >
                翻訳: {translateDir === 'en_to_jp' ? '英→日(4択)' : '日→英(自己採点)'}
              </button>
              <button
                type="button"
                onClick={() => setPronounceScope(s => (s === 'words' ? 'sentences' : 'words'))}
                className="px-2.5 py-1.5 rounded-xl border border-cyan-200 dark:border-cyan-800 bg-cyan-50/80 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200 font-bold cursor-pointer"
              >
                発音: {pronounceScope === 'words' ? '語句・熟語' : '本文音読'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {modeCards.map(card => {
              const Icon = card.icon;
              const best = bestScores[`${lesson.id}_${card.id}`];
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={card.disabled}
                  onClick={() => startQuest(card.id)}
                  className={`group rounded-2xl border p-4 text-left transition flex items-start gap-3.5 ${
                    card.disabled
                      ? 'opacity-45 cursor-not-allowed bg-purple-50/40 dark:bg-[#141026]/50 border-purple-200/50 dark:border-purple-800/40'
                      : 'cursor-pointer bg-white dark:bg-[#211A40] border-purple-200/65 dark:border-purple-400/18 hover:border-purple-500 hover:shadow-md'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.accentClass}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-[#1E1638] dark:text-white">
                        {card.title}
                      </span>
                      <span className="text-[10px] font-bold text-[#6F628B] dark:text-purple-300/80 whitespace-nowrap">
                        {best !== undefined ? `最高 ${best}%` : card.countLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#645785] dark:text-purple-300/85 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Finished summary screen
  if (isFinished) {
    const correctCount = results.filter(r => r.correct).length;
    const pct = Math.round((correctCount / Math.max(1, questions.length)) * 100);
    const missed = results.filter(r => !r.correct).map(r => r.q);

    return (
      <div className="rounded-3xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/60 dark:border-purple-400/16 shadow-sm p-5 sm:p-7 space-y-5">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-900/45 text-amber-600 dark:text-amber-300 flex items-center justify-center">
            <Trophy className="w-7 h-7" />
          </div>
          <div className="text-3xl font-black tabular-nums text-[#1E1638] dark:text-white">
            {pct}%
          </div>
          <p className="text-xs sm:text-sm font-bold text-[#645785] dark:text-purple-300">
            {questions.length}問中 {correctCount}問 正解
            {maxCombo >= 2 ? ` · 最大 ${maxCombo}連続` : ''}
          </p>
          {earnedXp > 0 && (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-100 dark:bg-amber-900/50 border border-amber-300/80 dark:border-amber-700 text-amber-900 dark:text-amber-100 text-sm font-black tabular-nums shadow-xs">
              <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-300" />
              <span>+{earnedXp} XP 獲得！</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {missed.length > 0 && (
            <button
              type="button"
              onClick={() => startQuest(selectedMode, shuffle(missed))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ミスした{missed.length}問を再挑戦</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => startQuest(selectedMode)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>もう一度挑戦</span>
          </button>
          <button
            type="button"
            onClick={resetToMenu}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-purple-200 dark:border-purple-700 text-[#594E78] dark:text-purple-200 text-xs font-bold hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>モード選択</span>
          </button>
        </div>

        {missed.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-purple-200/55 dark:border-purple-400/15">
            <div className="text-xs font-black text-[#594E78] dark:text-purple-200">
              復習リスト（間違えた問題）
            </div>
            {missed.map(q => (
              <div
                key={q.id}
                className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/50 space-y-1 text-xs"
              >
                <div className="font-bold text-[#1E1638] dark:text-white leading-relaxed">
                  {q.prompt}
                </div>
                <div className="font-extrabold text-emerald-700 dark:text-emerald-300">
                  正解: {q.answer}
                </div>
                {q.explanation && (
                  <div className="text-[11px] text-[#645785] dark:text-purple-300/85">
                    {q.explanation}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (!currentQ) return null;

  const isAnswered = chosenAnswer !== null;
  const isVerbTyping = currentQ.type === 'verb_form' && verbInputStyle === 'typing';

  return (
    <>
      <RetroArcadeConfettiOverlay
        particles={arcadeParticles}
        notifications={comboNotifs}
        verdictFlash={verdictFlash}
      />
      <div
        className={`rounded-3xl bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/60 dark:border-purple-400/16 shadow-sm p-5 sm:p-6 space-y-4 transition-transform ${
          wrongShake ? 'animate-shake-gentle' : ''
        }`}
      >
      {/* Top progress bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={resetToMenu}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#645785] dark:text-purple-300 hover:text-purple-800 dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>終了</span>
        </button>
        <div className="flex items-center gap-2">
          {combo >= 2 && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/55 text-amber-800 dark:text-amber-200 tabular-nums">
              <Flame className="w-3 h-3 text-amber-600 dark:text-amber-300" />
              {combo}連続
            </span>
          )}
          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/55 text-purple-800 dark:text-purple-100">
            {currentQ.badge}
          </span>
          <span className="text-xs font-mono font-extrabold tabular-nums text-[#594E78] dark:text-purple-200">
            {currentIdx + 1} / {questions.length}
          </span>
        </div>
      </div>

      <div className="h-1.5 rounded-full bg-purple-100 dark:bg-purple-950 overflow-hidden">
        <div
          className="h-full bg-purple-600 transition-all duration-300"
          style={{ width: `${((currentIdx + (isAnswered ? 1 : 0)) / questions.length) * 100}%` }}
        />
      </div>

      {/* Stacked Question Card (matches video peeking deck + right-slide advance + green sheen on correct) */}
      <div
        className="quest-deck-stack pt-3"
        data-deck-depth={Math.max(0, Math.min(2, questions.length - currentIdx - 1))}
        data-deck-advancing={exitingQuestCard ? 'true' : undefined}
      >
        {exitingQuestCard && (
          <div
            key={exitingQuestCard.key}
            aria-hidden="true"
            className={`quest-deck-exit-right absolute inset-x-0 top-3 bottom-0 z-20 pointer-events-none rounded-2xl border-2 p-4 sm:p-5 flex flex-col justify-center gap-1.5 shadow-lg ${
              exitingQuestCard.correct
                ? 'bg-emerald-50/95 dark:bg-emerald-950/75 border-emerald-400'
                : 'bg-white/95 dark:bg-[#261F47]/95 border-purple-200/80 dark:border-purple-400/25'
            }`}
          >
            <div className="text-[10px] font-extrabold opacity-70">{exitingQuestCard.badge}</div>
            <p className="text-base sm:text-lg font-bold leading-relaxed text-[#1E1638] dark:text-white font-serif line-clamp-3">
              {exitingQuestCard.prompt}
            </p>
          </div>
        )}
        <div
          key={`qcard-${currentQ.id}-${currentIdx}`}
          className={`relative z-10 p-4 sm:p-5 rounded-2xl border-2 space-y-2.5 transition-colors ${
            exitingQuestCard ? 'quest-deck-promote' : ''
          } ${
            isAnswered && results[results.length - 1]?.correct
              ? 'quest-correct-sheen bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-600'
              : isAnswered && !results[results.length - 1]?.correct
              ? 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700'
              : 'bg-purple-50/70 dark:bg-[#261F47]/75 border-purple-200/70 dark:border-purple-400/16'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-base sm:text-lg font-bold leading-relaxed text-[#1E1638] dark:text-white flex-1 font-serif">
              {currentQ.prompt}
            </p>
            {currentQ.audioText && (isAnswered || currentQ.type === 'vocab' || currentQ.type === 'pronounce' || (currentQ.type === 'translate' && !currentQ.isSelfGrade)) && (
              <button
                type="button"
                onClick={() => speakWord(currentQ.audioText!)}
                className="p-2 rounded-xl bg-white dark:bg-[#1F183B] border border-purple-200 dark:border-purple-700 text-purple-700 dark:text-purple-200 hover:bg-purple-100 cursor-pointer shrink-0"
                aria-label="音声を再生"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {currentQ.baseHint && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-100 dark:bg-sky-900/50 text-sky-900 dark:text-sky-100 text-xs font-extrabold">
              <span>原形:</span>
              <span className="font-mono">{currentQ.baseHint}</span>
            </div>
          )}

          {currentQ.subPrompt && (
            <p className="text-xs text-[#645785] dark:text-purple-300/85 leading-relaxed">
              {currentQ.subPrompt}
            </p>
          )}

          {currentQ.jp && (currentQ.type === 'cloze' || currentQ.type === 'verb_form' || currentQ.type === 'pronounce') && (
            <p className="text-xs text-[#51406D] dark:text-purple-200/90 pt-1.5 border-t border-purple-200/60 dark:border-purple-800/40">
              訳: {currentQ.jp}
            </p>
          )}

          {currentQ.hint && !isAnswered && (
            <div>
              {showHint ? (
                <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  ヒント: {currentQ.hint}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowHint(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6F628B] dark:text-purple-300 hover:underline cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>ヒントを見る</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Interaction area */}
      {currentQ.type === 'pronounce' ? (
        <div className="space-y-3">
          {speechListening && !isAnswered && (
            <div className="p-3 rounded-xl bg-sky-50/95 dark:bg-sky-950/50 border border-sky-300/80 dark:border-sky-700/70 text-center space-y-0.5">
              <div className="text-[10px] font-extrabold text-sky-600 dark:text-sky-300 uppercase tracking-wider">
                マイク聞き取り中...
              </div>
              <div className="text-sm font-extrabold text-sky-950 dark:text-sky-50">
                {speechInterim ? `「${speechInterim}」` : '英語で話してください'}
              </div>
            </div>
          )}

          {speechError && !speechListening && !isAnswered && (
            <div className="p-2.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700/70 text-xs font-bold text-rose-700 dark:text-rose-200 text-center">
              {speechError}
            </div>
          )}

          {speechEval && (
            <div
              className={`p-3.5 rounded-2xl border space-y-2.5 ${
                speechEval.matched
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                  : 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-black">
                <span
                  className={
                    speechEval.matched
                      ? 'text-emerald-800 dark:text-emerald-200'
                      : 'text-amber-800 dark:text-amber-200'
                  }
                >
                  {speechEval.matched ? 'クリア！きれいな発音です' : 'おしい！もう一度読んでみよう'}
                </span>
                <span className="font-mono tabular-nums px-2 py-0.5 rounded-md bg-white/80 dark:bg-black/20 text-[#1E1638] dark:text-white">
                  {speechEval.score}%
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-white/85 dark:bg-black/25 border border-purple-200/60 dark:border-purple-700/40 space-y-0.5">
                <div className="text-[10px] font-extrabold text-[#645785] dark:text-purple-300">
                  聞き取った音
                </div>
                <div className="text-sm font-extrabold font-serif text-[#1E1638] dark:text-white">
                  {speechEval.transcript
                    ? `「${speechEval.transcript}」`
                    : 'うまく聞き取れませんでした'}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {currentQ.answer
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((w, wi) => {
                    const normW = normalizeEnglishSpeech(w);
                    const hit = !normW || speechEval.matchedWords.includes(normW);
                    return (
                      <span
                        key={`${w}_${wi}`}
                        className={`px-1.5 py-0.5 rounded-md text-xs font-bold font-serif ${
                          hit
                            ? 'bg-emerald-200/80 dark:bg-emerald-800/60 text-emerald-950 dark:text-emerald-100'
                            : 'bg-rose-200/80 dark:bg-rose-800/60 text-rose-950 dark:text-rose-100 underline decoration-wavy decoration-rose-500'
                        }`}
                      >
                        {w}
                      </span>
                    );
                  })}
              </div>
            </div>
          )}

          {!isAnswered && (
            <div className="flex flex-wrap items-center gap-2.5">
              <MicSpeechCheckButton
                targetText={currentQ.answer}
                size="bar"
                label="マイクを押して発音"
                onListeningChange={setSpeechListening}
                onError={msg => setSpeechError(msg)}
                onInterimChange={text => {
                  setSpeechError('');
                  setSpeechInterim(text);
                }}
                onResult={(res: SpeechEvaluationResult) => {
                  setSpeechInterim('');
                  setSpeechError('');
                  setSpeechEval(res);
                  if (res.matched) {
                    commitAnswer(true, res.transcript);
                  } else {
                    playQuizSound('wrong', 0.35);
                  }
                }}
              />
              {currentQ.audioText && (
                <button
                  type="button"
                  onClick={() => speakWord(currentQ.audioText!)}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#211A40] text-xs font-extrabold text-purple-800 dark:text-purple-100 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>お手本を聞く</span>
                </button>
              )}
              <button
                type="button"
                onClick={e => commitAnswer(false, 'スキップ', e)}
                className="ml-auto px-3.5 py-3 rounded-2xl border border-purple-200 dark:border-purple-700 text-xs font-bold text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
              >
                スキップ
              </button>
            </div>
          )}
        </div>
      ) : currentQ.isSelfGrade ? (
        <div className="space-y-3">
          {!selfRevealed ? (
            <button
              type="button"
              onClick={() => setSelfRevealed(true)}
              className="w-full py-3 rounded-2xl bg-purple-700 hover:bg-purple-600 text-white text-sm font-extrabold cursor-pointer"
            >
              模範解答を表示する
            </button>
          ) : (
            <>
              <div className="p-4 rounded-2xl bg-emerald-50/85 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 space-y-1.5">
                <div className="text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300">
                  模範解答
                </div>
                <div className="text-sm sm:text-base font-bold font-serif text-[#1E1638] dark:text-white leading-relaxed">
                  {currentQ.answer}
                </div>
                {currentQ.explanation && (
                  <div className="text-[11px] text-[#594E78] dark:text-purple-200/85 pt-1">
                    {currentQ.explanation}
                  </div>
                )}
              </div>
              {!isAnswered && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={e => commitAnswer(false, '要復習', e)}
                    className="py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    まだ難しい（×）
                  </button>
                  <button
                    type="button"
                    onClick={e => commitAnswer(true, '正解', e)}
                    className="py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    訳せた（○）
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : isVerbTyping ? (
        <form onSubmit={handleTypingSubmit} className="space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={typedAnswer}
              disabled={isAnswered}
              onChange={e => setTypedAnswer(e.target.value)}
              placeholder="活用形を英語で入力（例: had been taken）"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141026] border border-purple-300 dark:border-purple-700 text-sm font-mono text-[#1E1638] dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-70"
            />
            {!isAnswered && (
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold cursor-pointer shrink-0"
              >
                判定
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {currentQ.choices?.map((choice, idx) => {
            const isCorrectChoice = choice === currentQ.answer;
            const isPicked = choice === chosenAnswer;
            let cls =
              'bg-white dark:bg-[#211A40] border-purple-200/65 dark:border-purple-400/20 text-[#1E1638] dark:text-white hover:border-purple-500 hover:bg-purple-50/70 dark:hover:bg-purple-900/40';
            if (isAnswered) {
              if (isCorrectChoice) {
                cls =
                  'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-950 dark:text-emerald-100';
              } else if (isPicked && !isCorrectChoice) {
                cls =
                  'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-950 dark:text-rose-100';
              } else {
                cls = 'opacity-50 bg-white dark:bg-[#211A40] border-purple-200/60 dark:border-purple-800/40';
              }
            }
            return (
              <button
                key={`${currentQ.id}_${idx}`}
                type="button"
                disabled={isAnswered}
                onClick={e => commitAnswer(isCorrectChoice, choice, e)}
                className={`w-full px-4 py-3 rounded-2xl border text-left text-xs sm:text-sm font-bold leading-snug transition flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${cls}`}
              >
                <span>{choice}</span>
                {isAnswered && isCorrectChoice && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                {isAnswered && isPicked && !isCorrectChoice && (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Feedback & Next */}
      {isAnswered && (
        <div className="space-y-3 pt-2 border-t border-purple-200/55 dark:border-purple-400/15">
          {!currentQ.isSelfGrade && (
            <div
              className={`p-3 rounded-2xl text-xs space-y-1 ${
                results[results.length - 1]?.correct
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 border border-emerald-200 dark:border-emerald-800/60'
                  : 'bg-rose-50/90 dark:bg-rose-950/40 text-rose-900 dark:text-rose-100 border border-rose-200 dark:border-rose-800/60'
              }`}
            >
              <div className="font-black">
                {results[results.length - 1]?.correct ? '正解！' : `不正解（正解: ${currentQ.answer}）`}
              </div>
              {currentQ.explanation && (
                <div className="leading-relaxed opacity-90">{currentQ.explanation}</div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleNext}
            className="w-full py-3 rounded-2xl bg-purple-700 hover:bg-purple-600 text-white text-sm font-extrabold cursor-pointer"
          >
            {currentIdx + 1 >= questions.length ? '結果を見る' : '次の問題へ'}
          </button>
        </div>
      )}
      </div>
    </>
  );
};
