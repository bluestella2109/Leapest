import React, { useState, useEffect, useMemo } from 'react';
import { ShieldCheck, Lock, UserPlus, AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';
import {
  DEFAULT_GAS_URL,
  LeaderboardEntry,
  fetchLeaderboardData,
  getCachedRankings,
  isAdventurerPlaceholderName,
  registerLockedUsername,
} from '../utils/rankingService';

interface UsernameRegistrationModalProps {
  isOpen: boolean;
  onRegistered: (username: string) => void;
}

export const UsernameRegistrationModal: React.FC<UsernameRegistrationModalProps> = ({
  isOpen,
  onRegistered,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [existingRankings, setExistingRankings] = useState<LeaderboardEntry[]>(() =>
    getCachedRankings()
  );
  const [allowExistingName, setAllowExistingName] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchLeaderboardData(DEFAULT_GAS_URL)
      .then(list => {
        if (active && Array.isArray(list)) {
          setExistingRankings(list);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  const trimmedName = nameInput.trim();
  const isPlaceholder = trimmedName.length > 0 && isAdventurerPlaceholderName(trimmedName);

  const duplicateEntry = useMemo(() => {
    if (!trimmedName) return null;
    const lower = trimmedName.toLowerCase();
    return (
      existingRankings.find(entry => entry.username.trim().toLowerCase() === lower) || null
    );
  }, [existingRankings, trimmedName]);

  useEffect(() => {
    setAllowExistingName(false);
  }, [trimmedName]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!trimmedName) {
      setErrorMsg('ユーザー名を入力してください。');
      return;
    }
    if (trimmedName.length < 2) {
      setErrorMsg('ユーザー名は2文字以上で入力してください。');
      return;
    }
    if (trimmedName.length > 20) {
      setErrorMsg('ユーザー名は20文字以内で入力してください。');
      return;
    }
    if (isAdventurerPlaceholderName(trimmedName)) {
      setErrorMsg('「冒険者」などの仮名は使用できません。固有のユーザー名を入力してください。');
      return;
    }
    if (duplicateEntry && !allowExistingName) {
      setErrorMsg(
        '同じユーザー名がすでにランキングに登録されています。別の名前にするか、引き継ぎ確認にチェックを入れてください。'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await registerLockedUsername(trimmedName);
      onRegistered(trimmedName);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '登録に失敗しました。もう一度お試しください。'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3.5 sm:p-5 bg-[#120A21]/85 backdrop-blur-md animate-backdrop-fade"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mandatory-username-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#FAF7FF] dark:bg-[#161024] border border-[#C9A45C]/70 dark:border-[#C9A45C]/45 shadow-2xl overflow-hidden animate-modal-enter">
        {/* Header */}
        <div className="px-5 py-4 border-b border-purple-200/80 dark:border-purple-900/60 bg-purple-50/90 dark:bg-[#221836] flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-[#C9A45C] text-white shadow-sm shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-mono font-bold tracking-wider uppercase text-[#8C6D32] dark:text-[#E4C988]">
              REQUIRED SETUP · 1 DEVICE / 1 ID
            </p>
            <h2
              id="mandatory-username-title"
              className="text-base sm:text-lg font-extrabold text-[#241738] dark:text-white"
            >
              ユーザー名の登録（必須）
            </h2>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <p className="text-xs sm:text-sm leading-relaxed text-[#4E3F71] dark:text-purple-200/90">
            学習記録と学習ランキングを管理するため、最初にご自身の<strong>固有ユーザー名</strong>を登録してください。
          </p>

          <div className="rounded-2xl bg-purple-50/80 dark:bg-[#211738] border border-purple-200/80 dark:border-purple-800/60 p-3.5 space-y-2 text-[11px] sm:text-xs text-[#5D4B7A] dark:text-purple-200/85">
            <div className="flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
              <span>
                <strong>1端末・1ブラウザにつき1つのID</strong>のみ登録可能です。重複登録や仮名（「冒険者〇〇」等）の登録を防ぐため、登録後はこの端末に固定されます。
              </span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>登録後に単語やタイマーで学習を開始できます。</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mandatory-username-input"
              className="block text-xs font-bold text-[#241738] dark:text-purple-100"
            >
              プレイヤー名（2〜20文字）
            </label>
            <input
              id="mandatory-username-input"
              type="text"
              maxLength={20}
              value={nameInput}
              onChange={e => {
                setNameInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="例: ケンジ_Leapest / Sakura2026"
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#100B1C] border border-purple-300 dark:border-purple-700 text-sm font-bold text-[#241738] dark:text-white outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
            />
            {isPlaceholder && (
              <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>「冒険者」などの仮名は登録できません。</span>
              </p>
            )}
          </div>

          {duplicateEntry && !isPlaceholder && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/80 dark:bg-amber-950/30 p-3 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  「{duplicateEntry.username}」はすでにランキングに存在します（{duplicateEntry.masteredCount}語習得）。別のユーザー名を推奨します。
                </span>
              </div>
              <label className="flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-100 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allowExistingName}
                  onChange={e => {
                    setAllowExistingName(e.target.checked);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="mt-0.5 accent-purple-600"
                />
                <span>別端末・ブラウザ引き継ぎとして、この自分のユーザー名で登録する</span>
              </label>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || isPlaceholder || !trimmedName}
            className="w-full py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-sm font-extrabold shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {isSubmitting ? (
              <span>登録してランキングと同期中...</span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>このユーザー名で登録してはじめる</span>
                <Sparkles className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
