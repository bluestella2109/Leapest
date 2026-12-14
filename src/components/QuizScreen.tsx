import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Brain,
  Trophy,
  Flame,
  Heart,
  Volume2,
  CheckCircle2,
  XCircle,
  Sparkles,
  RotateCcw,
  Star,
  Sun,
  Moon,
  ChevronRight,
  Keyboard,
  Target,
  Zap,
  BookOpen
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { WordItem, TimerSettings, LEAP_PARTS, ThemeMode } from '../types';
import { parseWordEntries, stripWordMarkup, RichBoldText, buildBlankedExample } from '../utils/wordFormat';
import { playQuizSound, speakWord } from '../utils/audio';
import { recordQuizResult, getUserProfile } from '../utils/history';
import { getWordBookmarks, toggleWordBookmark } from '../utils/wordbook';
import { WordEntriesCard } from './WordEntriesCard';

export type QuizMode = 'en_to_jp' | 'jp_to_en' | 'example_fill' | 'spelling' | 'survival';

interface QuizQuestion {
  target: WordItem;
  options: WordItem[]; // 4 options for multiple-choice
  blankedSentence?: string;
  jpHint?: string;
  primaryMeaning: string;
}

interface QuizScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onQuizComplete: () => void;
  initialRangeStart?: number;
  initialRangeEnd?: number;
}

function pickPrimaryMeaningDisplay(item: WordItem): string {
  const entries = parseWordEntries(item);
  if (entries.length === 0) return stripWordMarkup(item.meaning);
  const first = entries[0];
  return stripWordMarkup(`${first.posTag ? `${first.posTag} ` : ''}${first.meaningText}`);
}

function buildQuestionList(
  pool: WordItem[],
  allWords: WordItem[],
  mode: QuizMode,
  count: number
): QuizQuestion[] {
  const shuffledPool = [...pool];
  for (let i = shuffledPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
  }

  let candidates = shuffledPool;
  if (mode === 'example_fill') {
    const withEx = shuffledPool.filter(w => {
      const entries = parseWordEntries(w);
      return entries.some(e => e.exampleEn && e.exampleEn.trim().length > 4);
    });
    if (withEx.length >= 4) {
      candidates = withEx;
    }
  }

  const limit = mode === 'survival' ? Math.min(candidates.length, 60) : Math.min(candidates.length, count);
  const selected = candidates.slice(0, limit);

  return selected.map(target => {
    const distractors: WordItem[] = [];
    const usedIds = new Set<number>([target.id]);
    const distractorSource = allWords.length >= 10 ? allWords : pool;

    let guard = 0;
    while (distractors.length < 3 && guard < 200) {
      guard++;
      const candidate = distractorSource[Math.floor(Math.random() * distractorSource.length)];
      if (candidate && !usedIds.has(candidate.id)) {
        usedIds.add(candidate.id);
        distractors.push(candidate);
      }
    }

    const options = [target, ...distractors];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }

    const entries = parseWordEntries(target);
    const entryWithEx = entries.find(e => e.exampleEn) || entries[0];
    const blankedSentence = entryWithEx?.exampleEn
      ? buildBlankedExample(entryWithEx.exampleEn, target.word)
      : undefined;
    const jpHint = entryWithEx?.exampleJp ? stripWordMarkup(entryWithEx.exampleJp) : undefined;

    return {
      target,
      options,
      blankedSentence,
      jpHint,
      primaryMeaning: pickPrimaryMeaningDisplay(target),
    };
  });
}

export const QuizScreen: React.FC<QuizScreenProps> = ({
  words,
  settings,
  theme,
  onToggleTheme,
  onBackToHome,
  onQuizComplete,
  initialRangeStart,
  initialRangeEnd,
}) => {
  const [stage, setStage] = useState<'setup' | 'playing' | 'result'>('setup');
  const [mode, setMode] = useState<QuizMode>('en_to_jp');
  const [rangePreset, setRangePreset] = useState<'current' | 'part1' | 'part2' | 'part3' | 'part4' | 'plusAlpha' | 'all' | 'bookmarked'>(
    initialRangeStart ? 'current' : 'current'
  );
  const [questionCount, setQuestionCount] = useState<number>(10);

  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks());
  const [bestScore, setBestScore] = useState<number>(() => getUserProfile().quizBestScore || 0);

  // Active gameplay states
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [correctCount, setCorrectCount] = useState(0);
  const [missedWords, setMissedWords] = useState<WordItem[]>([]);

  const [selectedOptionId, setSelectedOptionId] = useState<number | null>(null);
  const [spellingInput, setSpellingInput] = useState('');
  const [spellingSubmitted, setSpellingSubmitted] = useState<boolean>(false);
  const [isCorrectAnswer, setIsCorrectAnswer] = useState<boolean | null>(null);

  const quizStartTimeRef = useRef<number>(Date.now());
  const spellingInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveStart = initialRangeStart ?? settings.rangeStart;
  const effectiveEnd = initialRangeEnd ?? settings.rangeEnd;

  const activePool = useMemo(() => {
    switch (rangePreset) {
      case 'current':
        return words.filter(w => w.id >= effectiveStart && w.id <= effectiveEnd);
      case 'part1':
        return words.filter(w => w.id >= 1 && w.id <= 400);
      case 'part2':
        return words.filter(w => w.id >= 401 && w.id <= 1000);
      case 'part3':
        return words.filter(w => w.id >= 1001 && w.id <= 1400);
      case 'part4':
        return words.filter(w => w.id >= 1401 && w.id <= 2000);
      case 'plusAlpha':
        return words.filter(w => w.id >= 2001 && w.id <= 2300);
      case 'bookmarked':
        return words.filter(w => bookmarks.has(w.id));
      case 'all':
      default:
        return words;
    }
  }, [words, rangePreset, effectiveStart, effectiveEnd, bookmarks]);

  const startQuiz = (customPool?: WordItem[]) => {
    const pool = customPool && customPool.length > 0 ? customPool : activePool;
    if (pool.length === 0) return;

    const list = buildQuestionList(pool, words, mode, questionCount);
    setQuestions(list);
    setCurrentIdx(0);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setLives(3);
    setCorrectCount(0);
    setMissedWords([]);
    setSelectedOptionId(null);
    setSpellingInput('');
    setSpellingSubmitted(false);
    setIsCorrectAnswer(null);
    quizStartTimeRef.current = Date.now();
    setStage('playing');

    if (list[0] && (mode === 'en_to_jp' || mode === 'survival')) {
      speakWord(list[0].target.word);
    }
  };

  const currentQuestion = questions[currentIdx];

  useEffect(() => {
    if (stage === 'playing' && mode === 'spelling' && !spellingSubmitted) {
      spellingInputRef.current?.focus();
    }
  }, [stage, mode, currentIdx, spellingSubmitted]);

  const finishQuiz = (finalScore: number, practicedCount: number) => {
    const elapsedSeconds = Math.max(5, Math.round((Date.now() - quizStartTimeRef.current) / 1000));
    const updated = recordQuizResult({
      score: finalScore,
      wordsPracticed: practicedCount,
      durationSeconds: elapsedSeconds,
    });
    setBestScore(updated.quizBestScore || 0);
    onQuizComplete();
    setStage('result');

    playQuizSound('fanfare', settings.soundVolume);
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
      });
    } catch {
      // Confetti is decorative
    }
  };

  const handleAnswerMultipleChoice = (chosen: WordItem) => {
    if (!currentQuestion || selectedOptionId !== null) return;
    setSelectedOptionId(chosen.id);

    const isRight = chosen.id === currentQuestion.target.id;
    setIsCorrectAnswer(isRight);

    if (isRight) {
      const nextCombo = combo + 1;
      const earned = 100 + nextCombo * 20;
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
    } else {
      setCombo(0);
      setMissedWords(prev => [...prev, currentQuestion.target]);
      if (mode === 'survival') {
        setLives(prev => Math.max(0, prev - 1));
      }
      playQuizSound('wrong', settings.soundVolume);
    }
  };

  const handleSpellingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentQuestion || spellingSubmitted) return;
    setSpellingSubmitted(true);

    const expected = stripWordMarkup(currentQuestion.target.word).toLowerCase().trim();
    const actual = spellingInput.toLowerCase().trim();
    const isRight = actual === expected;
    setIsCorrectAnswer(isRight);

    if (isRight) {
      const nextCombo = combo + 1;
      const earned = 150 + nextCombo * 25;
      setCombo(nextCombo);
      setMaxCombo(prev => Math.max(prev, nextCombo));
      setScore(prev => prev + earned);
      setCorrectCount(prev => prev + 1);
      playQuizSound('correct', settings.soundVolume);
      speakWord(currentQuestion.target.word);
    } else {
      setCombo(0);
      setMissedWords(prev => [...prev, currentQuestion.target]);
      playQuizSound('wrong', settings.soundVolume);
    }
  };

  const handleNextQuestion = () => {
    if (mode === 'survival' && lives <= 0) {
      finishQuiz(score, currentIdx + 1);
      return;
    }

    if (currentIdx + 1 >= questions.length) {
      finishQuiz(score, questions.length);
      return;
    }

    const nextIdx = currentIdx + 1;
    setCurrentIdx(nextIdx);
    setSelectedOptionId(null);
    setSpellingInput('');
    setSpellingSubmitted(false);
    setIsCorrectAnswer(null);

    const nextQ = questions[nextIdx];
    if (nextQ && (mode === 'en_to_jp' || mode === 'survival')) {
      speakWord(nextQ.target.word);
    }
  };

  const handleToggleBookmark = (id: number) => {
    toggleWordBookmark(id);
    setBookmarks(new Set(getWordBookmarks()));
  };

  const hasAnsweredCurrent = selectedOptionId !== null || spellingSubmitted;

  return (
    <div className="min-h-screen luxury-canvas-bg text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 dark:border-slate-800/90 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={stage === 'playing' ? () => setStage('setup') : onBackToHome}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition cursor-pointer"
              title="戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center shadow-sm">
                <Brain className="w-4 h-4" />
              </div>
              <h1 className="font-editorial text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                LEAP クイズアリーナ
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 text-xs font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-1.5 rounded-xl">
              <Trophy className="w-3.5 h-3.5" />
              <span>ハイスコア: {bestScore.toLocaleString()} pt</span>
            </div>
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-amber-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替'}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* STAGE 1: SETUP */}
      {stage === 'setup' && (
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
              INTERACTIVE VOCABULARY CHALLENGE
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
              楽しみながら完全定着する5つのクイズ
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              スプレッドシートの例文データや意味番号を活かした多彩な出題形式で、記憶の定着度を試しましょう。
            </p>
          </div>

          {/* 5 Quiz Modes Grid */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. クイズモードを選択
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[
                {
                  id: 'en_to_jp' as QuizMode,
                  title: '英単語 → 意味（4択）',
                  desc: '英単語を見て正しい日本語の意味を素早く選ぶ定番モード',
                  icon: Target,
                  badge: '定番',
                },
                {
                  id: 'jp_to_en' as QuizMode,
                  title: '意味 → 英単語（4択）',
                  desc: '日本語の意味から対応する英単語を逆引きで当てます',
                  icon: BookOpen,
                  badge: '逆引き',
                },
                {
                  id: 'example_fill' as QuizMode,
                  title: '例文穴埋め（4択）',
                  desc: '実際の例文の空欄に入る英単語を文脈と和訳から推測します',
                  icon: Sparkles,
                  badge: '例文活用',
                },
                {
                  id: 'spelling' as QuizMode,
                  title: 'スペル入力チャレンジ',
                  desc: '意味と例文ヒントを見て正確な英単語をタイプする本格派',
                  icon: Keyboard,
                  badge: '高得点 1.5x',
                },
                {
                  id: 'survival' as QuizMode,
                  title: '3ライフ・サバイバル',
                  desc: 'ライフ3つで連続正解記録に挑戦するエンドレスモード',
                  icon: Flame,
                  badge: '白熱',
                },
              ].map(m => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setMode(m.id)}
                    className={`p-5 rounded-2xl text-left transition-all border cursor-pointer flex flex-col justify-between gap-3 ${
                      active
                        ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-300 shadow-xl ring-2 ring-amber-400/50'
                        : 'bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className={`p-2.5 rounded-xl ${
                          active
                            ? 'bg-amber-400 text-slate-950 dark:bg-slate-950 dark:text-amber-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          active
                            ? 'bg-white/15 text-amber-300 dark:bg-slate-950/20 dark:text-slate-950'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
                        }`}
                      >
                        {m.badge}
                      </span>
                    </div>
                    <div>
                      <div className="font-bold text-base">{m.title}</div>
                      <p
                        className={`text-xs mt-1 leading-relaxed ${
                          active ? 'text-slate-300 dark:text-slate-800' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {m.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Range & Question Count */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  2. 出題範囲を選択
                </h3>
                <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-300">
                  対象: {activePool.length}語
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'current', label: `現在の範囲 (${effectiveStart}-${effectiveEnd})` },
                  ...LEAP_PARTS.map(p => ({ id: p.id, label: p.shortName + ` (${p.start}-${p.end})` })),
                  { id: 'all', label: `全単語 (${words.length})` },
                  { id: 'bookmarked', label: `要復習 (${bookmarks.size})` },
                ].map(opt => {
                  const active = rangePreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => setRangePreset(opt.id as typeof rangePreset)}
                      className={`px-3 py-2.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                        active
                          ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-300 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm flex flex-col justify-between">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  3. 問題数
                </h3>
                {mode === 'survival' ? (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 font-medium">
                    サバイバルモードは最大60問・ライフ3つが尽きるまで続きます！
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {[10, 20, 30, 50].map(cnt => (
                      <button
                        key={cnt}
                        onClick={() => setQuestionCount(cnt)}
                        className={`py-2.5 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${
                          questionCount === cnt
                            ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-300'
                            : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cnt}問
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={() => startQuiz()}
                disabled={activePool.length === 0}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-40 text-white font-bold text-base shadow-lg flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer"
              >
                <Zap className="w-5 h-5" />
                <span>クイズをスタート！</span>
              </button>
            </section>
          </div>
        </main>
      )}

      {/* STAGE 2: PLAYING */}
      {stage === 'playing' && currentQuestion && (
        <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col justify-between gap-6">
          {/* HUD Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 shadow-sm">
            <div className="flex items-center gap-4">
              <span className="font-mono text-sm font-bold text-slate-800 dark:text-slate-100">
                Q {currentIdx + 1} / {questions.length}
              </span>
              {mode === 'survival' && (
                <div className="flex items-center gap-1">
                  {[0, 1, 2].map(i => (
                    <Heart
                      key={i}
                      className={`w-4 h-4 transition ${
                        i < lives ? 'text-rose-500 fill-rose-500' : 'text-slate-300 dark:text-slate-700'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-4">
              {combo > 1 && (
                <span className="flex items-center gap-1 text-xs font-extrabold text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-full animate-bounce">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{combo} COMBO</span>
                </span>
              )}
              <span className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                {score.toLocaleString()} <span className="text-xs font-normal text-slate-500">pt</span>
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-amber-600 transition-all duration-300"
              style={{ width: `${((currentIdx + (hasAnsweredCurrent ? 1 : 0)) / questions.length) * 100}%` }}
            />
          </div>

          {/* Prompt Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-lg space-y-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                No. {currentQuestion.target.id}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleToggleBookmark(currentQuestion.target.id)}
                  className={`p-2 rounded-xl border transition cursor-pointer ${
                    bookmarks.has(currentQuestion.target.id)
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-600 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-400 hover:text-amber-500'
                  }`}
                  title="要復習ブックマーク"
                >
                  <Star className={`w-4 h-4 ${bookmarks.has(currentQuestion.target.id) ? 'fill-current' : ''}`} />
                </button>
                {(mode === 'en_to_jp' || mode === 'survival' || hasAnsweredCurrent) && (
                  <button
                    onClick={() => speakWord(currentQuestion.target.word)}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    title="英語発音を再生"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Question Stem by Mode */}
            <div className="text-center space-y-3 py-2">
              {(mode === 'en_to_jp' || mode === 'survival') && (
                <>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    この英単語の意味を選んでください
                  </div>
                  <h2 className="font-editorial text-4xl sm:text-5xl font-bold text-slate-900 dark:text-white tracking-tight">
                    <RichBoldText
                      text={currentQuestion.target.word}
                      boldClassName="font-extrabold underline decoration-amber-400 decoration-2 underline-offset-4"
                    />
                  </h2>
                </>
              )}

              {mode === 'jp_to_en' && (
                <>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    この意味を表す英単語を選んでください
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-relaxed">
                    {currentQuestion.primaryMeaning}
                  </div>
                </>
              )}

              {mode === 'example_fill' && (
                <>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    空欄に入る最も適切な英単語を選んでください
                  </div>
                  <div className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white leading-relaxed bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                    {currentQuestion.blankedSentence || `______ : ${currentQuestion.primaryMeaning}`}
                  </div>
                  {currentQuestion.jpHint && (
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      ヒント訳: {currentQuestion.jpHint}
                    </p>
                  )}
                </>
              )}

              {mode === 'spelling' && (
                <>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    意味とヒントから正しい英単語を入力してください
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {currentQuestion.primaryMeaning}
                  </div>
                  {currentQuestion.blankedSentence && (
                    <div className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      {currentQuestion.blankedSentence}
                    </div>
                  )}
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    頭文字ヒント: <strong className="text-amber-600 dark:text-amber-300">{stripWordMarkup(currentQuestion.target.word).slice(0, 2)}...</strong> ({stripWordMarkup(currentQuestion.target.word).length}文字)
                  </div>
                </>
              )}
            </div>

            {/* Answer Controls */}
            {mode === 'spelling' ? (
              <form onSubmit={handleSpellingSubmit} className="space-y-3">
                <div className="flex gap-2">
                  <input
                    ref={spellingInputRef}
                    type="text"
                    value={spellingInput}
                    onChange={e => setSpellingInput(e.target.value)}
                    disabled={spellingSubmitted}
                    placeholder="英単語をタイプ..."
                    autoComplete="off"
                    spellCheck={false}
                    className="flex-1 px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border-2 border-slate-300 dark:border-slate-700 focus:border-amber-500 text-lg font-bold text-slate-900 dark:text-white outline-none transition"
                  />
                  {!spellingSubmitted && (
                    <button
                      type="submit"
                      className="px-6 py-3.5 rounded-2xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-bold text-sm hover:opacity-90 transition cursor-pointer"
                    >
                      解答
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuestion.options.map((opt, idx) => {
                  const isTarget = opt.id === currentQuestion.target.id;
                  const isChosen = opt.id === selectedOptionId;
                  const label =
                    mode === 'en_to_jp' || mode === 'survival'
                      ? pickPrimaryMeaningDisplay(opt)
                      : stripWordMarkup(opt.word);

                  let btnStyle =
                    'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500 text-slate-900 dark:text-slate-100';

                  if (hasAnsweredCurrent) {
                    if (isTarget) {
                      btnStyle =
                        'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/40';
                    } else if (isChosen) {
                      btnStyle =
                        'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200';
                    } else {
                      btnStyle =
                        'bg-slate-50/50 dark:bg-slate-950/30 border-slate-200/60 dark:border-slate-800/60 text-slate-400 opacity-60';
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      disabled={hasAnsweredCurrent}
                      onClick={() => handleAnswerMultipleChoice(opt)}
                      className={`p-4 rounded-2xl border-2 text-left transition flex items-start gap-3 cursor-pointer ${btnStyle}`}
                    >
                      <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 text-slate-700 dark:text-slate-200">
                        {idx + 1}
                      </span>
                      <span className="text-sm sm:text-base font-semibold leading-snug">{label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Detailed Explanation after answering */}
            {hasAnsweredCurrent && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in duration-200">
                <div
                  className={`flex items-center justify-between p-3.5 rounded-2xl border ${
                    isCorrectAnswer
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    {isCorrectAnswer ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        <span>正解！</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                        <span>
                          正解は <strong className="underline">{stripWordMarkup(currentQuestion.target.word)}</strong>
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    onClick={handleNextQuestion}
                    className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1 hover:opacity-90 transition cursor-pointer"
                  >
                    <span>
                      {(mode === 'survival' && lives <= 0) || currentIdx + 1 >= questions.length
                        ? '結果を見る'
                        : '次の問題へ'}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <WordEntriesCard item={currentQuestion.target} showExamples={true} compact={true} />
              </div>
            )}
          </div>
        </main>
      )}

      {/* STAGE 3: RESULT */}
      {stage === 'result' && (
        <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center shadow-xl space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center mx-auto shadow-lg">
              <Trophy className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                QUIZ COMPLETE
              </div>
              <h2 className="font-editorial text-3xl font-bold text-slate-900 dark:text-white">
                {score.toLocaleString()} <span className="text-lg font-normal text-slate-500">pt</span>
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                ハイスコア: <strong className="text-slate-900 dark:text-white">{bestScore.toLocaleString()} pt</strong>（リアルタイムランキングに反映されました）
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">正解数</div>
                <div className="text-xl font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                  {correctCount}/{questions.length}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">正答率</div>
                <div className="text-xl font-mono font-extrabold text-slate-900 dark:text-white">
                  {questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0}%
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">最大コンボ</div>
                <div className="text-xl font-mono font-extrabold text-amber-600 dark:text-amber-400">
                  {maxCombo}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {missedWords.length > 0 && (
                <button
                  onClick={() => startQuiz(missedWords)}
                  className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-2 shadow-md transition cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>間違えた {missedWords.length} 語だけ再挑戦</span>
                </button>
              )}
              <button
                onClick={() => startQuiz()}
                className="px-5 py-3 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-bold text-xs flex items-center gap-2 shadow-md transition cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                <span>もう一度挑戦</span>
              </button>
              <button
                onClick={() => setStage('setup')}
                className="px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
              >
                モード選択へ
              </button>
            </div>
          </div>

          {missedWords.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                今回間違えた単語の復習 ({missedWords.length}語)
              </h3>
              <div className="space-y-3">
                {missedWords.map((mw, i) => (
                  <div
                    key={`${mw.id}-${i}`}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-500">No.{mw.id}</span>
                        <span className="font-editorial text-xl font-bold text-slate-900 dark:text-white">
                          <RichBoldText text={mw.word} />
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleToggleBookmark(mw.id)}
                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                            bookmarks.has(mw.id)
                              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 text-amber-600 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-800 text-slate-400'
                          }`}
                          title="ブックマーク"
                        >
                          <Star className={`w-4 h-4 ${bookmarks.has(mw.id) ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          onClick={() => speakWord(mw.word)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          title="音声"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <WordEntriesCard item={mw} showExamples={true} compact={true} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      )}
    </div>
  );
};
