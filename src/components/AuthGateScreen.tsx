import React, { useState } from 'react';
import { Loader2, LogIn, AlertCircle, ShieldCheck, Sun, Moon, PenTool } from 'lucide-react';
import { signInWithGoogle } from '../firebase';
import { ThemeMode } from '../types';

interface AuthGateScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({ theme, onToggleTheme }) => {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('ログインがキャンセルされました。もう一度ボタンを押してください。');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'ポップアップがブロックされました。ブラウザのポップアップ許可を有効にしてから再度お試しください。'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          `このドメイン（${host || '現在のURL'}）がFirebase Authenticationの「承認済みドメイン」に登録されていないためログインできません。AI StudioでFirebaseをセットアップするか、Firebaseコンソールでドメインを追加してください。（${code}）`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          `Firebase AuthenticationでGoogleログインプロバイダが有効になっていません。（${code}）`
        );
      } else if (
        code === 'auth/invalid-api-key' ||
        code === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.' ||
        code === 'auth/configuration-not-found'
      ) {
        setErrorMsg(
          `Firebase設定が無効、またはこのアプリに正しく紐付けられていません。AI StudioでFirebaseを再セットアップしてください。（${code}）`
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('ネットワーク接続を確認してもう一度お試しください。');
      } else {
        setErrorMsg(
          err instanceof Error
            ? `ログインに失敗しました${code ? `（${code}）` : ''}: ${err.message}`
            : 'Googleログインに失敗しました。再度お試しください。'
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen warm-canvas-bg flex flex-col items-center justify-center p-4 sm:p-6 relative">
      {/* Subtle theme toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        className="fixed top-4 right-4 p-2.5 rounded-2xl bg-white/85 dark:bg-[#1E1535]/90 border border-purple-200/80 dark:border-purple-800/60 text-purple-700 dark:text-purple-200 shadow-sm hover:border-purple-400 transition cursor-pointer"
        aria-label="テーマ切替"
        title="テーマ切替"
      >
        {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
      </button>

      <div className="w-full max-w-md rounded-3xl bg-white/95 dark:bg-[#1B1330]/95 border border-[#C9A45C]/55 dark:border-purple-800/70 shadow-2xl p-6 sm:p-8 space-y-6 backdrop-blur-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="relative">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-20 h-20 rounded-full object-cover border-2 border-[#C9A45C]/80 shadow-lg"
            />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#241738] dark:text-white font-editorial">
              Leapest
            </h1>
            <p className="text-xs font-bold text-[#6D5B8A] dark:text-purple-300/85">
              必修英単語2300 タイマー＆英語学習スタジオ
            </p>
          </div>
        </div>

        {/* Concise Feature Highlights */}
        <div className="rounded-2xl bg-purple-50/75 dark:bg-[#23193A]/80 border border-purple-200/70 dark:border-purple-800/50 p-4 space-y-2.5 text-xs text-[#3D2B5A] dark:text-purple-100">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              すべての機能をご利用いただくには、Googleアカウントでのログインが必要です。
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <PenTool className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              手書き学習データ（1画32点・高精度）と認識モデルはFirebase Firestoreで安全に同期されます。
            </p>
          </div>
        </div>

        {/* Error notice */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {/* Primary Google Sign-In Button */}
        <button
          type="button"
          onClick={handleSignIn}
          disabled={isSigningIn}
          className="w-full py-3.5 px-4 rounded-2xl bg-purple-600 hover:bg-purple-500 active:scale-[0.99] text-white font-extrabold text-sm shadow-lg shadow-purple-600/20 flex items-center justify-center gap-2.5 transition disabled:opacity-60 cursor-pointer"
        >
          {isSigningIn ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Googleで認証中...</span>
            </>
          ) : (
            <>
              <LogIn className="w-4 h-4" />
              <span>Googleアカウントでログイン</span>
            </>
          )}
        </button>

        <p className="text-[11px] text-center text-[#6D5B8A] dark:text-purple-300/70 leading-relaxed">
          単語帳・学習履歴・ノートは引き続き端末内に保存され、手書きデータと認識モデルのみFirebaseと同期します。
        </p>
      </div>
    </div>
  );
};
