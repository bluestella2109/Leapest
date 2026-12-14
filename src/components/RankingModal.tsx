import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Trophy,
  User,
  TrendingUp,
  Activity,
  Edit3,
  LogIn,
  LogOut,
  Globe,
  Brain,
  AlertCircle
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { UserLearningProfile } from '../types';
import {
  CloudLeaderboardDoc,
  buildMergedLeaderboard,
  getUserRankingSummaryFromList,
} from '../utils/ranking';
import { getUserProfile, formatDurationHuman } from '../utils/history';

interface RankingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenNicknameModal: () => void;
  cloudEntries: CloudLeaderboardDoc[];
  firebaseUser: FirebaseUser | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  isSyncingCloud?: boolean;
  cloudError?: string | null;
  currentSessionElapsed?: number;
}

export const RankingModal: React.FC<RankingModalProps> = ({
  isOpen,
  onClose,
  onOpenNicknameModal,
  cloudEntries,
  firebaseUser,
  onGoogleSignIn,
  onGoogleSignOut,
  isSyncingCloud = false,
  cloudError = null,
  currentSessionElapsed = 0,
}) => {
  const [rankingMode, setRankingMode] = useState<'total' | 'today' | 'quiz'>('total');
  const [profile, setProfile] = useState<UserLearningProfile>(() => getUserProfile());
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setProfile(getUserProfile());
    }
  }, [isOpen, cloudEntries]);

  const leaderboard = useMemo(
    () => buildMergedLeaderboard(cloudEntries, rankingMode, currentSessionElapsed, firebaseUser?.uid),
    [cloudEntries, rankingMode, currentSessionElapsed, firebaseUser?.uid]
  );

  const userSummary = useMemo(
    () => getUserRankingSummaryFromList(leaderboard, rankingMode),
    [leaderboard, rankingMode]
  );

  if (!isOpen) return null;

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await onGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center font-bold shadow-md">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-editorial text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  リアルタイム学習ランキング
                </h2>
                <span className="flex items-center gap-1.5 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>LIVE同期中 ({cloudEntries.length}名参加)</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                他ユーザーの学習状況・クイズ記録とリアルタイムで同期されます
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Cloud Sync Banner */}
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              firebaseUser
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70'
                : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70'
            }`}
          >
            <div className="flex items-start gap-3 text-xs">
              <Globe
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  firebaseUser ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <div>
                {firebaseUser ? (
                  <>
                    <div className="font-bold text-emerald-900 dark:text-emerald-200">
                      リアルタイム同期 ON（{firebaseUser.displayName || firebaseUser.email}）
                    </div>
                    <p className="text-emerald-700 dark:text-emerald-400 mt-0.5">
                      あなたの記録はリアルタイムで他の学習者のランキングに共有されています。
                    </p>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-amber-900 dark:text-amber-200">
                      Googleでログインすると自分の記録をクラウド同期できます
                    </div>
                    <p className="text-amber-700 dark:text-amber-400 mt-0.5">
                      閲覧はログイン不要ですが、他の人にあなたの記録をリアルタイム表示するにはサインインが必要です。
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2">
              {firebaseUser ? (
                <button
                  onClick={onGoogleSignOut}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>サインアウト</span>
                </button>
              ) : (
                <button
                  onClick={handleSignIn}
                  disabled={signingIn || isSyncingCloud}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-400 hover:opacity-90 disabled:opacity-50 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{signingIn ? '接続中...' : 'Googleで同期する'}</span>
                </button>
              )}
            </div>
          </div>

          {cloudError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{cloudError}</span>
            </div>
          )}

          {/* User Rank Card & Gap Banner */}
          <div className="bg-gradient-to-br from-slate-50 to-amber-50/40 dark:from-slate-900 dark:to-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">あなたの現在の順位</span>
                  {profile.nickname ? (
                    <button
                      onClick={onOpenNicknameModal}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                      title="ニックネームを変更"
                    >
                      <User className="w-3 h-3" />
                      <span>{profile.nickname}</span>
                      <Edit3 className="w-2.5 h-2.5 text-slate-400" />
                    </button>
                  ) : (
                    <button
                      onClick={onOpenNicknameModal}
                      className="inline-flex items-center gap-1 text-xs text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-2.5 py-0.5 rounded-lg font-bold cursor-pointer"
                    >
                      <span>ニックネーム未登録（登録する）</span>
                    </button>
                  )}
                </div>

                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white font-mono tracking-tight">
                    {userSummary.rank}
                    <span className="text-base font-normal text-slate-500 dark:text-slate-400 ml-1">位</span>
                  </span>
                  <span className="text-xs text-slate-500 font-mono">
                    / {userSummary.totalParticipants}人中
                  </span>
                </div>
              </div>

              {/* Status / Gap Callout */}
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:max-w-xs text-xs space-y-1 shadow-xs">
                {userSummary.rank === 1 ? (
                  <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold">
                    <Trophy className="w-4 h-4" />
                    <span>現在第1位！トップを快走中</span>
                  </div>
                ) : userSummary.gapToNextSeconds ? (
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                      <span>次の順位 ({userSummary.rank - 1}位) まであと:</span>
                    </div>
                    <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                      {rankingMode === 'quiz'
                        ? `${userSummary.gapToNextSeconds.toLocaleString()} pt`
                        : formatDurationHuman(userSummary.gapToNextSeconds)}
                      {userSummary.nextPeerNickname && (
                        <span className="text-[11px] font-normal text-slate-500 ml-1">
                          ({userSummary.nextPeerNickname})
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500">タイマーやクイズで記録を伸ばしましょう！</div>
                )}
                <div className="text-[11px] text-slate-500 font-mono">
                  あなたの記録:{' '}
                  {rankingMode === 'quiz'
                    ? `${userSummary.userTimeSeconds.toLocaleString()} pt`
                    : formatDurationHuman(userSummary.userTimeSeconds)}
                </div>
              </div>
            </div>
          </div>

          {/* Mode Switch Tabs */}
          <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {[
                { id: 'total' as const, label: '累計学習時間' },
                { id: 'today' as const, label: '本日の学習時間' },
                { id: 'quiz' as const, label: 'クイズ最高スコア' },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setRankingMode(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    rankingMode === tab.id
                      ? 'bg-white dark:bg-amber-400 text-slate-900 dark:text-slate-950 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Activity className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
              <span>リアルタイム自動反映</span>
            </div>
          </div>

          {/* Leaderboard Cards */}
          <div className="space-y-2">
            {leaderboard.map(item => {
              const displayValue =
                rankingMode === 'total'
                  ? formatDurationHuman(item.totalStudySeconds)
                  : rankingMode === 'today'
                  ? formatDurationHuman(item.todayStudySeconds)
                  : `${(item.quizBestScore || 0).toLocaleString()} pt`;

              let rankBadge = (
                <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                  {item.rank}
                </span>
              );

              if (item.rank === 1) {
                rankBadge = (
                  <span className="w-8 h-8 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center shadow-sm shrink-0">
                    🥇
                  </span>
                );
              } else if (item.rank === 2) {
                rankBadge = (
                  <span className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-300 text-slate-900 font-bold text-sm flex items-center justify-center shadow-sm shrink-0">
                    🥈
                  </span>
                );
              } else if (item.rank === 3) {
                rankBadge = (
                  <span className="w-8 h-8 rounded-xl bg-amber-700 text-white font-bold text-sm flex items-center justify-center shadow-sm shrink-0">
                    🥉
                  </span>
                );
              }

              return (
                <div
                  key={item.userId}
                  className={`p-3.5 rounded-2xl flex items-center justify-between transition gap-3 border ${
                    item.isCurrentUser
                      ? 'bg-amber-50/70 dark:bg-slate-900 border-amber-400 dark:border-amber-400/70 shadow-sm'
                      : 'bg-white dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {rankBadge}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {item.nickname}
                        </span>
                        {item.isCurrentUser && (
                          <span className="text-[10px] bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-extrabold px-1.5 py-0.5 rounded font-mono">
                            YOU
                          </span>
                        )}
                        {item.isLiveCloud && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 font-mono">
                            SYNC
                          </span>
                        )}
                        {item.badge && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hidden sm:inline-block">
                            {item.badge}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.status === 'studying' ? (
                          <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>学習中</span>
                          </span>
                        ) : item.status === 'online' ? (
                          <span>オンライン</span>
                        ) : (
                          <span>オフライン</span>
                        )}
                        <span>•</span>
                        <span>{item.wordsLearned.toLocaleString()}語</span>
                        {(item.quizBestScore || 0) > 0 && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-mono">
                              <Brain className="w-3 h-3" />
                              {(item.quizBestScore || 0).toLocaleString()}pt
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-sm sm:text-base font-bold font-mono text-slate-900 dark:text-white">
                      {displayValue}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">
                      {rankingMode === 'total' ? '累計' : rankingMode === 'today' ? '本日' : 'ベスト'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
          <button
            onClick={onOpenNicknameModal}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
          >
            <User className="w-3.5 h-3.5" />
            <span>ニックネーム変更</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-amber-400 hover:opacity-90 text-white dark:text-slate-950 text-xs font-bold transition shadow cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
