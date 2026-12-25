import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Home,
  Library,
  FileText,
  Zap,
  Gamepad2,
  ClipboardCheck,
  NotebookPen,
  BarChart3,
  History,
  CalendarDays,
  Trophy,
  UserCircle2,
  Search,
  BookMarked,
  FileDown,
  QrCode,
  Shield,
  Settings,
  HelpCircle,
  Sun,
  Moon,
  RefreshCw,
  LogOut,
  Puzzle,
  ArrowLeftRight,
  Table2,
  Users,
  Layers,
  BookOpenCheck,
  Calendar,
} from 'lucide-react';
import { ThemeMode } from '../types';

interface HamburgerMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectHome?: () => void;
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
  onOpenTextbook?: () => void;
  onOpenNotebook?: () => void;
  onOpenQuiz: () => void;
  onOpenExam: () => void;
  onOpenProfile: () => void;
  onOpenExamCountdown: () => void;
  onOpenSchoolCalendar?: () => void;
  onOpenLeaderboard: () => void;
  onOpenDashboard: () => void;
  onOpenHistory: () => void;
  onOpenSettings: (tab?: 'appearance' | 'display' | 'time' | 'range' | 'audio') => void;
  onOpenAdmin: () => void;
  onOpenWordTips?: () => void;
  onOpenGuide?: () => void;
  onSyncSheet?: () => void;
  isSyncingSheet?: boolean;
  activeView?: string;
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
  onSelectHome,
  onStartTimer,
  onOpenWordbook,
  onOpenIdioms,
  onOpenSyntax,
  onOpenQuickSearch,
  onOpenPdfQuiz,
  onOpenTransfer,
  onOpenEtymology,
  onOpenConfusable,
  onOpenIrregularVerbs,
  onOpenPronouns,
  onOpenGrammar,
  onOpenTextbook,
  onOpenNotebook,
  onOpenQuiz,
  onOpenExam,
  onOpenProfile,
  onOpenExamCountdown,
  onOpenSchoolCalendar,
  onOpenLeaderboard,
  onOpenDashboard,
  onOpenHistory,
  onOpenSettings,
  onOpenAdmin,
  onOpenWordTips,
  onOpenGuide,
  onSyncSheet,
  isSyncingSheet = false,
  activeView,
  rankTitle,
  level,
  xp,
  masteredCount,
  totalWordsCount,
  userEmail,
  userDisplayName,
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
      }, 260);
      return () => clearTimeout(timer);
    }
  }, [isOpen, shouldRender]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!shouldRender || typeof document === 'undefined') return null;

  const navigate = (fn: () => void) => {
    onClose();
    fn();
  };

  const mainItems: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active?: boolean;
    onClick: () => void;
  }> = [
    ...(onSelectHome
      ? [{ id: 'home', label: 'ホーム', icon: Home, active: activeView === 'home', onClick: () => navigate(onSelectHome) }]
      : []),
    { id: 'wordbook', label: '学習ライブラリ', icon: Library, active: activeView === 'wordbook', onClick: () => navigate(onOpenWordbook) },
    ...(onOpenTextbook
      ? [{ id: 'textbook', label: '教科書リーダー', icon: FileText, active: activeView === 'textbook', onClick: () => navigate(onOpenTextbook) }]
      : []),
    { id: 'timer_setup', label: 'トレーニング', icon: Zap, active: activeView === 'timer_setup' || activeView === 'timer', onClick: () => navigate(onStartTimer) },
    { id: 'quiz', label: 'クエスト演習', icon: Gamepad2, active: activeView === 'quiz', onClick: () => navigate(onOpenQuiz) },
    { id: 'exam', label: '本番模試', icon: ClipboardCheck, active: activeView === 'exam', onClick: () => navigate(onOpenExam) },
    ...(onOpenNotebook
      ? [{ id: 'notebook', label: '手書きノート', icon: NotebookPen, active: activeView === 'notebook', onClick: () => navigate(onOpenNotebook) }]
      : []),
    { id: 'dashboard', label: '学習分析', icon: BarChart3, active: activeView === 'dashboard', onClick: () => navigate(onOpenDashboard) },
    { id: 'history', label: '学習履歴', icon: History, active: activeView === 'history', onClick: () => navigate(onOpenHistory) },
    ...(onOpenSchoolCalendar
      ? [{ id: 'calendar', label: '学習スケジュール', icon: CalendarDays, active: activeView === 'calendar', onClick: () => navigate(onOpenSchoolCalendar) }]
      : []),
    { id: 'leaderboard', label: 'ランキング', icon: Trophy, active: activeView === 'leaderboard', onClick: () => navigate(onOpenLeaderboard) },
    { id: 'profile', label: 'プロフィール', icon: UserCircle2, active: activeView === 'profile', onClick: () => navigate(onOpenProfile) },
    ...(onOpenQuickSearch
      ? [{ id: 'quick_search', label: '単語検索', icon: Search, active: activeView === 'quick_search', onClick: () => navigate(onOpenQuickSearch) }]
      : []),
    ...(onOpenWordTips
      ? [{ id: 'word_tips', label: '配信メモ', icon: BookMarked, active: activeView === 'word_tips', onClick: () => navigate(onOpenWordTips) }]
      : []),
    ...(onOpenPdfQuiz
      ? [{ id: 'pdf_print', label: 'PDF・小テスト', icon: FileDown, active: activeView === 'pdf_print', onClick: () => navigate(onOpenPdfQuiz) }]
      : []),
    ...(onOpenTransfer
      ? [{ id: 'transfer', label: 'データ引き継ぎ', icon: QrCode, active: activeView === 'transfer', onClick: () => navigate(onOpenTransfer) }]
      : []),
    { id: 'admin', label: '管理', icon: Shield, active: activeView === 'admin', onClick: () => navigate(onOpenAdmin) },
  ];

  const subDecks = [
    ...(onOpenIdioms ? [{ label: '英熟語', icon: Zap, onClick: () => navigate(onOpenIdioms) }] : []),
    ...(onOpenSyntax ? [{ label: '英語構文', icon: Layers, onClick: () => navigate(onOpenSyntax) }] : []),
    ...(onOpenGrammar ? [{ label: '論表例文', icon: BookOpenCheck, onClick: () => navigate(onOpenGrammar) }] : []),
    ...(onOpenEtymology ? [{ label: '語源・接辞', icon: Puzzle, onClick: () => navigate(onOpenEtymology) }] : []),
    ...(onOpenConfusable ? [{ label: '似た単語', icon: ArrowLeftRight, onClick: () => navigate(onOpenConfusable) }] : []),
    ...(onOpenIrregularVerbs ? [{ label: '不規則動詞', icon: Table2, onClick: () => navigate(onOpenIrregularVerbs) }] : []),
    ...(onOpenPronouns ? [{ label: '人称代名詞', icon: Users, onClick: () => navigate(onOpenPronouns) }] : []),
    { label: '試験日設定', icon: Calendar, onClick: () => navigate(onOpenExamCountdown) },
  ];

  return createPortal(
    <div
      className={`fixed inset-0 z-[70] flex justify-start bg-[#1E1638]/42 dark:bg-[#0B0816]/70 backdrop-blur-sm ${
        isClosing ? 'animate-backdrop-fade-out pointer-events-none' : 'animate-backdrop-fade'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="メインメニュー"
      onClick={onClose}
    >
      <aside
        onClick={e => e.stopPropagation()}
        className={`relative w-[276px] max-w-[84vw] h-dvh leapest-sidebar border-r border-purple-200/60 dark:border-purple-400/18 shadow-2xl flex flex-col overflow-hidden ${
          isClosing ? 'animate-drawer-slide-out-left' : 'animate-drawer-slide-in-left'
        }`}
      >
        {/* Top Brand Lockup matching desktop LeapestSidebar */}
        <div className="px-4 pt-4 pb-3 border-b border-purple-200/55 dark:border-purple-400/15 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl overflow-hidden shadow-xs ring-1 ring-purple-200/80 dark:ring-purple-400/30 bg-white dark:bg-[#231B42] p-0.5 shrink-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="LEAPEST"
                className="w-full h-full object-cover rounded-[10px]"
              />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-base font-extrabold tracking-[0.1em] text-[#281C4A] dark:text-white truncate">
                LEAPEST
              </div>
              <div className="text-[10px] italic font-medium text-purple-600/85 dark:text-purple-300/80 truncate">
                Lv.{level} · {masteredCount}/{totalWordsCount}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="メニューを閉じる"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#594E78] dark:text-[#BFB5DB] hover:bg-purple-100/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Scrollable Vertical List */}
        <nav aria-label="モバイル左メニュー" className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {mainItems.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[13px] transition-all cursor-pointer whitespace-nowrap ${
                  item.active
                    ? 'bg-purple-100/95 dark:bg-purple-500/25 text-purple-700 dark:text-white font-extrabold'
                    : 'text-[#594E78] dark:text-[#BFB5DB] hover:bg-purple-100/55 dark:hover:bg-white/5 hover:text-[#1E1638] dark:hover:text-white font-semibold'
                }`}
              >
                <Icon
                  className={`w-[17px] h-[17px] shrink-0 ${
                    item.active
                      ? 'text-purple-600 dark:text-purple-300'
                      : 'text-[#7C6E9C] dark:text-[#988DBA]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {/* Secondary Decks & Reference */}
          <div className="pt-3 mt-2 border-t border-purple-200/55 dark:border-purple-400/15">
            <div className="px-3.5 pb-1.5 text-[10px] font-bold text-[#7C6E9C] dark:text-[#988DBA]">
              教材・資料室
            </div>
            <div className="grid grid-cols-2 gap-1.5 px-1">
              {subDecks.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-purple-50/70 dark:bg-white/5 hover:bg-purple-100/80 dark:hover:bg-white/10 text-[11px] font-bold text-[#4B3F6B] dark:text-[#D5CCE8] transition cursor-pointer whitespace-nowrap truncate"
                  >
                    <Icon className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        {/* Bottom Utility Links */}
        <div className="px-3 pt-2.5 pb-4 border-t border-purple-200/55 dark:border-purple-400/15 space-y-1 shrink-0">
          <div className="flex items-center gap-1.5 px-1">
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-purple-50/80 dark:bg-white/5 hover:bg-purple-100/80 dark:hover:bg-white/10 text-xs font-bold text-[#4B3F6B] dark:text-[#D5CCE8] transition cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>ライト</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-purple-600" />
                  <span>ダーク</span>
                </>
              )}
            </button>
            {onSyncSheet && (
              <button
                type="button"
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-purple-50/80 dark:bg-white/5 hover:bg-purple-100/80 dark:hover:bg-white/10 text-xs font-bold text-[#4B3F6B] dark:text-[#D5CCE8] transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                <span>同期</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate(() => onOpenSettings('appearance'))}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-2xl text-[13px] font-semibold text-[#594E78] dark:text-[#BFB5DB] hover:bg-purple-100/55 dark:hover:bg-white/5 transition cursor-pointer"
          >
            <Settings className="w-[17px] h-[17px] text-[#7C6E9C] dark:text-[#988DBA] shrink-0" />
            <span>設定</span>
          </button>

          {onOpenGuide && (
            <button
              type="button"
              onClick={() => navigate(onOpenGuide)}
              className="w-full flex items-center gap-3 px-3.5 py-2 rounded-2xl text-[13px] font-semibold text-[#594E78] dark:text-[#BFB5DB] hover:bg-purple-100/55 dark:hover:bg-white/5 transition cursor-pointer"
            >
              <HelpCircle className="w-[17px] h-[17px] text-[#7C6E9C] dark:text-[#988DBA] shrink-0" />
              <span>ヘルプ</span>
            </button>
          )}

          {onSignOut && (userEmail || userDisplayName) && (
            <button
              type="button"
              onClick={() => navigate(onSignOut)}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5 truncate">
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="truncate">{rankTitle} · {xp.toLocaleString()} XP · ログアウト</span>
              </span>
            </button>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
};
