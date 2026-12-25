import React from 'react';
import {
  Home,
  Library,
  FileText,
  Zap,
  Gamepad2,
  NotebookPen,
  BarChart3,
  CalendarDays,
  Trophy,
  UserCircle2,
  Settings,
  HelpCircle,
  History,
  Search,
  BookMarked,
  ClipboardCheck,
  Shield,
  FileDown,
  QrCode,
} from 'lucide-react';

export type AppPageView =
  | 'home'
  | 'timer_setup'
  | 'timer'
  | 'wordbook'
  | 'quiz'
  | 'exam'
  | 'etymology'
  | 'confusable'
  | 'irregular_verbs'
  | 'pronouns'
  | 'grammar'
  | 'notebook'
  | 'textbook'
  | 'dashboard'
  | 'history'
  | 'leaderboard'
  | 'profile'
  | 'calendar'
  | 'settings'
  | 'admin'
  | 'exam_countdown'
  | 'quick_search'
  | 'pdf_print'
  | 'transfer'
  | 'word_tips'
  | 'guide';

interface LeapestSidebarProps {
  activeView: AppPageView;
  onNavigate: (view: AppPageView) => void;
  onOpenSettings?: () => void;
  onOpenGuide?: () => void;
}

export const LeapestSidebar: React.FC<LeapestSidebarProps> = ({
  activeView,
  onNavigate,
  onOpenSettings,
  onOpenGuide,
}) => {
  const isLibraryActive =
    activeView === 'wordbook' ||
    activeView === 'etymology' ||
    activeView === 'confusable' ||
    activeView === 'irregular_verbs' ||
    activeView === 'pronouns' ||
    activeView === 'grammar';

  const navItems: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'home',
      label: 'ホーム',
      icon: Home,
      active: activeView === 'home',
      onClick: () => onNavigate('home'),
    },
    {
      id: 'wordbook',
      label: '学習ライブラリ',
      icon: Library,
      active: isLibraryActive,
      onClick: () => onNavigate('wordbook'),
    },
    {
      id: 'textbook',
      label: '教科書リーダー',
      icon: FileText,
      active: activeView === 'textbook',
      onClick: () => onNavigate('textbook'),
    },
    {
      id: 'timer_setup',
      label: 'トレーニング',
      icon: Zap,
      active: activeView === 'timer_setup' || activeView === 'timer',
      onClick: () => onNavigate('timer_setup'),
    },
    {
      id: 'quiz',
      label: 'クエスト演習',
      icon: Gamepad2,
      active: activeView === 'quiz',
      onClick: () => onNavigate('quiz'),
    },
    {
      id: 'exam',
      label: '本番模試',
      icon: ClipboardCheck,
      active: activeView === 'exam',
      onClick: () => onNavigate('exam'),
    },
    {
      id: 'notebook',
      label: '手書きノート',
      icon: NotebookPen,
      active: activeView === 'notebook',
      onClick: () => onNavigate('notebook'),
    },
    {
      id: 'dashboard',
      label: '学習分析',
      icon: BarChart3,
      active: activeView === 'dashboard',
      onClick: () => onNavigate('dashboard'),
    },
    {
      id: 'history',
      label: '学習履歴',
      icon: History,
      active: activeView === 'history',
      onClick: () => onNavigate('history'),
    },
    {
      id: 'calendar',
      label: '学習スケジュール',
      icon: CalendarDays,
      active: activeView === 'calendar' || activeView === 'exam_countdown',
      onClick: () => onNavigate('calendar'),
    },
    {
      id: 'leaderboard',
      label: 'ランキング',
      icon: Trophy,
      active: activeView === 'leaderboard',
      onClick: () => onNavigate('leaderboard'),
    },
    {
      id: 'profile',
      label: 'プロフィール',
      icon: UserCircle2,
      active: activeView === 'profile',
      onClick: () => onNavigate('profile'),
    },
    {
      id: 'quick_search',
      label: '単語検索',
      icon: Search,
      active: activeView === 'quick_search',
      onClick: () => onNavigate('quick_search'),
    },
    {
      id: 'word_tips',
      label: '配信メモ',
      icon: BookMarked,
      active: activeView === 'word_tips',
      onClick: () => onNavigate('word_tips'),
    },
    {
      id: 'pdf_print',
      label: 'PDF・小テスト',
      icon: FileDown,
      active: activeView === 'pdf_print',
      onClick: () => onNavigate('pdf_print'),
    },
    {
      id: 'transfer',
      label: 'データ引き継ぎ',
      icon: QrCode,
      active: activeView === 'transfer',
      onClick: () => onNavigate('transfer'),
    },
    {
      id: 'admin',
      label: '管理',
      icon: Shield,
      active: activeView === 'admin',
      onClick: () => onNavigate('admin'),
    },
  ];

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-[232px] xl:w-[244px] lg:shrink-0 sticky top-0 h-screen leapest-sidebar z-30 select-none">
      {/* Brand Crest Lockup */}
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="px-5 pt-5 pb-4 flex flex-col items-center text-center gap-1.5 cursor-pointer group shrink-0"
      >
        <div className="w-11 h-11 rounded-2xl overflow-hidden shadow-sm ring-1 ring-purple-200/80 dark:ring-purple-400/30 bg-white dark:bg-[#231B42] p-0.5 group-hover:scale-[1.03] transition-transform">
          <img
            src="/assets/aistudio/IMG_0088_76d3f81d.png"
            alt="LEAPEST"
            className="w-full h-full object-cover rounded-[14px]"
          />
        </div>
        <div className="leading-none mt-0.5">
          <div className="text-[18px] font-extrabold tracking-[0.12em] text-[#281C4A] dark:text-white">
            LEAPEST
          </div>
          <div className="text-[10px] italic font-medium text-purple-600/85 dark:text-purple-300/80 mt-0.5 tracking-wide">
            Royal Academy of Learning
          </div>
        </div>
      </button>

      {/* Main Nav List */}
      <nav
        aria-label="メインナビゲーション"
        className="flex-1 overflow-y-auto px-3 pb-2 space-y-0.5"
      >
        {navItems.map(item => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-2xl text-[13px] transition-all cursor-pointer whitespace-nowrap ${
                item.active
                  ? 'bg-purple-100/95 dark:bg-purple-500/25 text-purple-700 dark:text-white font-extrabold shadow-[0_2px_10px_-4px_rgba(124,58,237,0.3)]'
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
      </nav>

      {/* Bottom Utility Links & Motto */}
      <div className="px-3 pt-2.5 pb-4 border-t border-purple-200/55 dark:border-purple-400/15 space-y-0.5 shrink-0">
        <button
          type="button"
          onClick={() => (onOpenSettings ? onOpenSettings() : onNavigate('settings'))}
          aria-current={activeView === 'settings' ? 'page' : undefined}
          className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-2xl text-[13px] transition cursor-pointer whitespace-nowrap ${
            activeView === 'settings'
              ? 'bg-purple-100/95 dark:bg-purple-500/25 text-purple-700 dark:text-white font-extrabold shadow-[0_2px_10px_-4px_rgba(124,58,237,0.3)]'
              : 'text-[#594E78] dark:text-[#BFB5DB] hover:bg-purple-100/55 dark:hover:bg-white/5 hover:text-[#1E1638] dark:hover:text-white font-semibold'
          }`}
        >
          <Settings className="w-[17px] h-[17px] text-[#7C6E9C] dark:text-[#988DBA] shrink-0" />
          <span>設定</span>
        </button>
        <button
          type="button"
          onClick={() => (onOpenGuide ? onOpenGuide() : onNavigate('guide'))}
          aria-current={activeView === 'guide' ? 'page' : undefined}
          className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-2xl text-[13px] transition cursor-pointer whitespace-nowrap ${
            activeView === 'guide'
              ? 'bg-purple-100/95 dark:bg-purple-500/25 text-purple-700 dark:text-white font-extrabold shadow-[0_2px_10px_-4px_rgba(124,58,237,0.3)]'
              : 'text-[#594E78] dark:text-[#BFB5DB] hover:bg-purple-100/55 dark:hover:bg-white/5 hover:text-[#1E1638] dark:hover:text-white font-semibold'
          }`}
        >
          <HelpCircle className="w-[17px] h-[17px] text-[#7C6E9C] dark:text-[#988DBA] shrink-0" />
          <span>ヘルプ</span>
        </button>
        <div className="pt-2.5 text-center">
          <p className="text-[10px] italic font-medium text-purple-600/70 dark:text-purple-300/60 leading-snug">
            Learn Today, Leap Tomorrow.
          </p>
        </div>
      </div>
    </aside>
  );
};
