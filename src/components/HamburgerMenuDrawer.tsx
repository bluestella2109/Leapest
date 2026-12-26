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
  BookOpen,
  BookOpenCheck,
  ChevronDown,
  Wrench,
  Calendar,
} from 'lucide-react';
import { ThemeMode } from '../types';
import { RubyLabel } from './RubyLabel';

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

const StarAccent: React.FC<{ className?: string }> = ({ className = 'w-2.5 h-2.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12 1.5l2.1 7.4 7.4 2.1-7.4 2.1L12 20.5l-2.1-7.4-7.4-2.1 7.4-2.1L12 1.5z" />
  </svg>
);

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

  const isLibraryActive =
    activeView === 'wordbook' ||
    activeView === 'textbook' ||
    activeView === 'grammar' ||
    activeView === 'etymology' ||
    activeView === 'confusable' ||
    activeView === 'irregular_verbs' ||
    activeView === 'pronouns';

  const isPracticeActive =
    activeView === 'timer_setup' ||
    activeView === 'timer' ||
    activeView === 'quiz' ||
    activeView === 'exam' ||
    activeView === 'notebook';

  const isAnalyticsActive =
    activeView === 'dashboard' || activeView === 'history' || activeView === 'leaderboard';

  const isToolsActive =
    activeView === 'quick_search' ||
    activeView === 'pdf_print' ||
    activeView === 'word_tips' ||
    activeView === 'admin';

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    library: true,
    practice: true,
    analytics: false,
    tools: false,
  });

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

  const toggleGroup = (id: string) => {
    setOpenGroups(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const groups: Array<{
    id: string;
    label: string;
    en: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    onClick?: () => void;
    children?: Array<{
      id: string;
      label: string;
      en: string;
      icon: React.ComponentType<{ className?: string }>;
      active?: boolean;
      onClick: () => void;
    }>;
  }> = [
    ...(onSelectHome
      ? [{ id: 'home', label: 'ホーム', en: 'Home', icon: Home, active: activeView === 'home', onClick: () => navigate(onSelectHome) }]
      : []),
    {
      id: 'library',
      label: '教材ライブラリ',
      en: 'Library',
      icon: Library,
      active: isLibraryActive,
      children: [
        { id: 'wordbook', label: '単語帳', en: 'Vocabulary', icon: BookOpen, active: activeView === 'wordbook', onClick: () => navigate(onOpenWordbook) },
        ...(onOpenIdioms ? [{ id: 'idioms', label: '英熟語', en: 'Idioms', icon: Zap, onClick: () => navigate(onOpenIdioms) }] : []),
        ...(onOpenSyntax ? [{ id: 'syntax', label: '英語構文', en: 'Syntax', icon: Layers, onClick: () => navigate(onOpenSyntax) }] : []),
        ...(onOpenTextbook ? [{ id: 'textbook', label: '教科書リーダー', en: 'Textbook', icon: FileText, active: activeView === 'textbook', onClick: () => navigate(onOpenTextbook) }] : []),
        ...(onOpenGrammar ? [{ id: 'grammar', label: '英文法', en: 'Grammar', icon: BookOpenCheck, active: activeView === 'grammar', onClick: () => navigate(onOpenGrammar) }] : []),
        ...(onOpenEtymology ? [{ id: 'etymology', label: '語源マップ', en: 'Etymology', icon: Puzzle, active: activeView === 'etymology', onClick: () => navigate(onOpenEtymology) }] : []),
        ...(onOpenConfusable ? [{ id: 'confusable', label: '紛らわしい語', en: 'Confusable', icon: ArrowLeftRight, active: activeView === 'confusable', onClick: () => navigate(onOpenConfusable) }] : []),
        ...(onOpenIrregularVerbs ? [{ id: 'irregular_verbs', label: '不規則動詞', en: 'Irregular Verbs', icon: Table2, active: activeView === 'irregular_verbs', onClick: () => navigate(onOpenIrregularVerbs) }] : []),
        ...(onOpenPronouns ? [{ id: 'pronouns', label: '代名詞表', en: 'Pronouns', icon: Users, active: activeView === 'pronouns', onClick: () => navigate(onOpenPronouns) }] : []),
      ],
    },
    {
      id: 'practice',
      label: 'トレーニング',
      en: 'Practice',
      icon: Gamepad2,
      active: isPracticeActive,
      children: [
        { id: 'timer_setup', label: 'タイマー演習', en: 'Timer Drill', icon: Zap, active: activeView === 'timer_setup' || activeView === 'timer', onClick: () => navigate(onStartTimer) },
        { id: 'quiz', label: 'クエスト', en: 'Quest Arena', icon: Gamepad2, active: activeView === 'quiz', onClick: () => navigate(onOpenQuiz) },
        { id: 'exam', label: '模擬テスト', en: 'Mock Exam', icon: ClipboardCheck, active: activeView === 'exam', onClick: () => navigate(onOpenExam) },
        ...(onOpenNotebook ? [{ id: 'notebook', label: '手書きノート', en: 'Handwriting', icon: NotebookPen, active: activeView === 'notebook', onClick: () => navigate(onOpenNotebook) }] : []),
      ],
    },
    {
      id: 'analytics',
      label: '学習分析',
      en: 'Analytics',
      icon: BarChart3,
      active: isAnalyticsActive,
      children: [
        { id: 'dashboard', label: 'ダッシュボード', en: 'Dashboard', icon: BarChart3, active: activeView === 'dashboard', onClick: () => navigate(onOpenDashboard) },
        { id: 'history', label: '学習履歴', en: 'Study Log', icon: History, active: activeView === 'history', onClick: () => navigate(onOpenHistory) },
        { id: 'leaderboard', label: 'ランキング', en: 'Ranking', icon: Trophy, active: activeView === 'leaderboard', onClick: () => navigate(onOpenLeaderboard) },
      ],
    },
    ...(onOpenSchoolCalendar
      ? [{
          id: 'calendar',
          label: '予定表',
          en: 'Schedule',
          icon: CalendarDays,
          active: activeView === 'calendar' || activeView === 'exam_countdown',
          onClick: () => navigate(onOpenSchoolCalendar),
        }]
      : [{
          id: 'exam_countdown',
          label: '試験目標',
          en: 'Exam Goal',
          icon: Calendar,
          active: activeView === 'exam_countdown',
          onClick: () => navigate(onOpenExamCountdown),
        }]),
    { id: 'profile', label: 'プロフィール', en: 'Profile', icon: UserCircle2, active: activeView === 'profile', onClick: () => navigate(onOpenProfile) },
    {
      id: 'tools',
      label: '便利ツール',
      en: 'Tools',
      icon: Wrench,
      active: isToolsActive,
      children: [
        ...(onOpenQuickSearch ? [{ id: 'quick_search', label: 'クイック検索', en: 'Quick Search', icon: Search, active: activeView === 'quick_search', onClick: () => navigate(onOpenQuickSearch) }] : []),
        ...(onOpenPdfQuiz ? [{ id: 'pdf_print', label: 'PDF・印刷', en: 'PDF & Quiz', icon: FileDown, active: activeView === 'pdf_print', onClick: () => navigate(onOpenPdfQuiz) }] : []),
        ...(onOpenWordTips ? [{ id: 'word_tips', label: '覚え方ノート', en: 'Academy Notes', icon: BookMarked, active: activeView === 'word_tips', onClick: () => navigate(onOpenWordTips) }] : []),
        { id: 'exam_countdown_tool', label: '試験目標', en: 'Exam Goal', icon: Calendar, active: activeView === 'exam_countdown', onClick: () => navigate(onOpenExamCountdown) },
        { id: 'admin', label: '管理画面', en: 'Admin', icon: Shield, active: activeView === 'admin', onClick: () => navigate(onOpenAdmin) },
      ],
    },
  ];

  return createPortal(
    <div
      className={`fixed inset-0 z-[70] flex justify-start bg-[#160F2E]/55 backdrop-blur-sm ${
        isClosing ? 'animate-backdrop-fade-out pointer-events-none' : 'animate-backdrop-fade'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="メインメニュー"
      onClick={onClose}
    >
      <aside
        onClick={e => e.stopPropagation()}
        className={`relative w-[280px] max-w-[85vw] h-dvh leapest-sidebar text-[#2B1F4A] dark:text-white shadow-2xl flex flex-col overflow-hidden ${
          isClosing ? 'animate-drawer-slide-out-left' : 'animate-drawer-slide-in-left'
        }`}
      >
        {/* Top Brand Lockup */}
        <div className="px-4 pt-5 pb-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden shadow-[0_6px_16px_-6px_rgba(124,90,224,0.3)] ring-2 ring-purple-200 dark:ring-[#E4C988]/60 bg-white dark:bg-[#231B42] p-0.5 shrink-0">
                <img
                  src="/assets/aistudio/IMG_0088_76d3f81d.png"
                  alt="リーペスト"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>
              <div className="min-w-0 leading-tight">
                <RubyLabel
                  jp="リーペスト"
                  en="LEAPEST"
                  jpClassName="text-lg font-extrabold tracking-[0.06em] text-[#2B1F4A] dark:text-white"
                  enClassName="text-[8.5px] tracking-[0.18em] not-italic font-sans font-bold text-purple-500 dark:text-[#E4C988]/85"
                />
                <div className="text-[10px] font-semibold text-purple-500 dark:text-[#E4C988]/85 truncate tabular-nums mt-0.5">
                  Lv.{level} · 習得 {masteredCount}/{totalWordsCount}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="メニューを閉じる"
              className="w-8 h-8 rounded-xl border border-purple-200/80 dark:border-white/15 bg-white/80 dark:bg-white/8 hover:bg-purple-50 dark:hover:bg-white/16 flex items-center justify-center text-purple-600 dark:text-purple-100 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-3.5 flex items-center gap-2 text-purple-400/70 dark:text-[#E4C988]/60">
            <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-purple-300/70 dark:via-[#E4C988]/45 to-transparent" />
            <StarAccent />
            <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-purple-300/70 dark:via-[#E4C988]/45 to-transparent" />
          </div>
        </div>

        {/* Hierarchical Scrollable Vertical Menu */}
        <nav aria-label="モバイルメニュー" className="flex-1 overflow-y-auto px-3 pb-3 space-y-1 no-scrollbar">
          {groups.map(group => {
            const Icon = group.icon;
            const hasChildren = Boolean(group.children && group.children.length > 0);
            const isOpenGroup = Boolean(openGroups[group.id]);

            return (
              <div key={group.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => (hasChildren ? toggleGroup(group.id) : group.onClick?.())}
                  aria-current={group.active && !hasChildren ? 'page' : undefined}
                  aria-expanded={hasChildren ? isOpenGroup : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl text-[13px] transition-all cursor-pointer whitespace-nowrap ${
                    group.active
                      ? 'bg-gradient-to-r from-purple-100 via-[#F2ECFF] to-white dark:from-white/24 dark:via-purple-200/20 dark:to-white/10 text-purple-800 dark:text-white font-bold shadow-[0_0_0_1px_rgba(196,181,253,0.65)_inset] dark:shadow-[0_0_0_1px_rgba(228,201,136,0.34)_inset]'
                      : 'text-[#4D3D70] dark:text-purple-100/82 hover:bg-purple-50/90 dark:hover:bg-white/10 hover:text-purple-800 dark:hover:text-white font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-[17px] h-[17px] shrink-0 ${group.active ? 'text-purple-600 dark:text-[#F6E4B0]' : 'text-purple-400 dark:text-purple-200/75'}`} />
                    <RubyLabel
                      jp={group.label}
                      en={group.en}
                      className="leapest-ruby-nav min-w-0"
                      jpClassName="text-[13px] leading-tight truncate"
                      enClassName="text-purple-500/75 dark:text-[#E4C988]/70"
                    />
                  </span>
                  {hasChildren && (
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 text-purple-400/80 dark:text-purple-200/65 transition-transform duration-200 ${
                        isOpenGroup ? 'rotate-180 text-purple-600 dark:text-[#F6E4B0]' : ''
                      }`}
                    />
                  )}
                </button>

                {hasChildren && isOpenGroup && (
                  <div className="ml-5 pl-3 border-l border-purple-200/80 dark:border-[#E4C988]/25 space-y-0.5 py-0.5">
                    {group.children!.map(sub => {
                      const SubIcon = sub.icon;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={sub.onClick}
                          aria-current={sub.active ? 'page' : undefined}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[12px] transition cursor-pointer whitespace-nowrap ${
                            sub.active
                              ? 'bg-purple-100/85 dark:bg-white/16 text-purple-800 dark:text-[#F6E4B0] font-bold'
                              : 'text-[#625285] dark:text-purple-100/75 hover:bg-purple-50/90 dark:hover:bg-white/8 hover:text-purple-800 dark:hover:text-white font-medium'
                          }`}
                        >
                          <SubIcon className="w-3.5 h-3.5 shrink-0 opacity-85" />
                          <RubyLabel
                            jp={sub.label}
                            en={sub.en}
                            className="leapest-ruby-nav min-w-0"
                            jpClassName="text-[12px] leading-tight truncate"
                            enClassName="text-[8px] text-purple-500/70 dark:text-purple-200/60"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Utility Links */}
        <div className="px-3 pt-2.5 pb-4 border-t border-purple-200/55 dark:border-white/12 space-y-1 shrink-0">
          <div className="flex items-center gap-1.5 px-1">
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-purple-50/90 dark:bg-white/10 hover:bg-purple-100/90 dark:hover:bg-white/16 border border-purple-200/60 dark:border-transparent text-xs font-bold text-purple-800 dark:text-purple-50 transition cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#F6E4B0]" />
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
                className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-purple-50/90 dark:bg-white/10 hover:bg-purple-100/90 dark:hover:bg-white/16 border border-purple-200/60 dark:border-transparent text-xs font-bold text-purple-800 dark:text-purple-50 transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                <span>同期</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate(() => onOpenSettings('appearance'))}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-2xl text-[13px] font-medium text-[#4D3D70] dark:text-purple-100/82 hover:bg-purple-50/90 dark:hover:bg-white/10 hover:text-purple-800 dark:hover:text-white transition cursor-pointer"
          >
            <Settings className="w-[17px] h-[17px] text-purple-400 dark:text-purple-200/80 shrink-0" />
            <RubyLabel jp="設定" en="Settings" className="leapest-ruby-nav" jpClassName="text-[13px]" />
          </button>

          {onOpenGuide && (
            <button
              type="button"
              onClick={() => navigate(onOpenGuide)}
              className="w-full flex items-center gap-3 px-3.5 py-2 rounded-2xl text-[13px] font-medium text-[#4D3D70] dark:text-purple-100/82 hover:bg-purple-50/90 dark:hover:bg-white/10 hover:text-purple-800 dark:hover:text-white transition cursor-pointer"
            >
              <HelpCircle className="w-[17px] h-[17px] text-purple-400 dark:text-purple-200/80 shrink-0" />
              <RubyLabel jp="ヘルプ・使い方" en="Help" className="leapest-ruby-nav" jpClassName="text-[13px]" />
            </button>
          )}

          {onSignOut && (userEmail || userDisplayName) && (
            <button
              type="button"
              onClick={() => navigate(onSignOut)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-2xl text-xs font-semibold text-rose-600 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-500/20 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="truncate">{rankTitle} · {xp.toLocaleString()} XP · ログアウト</span>
            </button>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
};
