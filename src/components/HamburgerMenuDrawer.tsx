import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Play,
  BookOpen,
  Gamepad2,
  BarChart3,
  History,
  Settings,
  Shield,
  RefreshCw,
  Sun,
  Moon,
  Crown,
  Trophy,
  HelpCircle,
  ClipboardCheck,
  UserCircle2,
  Calendar,
  Palette,
  Puzzle,
  ArrowLeftRight,
  Table2,
  Users,
  Search,
  Zap,
  FileDown,
  BookOpenCheck,
  QrCode,
  Layers,
  NotebookPen,
  Send,
  LogOut,
  BookMarked,
} from 'lucide-react';
import { ThemeMode } from '../types';

interface HamburgerMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onStartTimer: () => void;
  onOpenWordbook: () => void;
  onOpenIdioms?: () => void;
  onOpenSyntax?: () => void;
  onOpenQuickSearch?: () => void;
  onOpenSpeedReview?: () => void;
  onOpenPdfQuiz?: () => void;
  onOpenTransfer?: () => void;
  onOpenEtymology?: () => void;
  onOpenConfusable?: () => void;
  onOpenIrregularVerbs?: () => void;
  onOpenPronouns?: () => void;
  onOpenGrammar?: () => void;
  onOpenNotebook?: () => void;
  onOpenQuiz: () => void;
  onOpenExam: () => void;
  onOpenProfile: () => void;
  onOpenExamCountdown: () => void;
  onOpenLeaderboard: () => void;
  onOpenDashboard: () => void;
  onOpenHistory: () => void;
  onOpenSettings: (tab?: 'appearance' | 'display' | 'time' | 'range' | 'audio') => void;
  onOpenAdmin: () => void;
  onOpenHandwritingCollect?: () => void;
  onOpenWordTips?: () => void;
  onOpenGuide?: () => void;
  onSyncSheet?: () => void;
  isSyncingSheet?: boolean;
  rankTitle: string;
  level: number;
  xp: number;
  masteredCount: number;
  totalWordsCount: number;
  userEmail?: string | null;
  userDisplayName?: string | null;
  userPhotoUrl?: string | null;
  onSignOut?: () => void;
}

export const HamburgerMenuDrawer: React.FC<HamburgerMenuDrawerProps> = ({
  isOpen,
  onClose,
  theme,
  onToggleTheme,
  onStartTimer,
  onOpenWordbook,
  onOpenIdioms,
  onOpenSyntax,
  onOpenQuickSearch,
  onOpenSpeedReview,
  onOpenPdfQuiz,
  onOpenTransfer,
  onOpenEtymology,
  onOpenConfusable,
  onOpenIrregularVerbs,
  onOpenPronouns,
  onOpenGrammar,
  onOpenNotebook,
  onOpenQuiz,
  onOpenExam,
  onOpenProfile,
  onOpenExamCountdown,
  onOpenLeaderboard,
  onOpenDashboard,
  onOpenHistory,
  onOpenSettings,
  onOpenAdmin,
  onOpenHandwritingCollect,
  onOpenWordTips,
  onOpenGuide,
  onSyncSheet,
  isSyncingSheet = false,
  rankTitle,
  level,
  xp,
  masteredCount,
  totalWordsCount,
  userEmail,
  userDisplayName,
  userPhotoUrl,
  onSignOut,
}) => {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
    } else if (shouldRender) {
      setIsClosing(true);
      const timer = setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, 520);
      return () => clearTimeout(timer);
    }
  }, [isOpen, shouldRender]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!shouldRender || typeof document === 'undefined') return null;

  const navigate = (fn: () => void) => {
    onClose();
    fn();
  };

  const studyRooms = [
    {
      label: 'タイマー',
      icon: Play,
      onClick: () => navigate(onStartTimer),
      highlight: true,
    },
    {
      label: '単語図鑑',
      icon: BookOpen,
      onClick: () => navigate(onOpenWordbook),
    },
    ...(onOpenIdioms
      ? [
          {
            label: '英熟語帳',
            icon: Zap,
            onClick: () => navigate(onOpenIdioms),
          },
        ]
      : []),
    ...(onOpenSyntax
      ? [
          {
            label: '英語構文帳',
            icon: Layers,
            onClick: () => navigate(onOpenSyntax),
          },
        ]
      : []),
    ...(onOpenGrammar
      ? [
          {
            label: '論表例文',
            icon: BookOpenCheck,
            onClick: () => navigate(onOpenGrammar),
          },
        ]
      : []),
    ...(onOpenNotebook
      ? [
          {
            label: '手書きノート',
            icon: NotebookPen,
            onClick: () => navigate(onOpenNotebook),
          },
        ]
      : []),
    {
      label: 'クエスト',
      icon: Gamepad2,
      onClick: () => navigate(onOpenQuiz),
    },
    {
      label: '本番模試',
      icon: ClipboardCheck,
      onClick: () => navigate(onOpenExam),
    },
    ...(onOpenSpeedReview
      ? [
          {
            label: '10問復習',
            icon: Zap,
            onClick: () => navigate(onOpenSpeedReview),
          },
        ]
      : []),
    ...(onOpenWordTips
      ? [
          {
            label: '配信メモ',
            icon: BookMarked,
            onClick: () => navigate(onOpenWordTips),
          },
        ]
      : []),
  ];

  const recordDestinations = [
    {
      label: 'マイページ',
      icon: UserCircle2,
      onClick: () => navigate(onOpenProfile),
    },
    ...(onOpenTransfer
      ? [
          {
            label: 'QR引き継ぎ',
            icon: QrCode,
            onClick: () => navigate(onOpenTransfer),
          },
        ]
      : []),
    {
      label: '統計グラフ',
      icon: BarChart3,
      onClick: () => navigate(onOpenDashboard),
    },
    {
      label: '学習履歴',
      icon: History,
      onClick: () => navigate(onOpenHistory),
    },
    {
      label: 'ランキング',
      icon: Trophy,
      onClick: () => navigate(onOpenLeaderboard),
    },
    {
      label: '試験日設定',
      icon: Calendar,
      onClick: () => navigate(onOpenExamCountdown),
    },
  ];

  return createPortal(
    <div
      className={`fixed inset-0 z-[70] flex justify-end bg-[#170F26]/65 dark:bg-black/80 backdrop-blur-sm ${
        isClosing ? 'animate-backdrop-fade-out pointer-events-none' : 'animate-backdrop-fade'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="機能・メニュー"
      onClick={onClose}
    >
      <aside
        onClick={e => e.stopPropagation()}
        className={`relative w-full max-w-xs sm:max-w-sm h-dvh bg-[#FAF7FF] dark:bg-[#140E22] border-l border-[#C9A45C]/45 dark:border-[#C9A45C]/30 shadow-2xl flex flex-col overflow-hidden ${
          isClosing ? 'animate-drawer-slide-out' : 'animate-drawer-slide-in'
        }`}
      >
        {/* Drawer Header */}
        <div className="relative z-10 flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-purple-200/80 dark:border-purple-900/50 bg-white/95 dark:bg-[#1B1330]/95">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-8 h-8 rounded-full object-cover border border-[#C9A45C]/70"
            />
            <div>
              <div className="text-sm font-extrabold tracking-tight text-[#241738] dark:text-white">
                Leapest メニュー
              </div>
              <div className="text-[11px] text-[#6D5B8A] dark:text-purple-300/80">
                学習ルーム・ツール・引き継ぎ
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#5D4B7A] dark:text-purple-200 transition cursor-pointer"
            aria-label="メニューを閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="relative z-10 flex-1 overflow-y-auto p-4 space-y-5">
          {/* Adventurer Summary Card */}
          <button
            type="button"
            onClick={() => navigate(onOpenProfile)}
            className="w-full rounded-2xl border border-[#C9A45C]/45 bg-white dark:bg-[#1E1535] hover:border-[#C9A45C] p-3.5 shadow-sm flex items-center justify-between transition cursor-pointer text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-[#B89042] text-white shrink-0">
                <Crown className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#241738] dark:text-white truncate">
                  {rankTitle}
                </div>
                <div className="text-[11px] font-mono text-[#7C602B] dark:text-[#E4C988] tabular-nums">
                  Lv.{level} · {xp.toLocaleString()} XP
                </div>
              </div>
            </div>
            <div className="text-right font-mono tabular-nums shrink-0">
              <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                {masteredCount} / {totalWordsCount}
              </div>
              <div className="text-[10px] text-[#5D4B7A] dark:text-purple-300/70">暗記済み</div>
            </div>
          </button>

          {/* Group 1: Main Learning Rooms */}
          <div className="space-y-2">
            <div className="text-[11px] font-extrabold text-[#8C6D32] dark:text-[#E4C988] px-0.5">
              1. メイン学習ルーム
            </div>
            <div className="grid grid-cols-3 gap-2">
              {studyRooms.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className={`p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition cursor-pointer ${
                      item.highlight
                        ? 'bg-purple-600 hover:bg-purple-500 border-purple-600 text-white shadow-sm'
                        : 'bg-white dark:bg-[#1E1535] border-purple-200/90 dark:border-purple-800/60 hover:border-[#C9A45C] text-[#241738] dark:text-white'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        item.highlight
                          ? 'bg-white/20 text-white'
                          : 'bg-purple-50 dark:bg-[#271C42] text-purple-700 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800/50'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-extrabold leading-tight whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group 2: Quick Tools & Lexical Reference */}
          <div className="space-y-2 pt-3 border-t border-purple-200/70 dark:border-purple-900/50">
            <div className="text-[11px] font-extrabold text-[#8C6D32] dark:text-[#E4C988] px-0.5">
              2. 検索・PDF作成・暗記資料
            </div>
            <div className="grid grid-cols-2 gap-2">
              {onOpenQuickSearch && (
                <button
                  type="button"
                  onClick={() => navigate(onOpenQuickSearch)}
                  className="p-2.5 rounded-xl border border-purple-200/90 dark:border-purple-800/60 bg-purple-50/75 dark:bg-[#23193A] hover:border-purple-400 flex items-center gap-2 text-xs font-extrabold text-purple-900 dark:text-purple-100 transition cursor-pointer text-left"
                >
                  <Search className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>単語即検索</span>
                </button>
              )}
              {onOpenPdfQuiz && (
                <button
                  type="button"
                  onClick={() => navigate(onOpenPdfQuiz)}
                  className="p-2.5 rounded-xl border border-purple-200/90 dark:border-purple-800/60 bg-purple-50/75 dark:bg-[#23193A] hover:border-purple-400 flex items-center gap-2 text-xs font-extrabold text-purple-900 dark:text-purple-100 transition cursor-pointer text-left"
                >
                  <FileDown className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>PDF・小テスト</span>
                </button>
              )}
              {onOpenEtymology && (
                <button
                  type="button"
                  onClick={() => navigate(onOpenEtymology)}
                  className="p-2.5 rounded-xl border border-purple-200/90 dark:border-purple-800/60 bg-white dark:bg-[#1E1535] hover:border-[#C9A45C] flex items-center gap-2 text-[11px] font-extrabold text-[#241738] dark:text-white transition cursor-pointer text-left"
                >
                  <Puzzle className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>語源・接辞</span>
                </button>
              )}
              {onOpenConfusable && (
                <button
                  type="button"
                  onClick={() => navigate(onOpenConfusable)}
                  className="p-2.5 rounded-xl border border-purple-200/90 dark:border-purple-800/60 bg-white dark:bg-[#1E1535] hover:border-[#C9A45C] flex items-center gap-2 text-[11px] font-extrabold text-[#241738] dark:text-white transition cursor-pointer text-left"
                >
                  <ArrowLeftRight className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>似た単語比較</span>
                </button>
              )}
              {onOpenIrregularVerbs && (
                <button
                  type="button"
                  onClick={() => navigate(onOpenIrregularVerbs)}
                  className="p-2.5 rounded-xl border border-purple-200/90 dark:border-purple-800/60 bg-white dark:bg-[#1E1535] hover:border-[#C9A45C] flex items-center gap-2 text-[11px] font-extrabold text-[#241738] dark:text-white transition cursor-pointer text-left"
                >
                  <Table2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>不規則動詞</span>
                </button>
              )}
              {onOpenPronouns && (
                <button
                  type="button"
                  onClick={() => navigate(onOpenPronouns)}
                  className="p-2.5 rounded-xl border border-purple-200/90 dark:border-purple-800/60 bg-white dark:bg-[#1E1535] hover:border-[#C9A45C] flex items-center gap-2 text-[11px] font-extrabold text-[#241738] dark:text-white transition cursor-pointer text-left"
                >
                  <Users className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>人称代名詞</span>
                </button>
              )}
            </div>
          </div>

          {/* Group 3: Progress, Transfer & System Settings */}
          <div className="space-y-2.5 pt-3 border-t border-purple-200/70 dark:border-purple-900/50">
            <div className="text-[11px] font-extrabold text-[#6D5B8A] dark:text-purple-300/80 px-0.5">
              3. 記録・データ引き継ぎ・設定
            </div>

            <div className="grid grid-cols-3 gap-2">
              {recordDestinations.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="p-2.5 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white dark:bg-[#1E1535] hover:border-purple-400 flex flex-col items-center gap-1.5 text-[11px] font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => navigate(() => onOpenSettings('appearance'))}
                className="p-2 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white dark:bg-[#1E1535] hover:border-purple-400 flex flex-col items-center gap-1 text-[10px] font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
                title="外観・テーマ設定"
              >
                <Palette className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>外観</span>
              </button>

              <button
                type="button"
                onClick={() => navigate(() => onOpenSettings('display'))}
                className="p-2 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white dark:bg-[#1E1535] hover:border-purple-400 flex flex-col items-center gap-1 text-[10px] font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
                title="詳細設定"
              >
                <Settings className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>設定</span>
              </button>

              {onSyncSheet && (
                <button
                  type="button"
                  onClick={onSyncSheet}
                  disabled={isSyncingSheet}
                  className="p-2 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white dark:bg-[#1E1535] hover:border-purple-400 flex flex-col items-center gap-1 text-[10px] font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
                  title="スプレッドシート同期"
                >
                  <RefreshCw className={`w-4 h-4 text-purple-600 dark:text-purple-400 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                  <span>同期</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleTheme}
                className="p-2 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white dark:bg-[#1E1535] hover:border-purple-400 flex flex-col items-center gap-1 text-[10px] font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
                title="テーマ切替"
              >
                {theme === 'light' ? (
                  <Moon className="w-4 h-4 text-purple-600" />
                ) : (
                  <Sun className="w-4 h-4 text-purple-300" />
                )}
                <span>{theme === 'light' ? '濃紫' : '淡紫'}</span>
              </button>

              {onOpenGuide && (
                <button
                  type="button"
                  onClick={() => navigate(onOpenGuide)}
                  className="p-2 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white dark:bg-[#1E1535] hover:border-purple-400 flex flex-col items-center gap-1 text-[10px] font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
                  title="初回利用ガイド"
                >
                  <HelpCircle className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>ガイド</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => navigate(onOpenAdmin)}
                className="p-2 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white dark:bg-[#1E1535] hover:border-purple-400 flex flex-col items-center gap-1 text-[10px] font-bold text-[#5D4B7A] dark:text-purple-200 transition cursor-pointer"
                title="管理者コンソール"
              >
                <Shield className="w-4 h-4 text-purple-500 dark:text-purple-400" />
                <span>管理</span>
              </button>

              {onOpenHandwritingCollect && (
                <button
                  type="button"
                  onClick={() => navigate(onOpenHandwritingCollect)}
                  className="col-span-3 p-2.5 rounded-xl border border-emerald-400/70 bg-emerald-50/85 dark:bg-emerald-950/40 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/45 flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-emerald-800 dark:text-emerald-200 transition cursor-pointer"
                  title="1文字ずつ書いて1画32点の手書きデータをFirebase（＋シート併用）へ送信"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>手書きデータ協力（32点・クラウド送信）</span>
                </button>
              )}
            </div>

            {(userEmail || onSignOut) && (
              <div className="pt-2 border-t border-purple-200/70 dark:border-purple-900/50 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {userPhotoUrl ? (
                    <img
                      src={userPhotoUrl}
                      alt={userDisplayName || userEmail || 'ユーザー'}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover border border-purple-300/70 shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-purple-100 dark:bg-purple-900/50 flex items-center justify-center text-purple-700 dark:text-purple-200 shrink-0">
                      <UserCircle2 className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    {userDisplayName && (
                      <div className="text-[11px] font-extrabold text-[#241738] dark:text-white truncate">
                        {userDisplayName}
                      </div>
                    )}
                    {userEmail && (
                      <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/75 truncate">
                        {userEmail}
                      </div>
                    )}
                  </div>
                </div>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSignOut();
                    }}
                    className="px-2.5 py-1.5 rounded-xl border border-rose-300/80 dark:border-rose-800/60 bg-white dark:bg-[#1E1535] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-[10px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
                    title="ログアウト"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>ログアウト</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>,
    document.body
  );
};
