import React, { useState } from 'react';
import {
  Loader2,
  LogIn,
  UserPlus,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Sun,
  Moon,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import {
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
  sendResetPasswordEmail,
} from '../firebase';
import { ThemeMode } from '../types';
import heroLightImg from '../assets/images/leapest_academy_hero_light_1798199899794.jpg';
import heroDarkImg from '../assets/images/leapest_academy_hero_dark_1798199899217.jpg';

type AuthMode = 'login' | 'signup' | 'reset';

interface AuthGateScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'ログインがキャンセルされました。もう一度お試しください。';
    case 'auth/popup-blocked':
      return 'ポップアップがブロックされました。ブラウザのポップアップ許可を有効にして再度お試しください。';
    case 'auth/unauthorized-domain':
      return `このドメイン（${host || '現在のURL'}）がFirebase Authenticationの「承認済みドメイン」に登録されていません。（${code}）`;
    case 'auth/invalid-email':
      return 'メールアドレスの形式が正しくありません。';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'メールアドレスまたはパスワードが正しくありません。';
    case 'auth/email-already-in-use':
      return 'このメールアドレスは既に登録されています。「ログイン」からサインインしてください。';
    case 'auth/weak-password':
      return 'パスワードは6文字以上で入力してください。';
    case 'auth/too-many-requests':
      return '試行回数が多すぎます。しばらく時間をおいてから再度お試しください。';
    case 'auth/operation-not-allowed':
      return `Firebaseコンソールで対象のログインプロバイダが有効になっていません。（${code}）`;
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
    case 'auth/configuration-not-found':
      return `Firebase設定が無効、または正しく紐付けられていません。（${code}）`;
    case 'auth/network-request-failed':
      return 'ネットワーク接続を確認してもう一度お試しください。';
    default:
      return err instanceof Error
        ? `認証に失敗しました${code ? `（${code}）` : ''}: ${err.message}`
        : '認証に失敗しました。再度お試しください。';
  }
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({ theme, onToggleTheme }) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const isBusy = isGoogleLoading || isEmailLoading;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleGoogleSignIn = async () => {
    if (isBusy) return;
    setIsGoogleLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('有効なメールアドレスを入力してください。');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setErrorMsg('パスワードは6文字以上で入力してください。');
      return;
    }

    if (mode === 'signup' && password !== confirmPassword) {
      setErrorMsg('確認用パスワードが一致しません。');
      return;
    }

    setIsEmailLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(trimmedEmail, password);
      } else if (mode === 'signup') {
        await signUpWithEmail(trimmedEmail, password);
        setInfoMsg('アカウントを作成しました。確認メールを送信しましたのでご確認ください。');
      } else {
        await sendResetPasswordEmail(trimmedEmail);
        setInfoMsg('パスワード再設定用のメールを送信しました。受信箱をご確認ください。');
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsEmailLoading(false);
    }
  };

  return (
    <div className="min-h-screen warm-canvas-bg flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Subtle Academy Castle Sky Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={theme === 'dark' ? heroDarkImg : heroLightImg}
          alt=""
          className="w-full h-full object-cover object-right opacity-80 dark:opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#F4F2FA] via-[#F4F2FA]/70 to-transparent dark:from-[#141026] dark:via-[#141026]/75 dark:to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#F4F2FA]/90 dark:to-[#141026]/90" />
      </div>

      {/* Subtle theme toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        className="fixed top-4 right-4 z-20 w-10 h-10 rounded-full bg-white/85 dark:bg-[#231B42]/85 border border-purple-200/75 dark:border-purple-400/20 text-[#594E78] dark:text-amber-300 shadow-sm hover:border-purple-400/60 flex items-center justify-center transition cursor-pointer backdrop-blur-md"
        aria-label="テーマ切替"
        title="テーマ切替"
      >
        {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
      </button>

      <div className="relative z-10 w-full max-w-md leapest-card rounded-[30px] p-6 sm:p-8 space-y-5">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="w-16 h-16 rounded-2xl overflow-hidden shadow-md ring-1 ring-purple-200/80 dark:ring-purple-400/30 bg-white dark:bg-[#231B42] p-0.5">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="LEAPEST ロゴ"
              className="w-full h-full rounded-[14px] object-cover"
            />
          </div>
          <div className="space-y-1">
            <h1 className="flex flex-col items-center leading-none text-[#281C4A] dark:text-white">
              <span className="text-[10px] font-bold tracking-[0.22em] text-purple-500 dark:text-purple-300/85 mb-0.5">
                LEAPEST
              </span>
              <span className="text-2xl font-extrabold tracking-[0.08em]">
                リーペスト
              </span>
            </h1>
            <p className="text-xs font-semibold text-[#645785] dark:text-[#BFB5DB] pt-0.5">
              必修英単語2300 タイマー＆英語学習スタジオ
            </p>
          </div>
        </div>

        {/* Google Sign-In Button */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isBusy}
          className="w-full py-3 px-4 rounded-2xl bg-white dark:bg-[#23193A] hover:bg-purple-50 dark:hover:bg-[#2B1F47] border border-purple-200 dark:border-purple-700/80 text-[#241738] dark:text-purple-50 font-extrabold text-sm shadow-sm flex items-center justify-center gap-2.5 transition disabled:opacity-60 cursor-pointer"
        >
          {isGoogleLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-purple-600 dark:text-purple-300" />
              <span>Googleで認証中...</span>
            </>
          ) : (
            <>
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>Googleでログイン</span>
            </>
          )}
        </button>

        {/* Divider */}
        <div className="flex items-center gap-3 text-[11px] font-bold text-[#8C79A8] dark:text-purple-400">
          <div className="flex-1 h-px bg-purple-200/80 dark:bg-purple-800/60" />
          <span>またはメールで認証</span>
          <div className="flex-1 h-px bg-purple-200/80 dark:bg-purple-800/60" />
        </div>

        {/* Email Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-purple-50 dark:bg-[#23193A] border border-purple-200/70 dark:border-purple-800/50">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              mode === 'login'
                ? 'bg-white dark:bg-[#1B1330] text-purple-700 dark:text-purple-100 shadow-sm'
                : 'text-[#6D5B8A] dark:text-purple-300/75 hover:text-purple-700'
            }`}
          >
            ログイン
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              mode === 'signup'
                ? 'bg-white dark:bg-[#1B1330] text-purple-700 dark:text-purple-100 shadow-sm'
                : 'text-[#6D5B8A] dark:text-purple-300/75 hover:text-purple-700'
            }`}
          >
            新規登録
          </button>
        </div>

        {/* Error / Success notices */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div
            role="status"
            className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-200 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{infoMsg}</span>
          </div>
        )}

        {/* Email & Password Form */}
        <form onSubmit={handleEmailSubmit} className="space-y-3" noValidate>
          <div className="space-y-1">
            <label
              htmlFor="auth-email"
              className="block text-[11px] font-extrabold text-[#4B3A69] dark:text-purple-200"
            >
              メールアドレス
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#8C79A8] dark:text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="example@email.com"
                disabled={isBusy}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#140E22] text-sm text-[#241738] dark:text-purple-50 placeholder:text-purple-300 dark:placeholder:text-purple-600 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div className="space-y-1">
              <label
                htmlFor="auth-password"
                className="block text-[11px] font-extrabold text-[#4B3A69] dark:text-purple-200"
              >
                パスワード{mode === 'signup' ? '（6文字以上）' : ''}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8C79A8] dark:text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={isBusy}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#140E22] text-sm text-[#241738] dark:text-purple-50 placeholder:text-purple-300 dark:placeholder:text-purple-600 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(prev => !prev)}
                  className="p-1.5 text-[#8C79A8] dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label={showPassword ? 'パスワードを隠す' : 'パスワードを表示'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {mode === 'signup' && (
            <div className="space-y-1">
              <label
                htmlFor="auth-password-confirm"
                className="block text-[11px] font-extrabold text-[#4B3A69] dark:text-purple-200"
              >
                パスワード（確認用）
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8C79A8] dark:text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={isBusy}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#140E22] text-sm text-[#241738] dark:text-purple-50 placeholder:text-purple-300 dark:placeholder:text-purple-600 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="w-full py-3 px-4 rounded-2xl bg-purple-600 hover:bg-purple-500 active:scale-[0.99] text-white font-extrabold text-sm shadow-lg shadow-purple-600/20 flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
          >
            {isEmailLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>処理中...</span>
              </>
            ) : mode === 'login' ? (
              <>
                <LogIn className="w-4 h-4" />
                <span>メールでログイン</span>
              </>
            ) : mode === 'signup' ? (
              <>
                <UserPlus className="w-4 h-4" />
                <span>アカウントを作成</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                <span>再設定メールを送信</span>
              </>
            )}
          </button>
        </form>

        {/* Secondary mode links */}
        <div className="flex items-center justify-center text-xs">
          {mode === 'reset' ? (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
            >
              ログイン画面に戻る
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('reset')}
              className="font-bold text-[#6D5B8A] dark:text-purple-300/80 hover:text-purple-700 dark:hover:text-purple-200 hover:underline cursor-pointer"
            >
              パスワードをお忘れの方はこちら
            </button>
          )}
        </div>

        <div className="rounded-2xl bg-purple-50/70 dark:bg-[#23193A]/70 border border-purple-200/70 dark:border-purple-800/50 p-3 space-y-1.5 text-[11px] text-[#5D4B7A] dark:text-purple-200/85">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Googleアカウントまたはメールアドレスのどちらでもログインできます。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
