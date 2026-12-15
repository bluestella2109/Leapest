import React, { useState, useEffect } from 'react';
import { X, Calendar, Trash2, Check, Sparkles } from 'lucide-react';
import { ExamGoal } from '../types';
import { getDaysUntilExam, saveExamGoal, clearExamGoal } from '../utils/history';

interface ExamCountdownModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentGoal: ExamGoal | null;
  onGoalChanged: (goal: ExamGoal | null) => void;
}

const PRESET_TITLES = [
  '大学入学共通テスト',
  '英検',
  'TOEIC',
  '定期考査・模試',
  '二次試験・個別学力検査',
];

function addDaysToTodayString(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const ExamCountdownModal: React.FC<ExamCountdownModalProps> = ({
  isOpen,
  onClose,
  currentGoal,
  onGoalChanged,
}) => {
  const [title, setTitle] = useState(currentGoal?.title || '大学入学共通テスト');
  const [targetDate, setTargetDate] = useState(currentGoal?.targetDate || addDaysToTodayString(60));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle(currentGoal?.title || '大学入学共通テスト');
      setTargetDate(currentGoal?.targetDate || addDaysToTodayString(60));
      setError(null);
    }
  }, [isOpen, currentGoal]);

  if (!isOpen) return null;

  const previewDays = targetDate ? getDaysUntilExam(targetDate) : null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('試験・目標名を入力してください。');
      return;
    }
    if (!targetDate) {
      setError('試験日を選択してください。');
      return;
    }
    const nextGoal: ExamGoal = {
      id: currentGoal?.id || `exam_${Date.now()}`,
      title: trimmed,
      targetDate,
    };
    saveExamGoal(nextGoal);
    onGoalChanged(nextGoal);
    onClose();
  };

  const handleClear = () => {
    clearExamGoal();
    onGoalChanged(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#241738]/65 dark:bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="試験日カウントダウン設定"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md bg-[#FAF7FF] dark:bg-[#161024] border border-purple-200 dark:border-purple-800/60 rounded-3xl shadow-2xl overflow-hidden animate-card-enter"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-purple-200/80 dark:border-purple-900/50 bg-purple-50/70 dark:bg-[#23193A]/70">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h2 className="text-base font-extrabold text-[#241738] dark:text-white">
              試験日カウントダウン設定
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer"
            aria-label="閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {/* Quick Presets */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#4B386B] dark:text-purple-200 block">
              試験名・目標名
            </label>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {PRESET_TITLES.map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTitle(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    title === preset
                      ? 'bg-purple-600 border-purple-600 text-white'
                      : 'bg-white dark:bg-[#1E1533] border-purple-200 dark:border-purple-800/60 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="例: 英検準1級 一次試験"
              maxLength={32}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 focus:border-purple-500 text-sm font-bold text-[#241738] dark:text-white outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#4B386B] dark:text-purple-200 block">
              試験日を選択
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={e => setTargetDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 focus:border-purple-500 text-sm font-mono font-bold text-[#241738] dark:text-white outline-none"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                { label: '2週間後', days: 14 },
                { label: '1ヶ月後', days: 30 },
                { label: '3ヶ月後', days: 90 },
                { label: '半年後', days: 180 },
              ].map(opt => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => setTargetDate(addDaysToTodayString(opt.days))}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-purple-50 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 text-purple-700 dark:text-purple-300 hover:border-purple-400 cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Countdown Preview */}
          {previewDays !== null && (
            <div className="rounded-2xl bg-gradient-to-br from-purple-50 to-violet-100/60 dark:from-[#23193A] dark:to-[#1C1330] border border-purple-200 dark:border-purple-800/60 p-4 flex items-center justify-between">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>プレビュー</span>
                </div>
                <div className="text-sm font-extrabold text-[#241738] dark:text-white truncate">
                  {title || '目標試験'}
                </div>
              </div>
              <div className="text-right shrink-0">
                {previewDays > 0 ? (
                  <div className="text-2xl font-black font-mono text-purple-700 dark:text-purple-300 tabular-nums">
                    あと {previewDays} 日
                  </div>
                ) : previewDays === 0 ? (
                  <div className="text-lg font-black text-rose-600 dark:text-rose-400">
                    本日が試験日
                  </div>
                ) : (
                  <div className="text-sm font-bold text-[#5D4B7A] dark:text-purple-300">
                    {Math.abs(previewDays)}日経過
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="text-xs font-bold text-rose-600 dark:text-rose-400">{error}</div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            {currentGoal ? (
              <button
                type="button"
                onClick={handleClear}
                className="px-3 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800/60 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>解除</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold text-[#4B386B] dark:text-purple-200 cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>保存する</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
