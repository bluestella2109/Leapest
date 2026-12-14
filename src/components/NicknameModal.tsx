import React, { useState, useEffect } from 'react';
import { X, User, Sparkles, Check, Dices, LogIn, Globe } from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { getUserProfile, updateUserNickname } from '../utils/history';
import { generateRandomNickname, NICKNAME_SUGGESTIONS } from '../utils/ranking';

interface NicknameModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (nickname: string) => void;
  firebaseUser?: FirebaseUser | null;
  onGoogleSignIn?: () => Promise<void>;
}

export const NicknameModal: React.FC<NicknameModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  firebaseUser = null,
  onGoogleSignIn,
}) => {
  const [nicknameInput, setNicknameInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const profile = getUserProfile();
      setNicknameInput(profile.nickname || firebaseUser?.displayName?.slice(0, 20) || '');
      setError(null);
    }
  }, [isOpen, firebaseUser]);

  if (!isOpen) return null;

  const handleRandomize = () => {
    const random = generateRandomNickname();
    setNicknameInput(random);
    setError(null);
  };

  const handleSelectSuggestion = (sug: string) => {
    setNicknameInput(sug);
    setError(null);
  };

  const handleSave = () => {
    const trimmed = nicknameInput.trim();
    if (!trimmed) {
      setError('ニックネームを入力してください');
      return;
    }
    if (trimmed.length > 20) {
      setError('ニックネームは20文字以内で入力してください');
      return;
    }

    updateUserNickname(trimmed);
    onSaved(trimmed);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 flex items-center justify-center font-bold">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-editorial text-base font-bold text-slate-900 dark:text-white tracking-tight">
                ニックネーム登録・変更
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                リアルタイムランキングに表示される名前です
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Input Box */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>ニックネーム</span>
              <span className="text-[11px] text-slate-500 font-mono">{nicknameInput.length}/20文字</span>
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                value={nicknameInput}
                onChange={e => {
                  setNicknameInput(e.target.value);
                  if (error) setError(null);
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSave();
                  }
                }}
                placeholder="例: LEAPマスター, 東大志望@高3"
                maxLength={20}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-slate-900 dark:text-white placeholder-slate-400 text-sm focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition pr-24"
                autoFocus
              />
              <button
                type="button"
                onClick={handleRandomize}
                className="absolute right-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                title="ランダム生成"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>ランダム</span>
              </button>
            </div>
            {error && <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>}
          </div>

          {/* Quick suggestions */}
          <div className="space-y-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-500" />
              <span>おすすめ候補から選ぶ</span>
            </span>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
              {NICKNAME_SUGGESTIONS.slice(0, 8).map(sug => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => handleSelectSuggestion(sug)}
                  className={`px-2.5 py-1 rounded-xl text-xs transition border cursor-pointer ${
                    nicknameInput === sug
                      ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400 font-bold'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>

          {/* Cloud status info */}
          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">表示イメージ:</span>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                  {nicknameInput.trim() || 'あなた (未設定)'}
                </span>
              </div>
            </div>

            {onGoogleSignIn && !firebaseUser && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-amber-500" />
                  <span>他ユーザーと同期するにはログイン</span>
                </span>
                <button
                  type="button"
                  onClick={onGoogleSignIn}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <LogIn className="w-3 h-3" />
                  <span>Google連携</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition cursor-pointer"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-400 hover:opacity-90 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-2 transition shadow-md cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>登録して保存</span>
          </button>
        </div>
      </div>
    </div>
  );
};
