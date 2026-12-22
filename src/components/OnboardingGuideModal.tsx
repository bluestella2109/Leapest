import React, { useState } from 'react';
import {
  X,
  Timer,
  Swords,
  Trophy,
  Sparkles,
  Volume2,
  ArrowLeftRight,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Target,
  ArrowRight,
} from 'lucide-react';

export const ONBOARDING_SEEN_KEY = 'leapest_onboarding_seen_v1';

interface OnboardingGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartTimer?: () => void;
  onOpenQuiz?: () => void;
}

interface GuideStep {
  title: string;
  subtitle: string;
  description: string;
  highlights: { label: string; detail: string }[];
  icon: React.ReactNode;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    title: 'リズミカルに回すタイマー学習',
    subtitle: 'STEP 1 · TIMER & RED SHEET',
    description:
      '1単語5〜20秒のテンポで2,300語をテンポよく回転。赤シート隠蔽と英和／和英の切り替え、さらに英語＋日本語の読み上げに対応しています。',
    highlights: [
      { label: '英和 / 和英の学習方向', detail: '和英モードでは英単語と発音記号を赤シートで隠して思い出す練習ができます' },
      { label: '日本語読み上げ', detail: 'タイマー画面から「自動」「手動」「OFF」をワンタップで切り替え可能' },
      { label: '毎回ランダムシャッフル', detail: 'シャッフルONなら毎回ちがう順番で出題され、順番暗記を防ぎます' },
    ],
    icon: <Timer className="w-6 h-6 text-purple-600 dark:text-purple-300" />,
  },
  {
    title: '3段階チェック＆苦手単語を自動抽出',
    subtitle: 'STEP 2 · 3-STATE MASTERY',
    description:
      'すべての画面で「未暗記」「微妙」「習得」の3ボタンで習熟度を記録。「未暗記」を押した回数も単語ごとに蓄積され、苦手単語だけを自動で抜き出せます。',
    highlights: [
      { label: '未暗記チェック＋回数表示', detail: '押すたびに間違い回数がカウントされ、忘れやすい単語がひと目で分かります' },
      { label: '微妙と習得の記録', detail: 'あと一歩の単語と完全に覚えた単語を分けて管理できます' },
      { label: '苦手自動抽出', detail: '間違い回数が多い単語や微妙の単語をタイマー・単語帳・クエストで即復習' },
    ],
    icon: <Target className="w-6 h-6 text-rose-600 dark:text-rose-300" />,
  },
  {
    title: '10種類のRPGクエスト＆中断再開',
    subtitle: 'STEP 3 · VOCAB QUESTS',
    description:
      '4択・スペル・並び替え・サバイバルなど多彩なクエストで実力チェック。難易度は「初級・標準・上級」から選べ、途中で戻っても続きから再開できます。',
    highlights: [
      { label: '難易度調整', detail: '選択肢の紛らわしさ・ヒント量・ライフ数・スコア倍率が難易度で変化します' },
      { label: '途中中断・再開', detail: '途中で画面を閉じても進捗とスコアを自動保存し、次回そのまま続きから開始' },
      { label: 'コンボ演出', detail: '正解や連続コンボでピクセル紙吹雪＆コンボ倍率が画面に弾けます' },
    ],
    icon: <Swords className="w-6 h-6 text-amber-600 dark:text-amber-300" />,
  },
  {
    title: 'リアルタイム学習ランキング',
    subtitle: 'STEP 4 · LEADERBOARD',
    description:
      '初回起動時に登録する専用ユーザー名（1端末1名・重複登録防止）で、合計学習時間・連続学習日数・習得語数・クエスト最高点・累計XP・レベルがスプレッドシートへ自動同期されます。',
    highlights: [
      { label: '1端末1IDで公平な集計', detail: '最初に登録した固有ユーザー名が端末に固定され、重複アカウントが増えません' },
      { label: '自動同期', detail: 'タイマー終了時・クエスト完了時・習得更新時に最新データを自動反映' },
      { label: 'いつでも再確認', detail: 'ホーム上部の「ガイド」またはメニューからこの案内をいつでも見直せます' },
    ],
    icon: <Trophy className="w-6 h-6 text-emerald-600 dark:text-emerald-300" />,
  },
];

export const OnboardingGuideModal: React.FC<OnboardingGuideModalProps> = ({
  isOpen,
  onClose,
  onStartTimer,
  onOpenQuiz,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  if (!isOpen) return null;

  const step = GUIDE_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === GUIDE_STEPS.length - 1;

  const handleFinish = () => {
    try {
      localStorage.setItem(ONBOARDING_SEEN_KEY, '1');
    } catch {}
    setStepIdx(0);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="w-full max-w-xl bg-white dark:bg-[#1E1730] border border-purple-200 dark:border-purple-800/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-modal-enter">
        {/* Header */}
        <div className="px-6 py-4 border-b border-purple-100 dark:border-purple-800/60 flex items-center justify-between bg-purple-50/70 dark:bg-[#231B38]">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-purple-100 dark:bg-purple-900/60">
              <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-300" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#2D1F4B] dark:text-purple-100">
                Leapest 初回利用ガイド
              </h2>
              <p className="text-[11px] font-mono text-purple-600/80 dark:text-purple-300/80">
                {step.subtitle} · {stepIdx + 1} / {GUIDE_STEPS.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            className="p-1.5 rounded-lg text-purple-500 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition-colors cursor-pointer"
            title="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-4 gap-1 px-6 pt-4">
          {GUIDE_STEPS.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setStepIdx(i)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                i === stepIdx
                  ? 'bg-purple-600 dark:bg-purple-400'
                  : i < stepIdx
                  ? 'bg-purple-300 dark:bg-purple-700'
                  : 'bg-purple-100 dark:bg-purple-900/60'
              }`}
              aria-label={`ステップ ${i + 1}`}
            />
          ))}
        </div>

        {/* Body */}
        <div key={stepIdx} className="p-6 overflow-y-auto space-y-5 animate-card-enter">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-100/90 dark:bg-purple-900/50 border border-purple-200 dark:border-purple-700/60 flex items-center justify-center shrink-0">
              {step.icon}
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-[#2D1F4B] dark:text-purple-50">
                {step.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4E3F71] dark:text-purple-200/90">
                {step.description}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {step.highlights.map((h, i) => (
              <div
                key={i}
                className="p-3.5 rounded-xl bg-purple-50/70 dark:bg-[#261D3B] border border-purple-200/70 dark:border-purple-800/60 flex items-start gap-3"
              >
                <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-[#2D1F4B] dark:text-purple-100">
                    {h.label}
                  </div>
                  <div className="text-xs text-[#6B5B8E] dark:text-purple-300/80 mt-0.5 leading-relaxed">
                    {h.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {stepIdx === 0 && (
            <div className="flex items-center gap-4 text-xs text-purple-600 dark:text-purple-300 px-1">
              <span className="inline-flex items-center gap-1">
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>英</span>
                <ArrowRight className="w-3 h-3" />
                <span>日 / 日</span>
                <ArrowRight className="w-3 h-3" />
                <span>英 切替対応</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" />
                日・英 音声サポート
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-purple-100 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#211933] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (isFirst ? handleFinish() : setStepIdx(i => i - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#5E4D82] dark:text-purple-300 hover:bg-purple-100/70 dark:hover:bg-purple-900/50 transition-colors cursor-pointer"
          >
            {!isFirst && <ChevronLeft className="w-4 h-4" />}
            {isFirst ? 'スキップ' : '戻る'}
          </button>

          <div className="flex items-center gap-2">
            {isLast && onOpenQuiz && (
              <button
                type="button"
                onClick={() => {
                  handleFinish();
                  onOpenQuiz();
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-200 hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition-colors cursor-pointer"
              >
                クエストへ
              </button>
            )}
            {isLast && onStartTimer ? (
              <button
                type="button"
                onClick={() => {
                  handleFinish();
                  onStartTimer();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-sm transition-colors cursor-pointer"
              >
                <span>タイマーを始める</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => (isLast ? handleFinish() : setStepIdx(i => i + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-sm transition-colors cursor-pointer"
              >
                <span>{isLast ? 'はじめる' : '次へ'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
