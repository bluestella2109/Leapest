import React, { useState, useEffect } from 'react';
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
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  BookOpen,
  BookOpenCheck,
  Puzzle,
  ArrowLeftRight,
  Table2,
  Users,
  Wrench,
  Sparkles,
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
  | 'word_tips'
  | 'guide';

interface NavSubItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  view: AppPageView;
  active: boolean;
}

interface NavGroup {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  primaryView?: AppPageView;
  active: boolean;
  children?: NavSubItem[];
}

interface LeapestSidebarProps {
  activeView: AppPageView;
  onNavigate: (view: AppPageView) => void;
  onOpenSettings?: () => void;
  onOpenGuide?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const StarAccent: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12 1.5l2.1 7.4 7.4 2.1-7.4 2.1L12 20.5l-2.1-7.4-7.4-2.1 7.4-2.1L12 1.5z" />
  </svg>
);

export const LeapestSidebar: React.FC<LeapestSidebarProps> = ({
  activeView,
  onNavigate,
  onOpenSettings,
  onOpenGuide,
  isCollapsed = false,
  onToggleCollapse,
}) => {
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

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => ({
    library: isLibraryActive,
    practice: isPracticeActive,
    analytics: isAnalyticsActive,
    tools: false,
  }));

  useEffect(() => {
    setOpenGroups(prev => {
      const next = { ...prev };
      if (isLibraryActive) next.library = true;
      if (isPracticeActive) next.practice = true;
      if (isAnalyticsActive) next.analytics = true;
      if (isToolsActive) next.tools = true;
      return next;
    });
  }, [isLibraryActive, isPracticeActive, isAnalyticsActive, isToolsActive]);

  const toggleGroup = (id: string) => {
    setOpenGroups(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const navGroups: NavGroup[] = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      primaryView: 'home',
      active: activeView === 'home',
    },
    {
      id: 'library',
      label: 'Library',
      icon: Library,
      primaryView: 'wordbook',
      active: isLibraryActive,
      children: [
        { id: 'wordbook', label: 'Vocabulary', icon: BookOpen, view: 'wordbook', active: activeView === 'wordbook' },
        { id: 'textbook', label: 'Textbook', icon: FileText, view: 'textbook', active: activeView === 'textbook' },
        { id: 'grammar', label: 'Grammar', icon: BookOpenCheck, view: 'grammar', active: activeView === 'grammar' },
        { id: 'etymology', label: 'Etymology', icon: Puzzle, view: 'etymology', active: activeView === 'etymology' },
        { id: 'confusable', label: 'Confusable', icon: ArrowLeftRight, view: 'confusable', active: activeView === 'confusable' },
        { id: 'irregular_verbs', label: 'Irregular Verbs', icon: Table2, view: 'irregular_verbs', active: activeView === 'irregular_verbs' },
        { id: 'pronouns', label: 'Pronouns', icon: Users, view: 'pronouns', active: activeView === 'pronouns' },
      ],
    },
    {
      id: 'practice',
      label: 'Practice',
      icon: Gamepad2,
      primaryView: 'quiz',
      active: isPracticeActive,
      children: [
        { id: 'timer_setup', label: 'Timer Drill', icon: Zap, view: 'timer_setup', active: activeView === 'timer_setup' || activeView === 'timer' },
        { id: 'quiz', label: 'Quest Arena', icon: Gamepad2, view: 'quiz', active: activeView === 'quiz' },
        { id: 'exam', label: 'Mock Exam', icon: ClipboardCheck, view: 'exam', active: activeView === 'exam' },
        { id: 'notebook', label: 'Handwriting', icon: NotebookPen, view: 'notebook', active: activeView === 'notebook' },
      ],
    },
    {
      id: 'analytics',
      label: 'Analytics',
      icon: BarChart3,
      primaryView: 'dashboard',
      active: isAnalyticsActive,
      children: [
        { id: 'dashboard', label: 'Dashboard', icon: BarChart3, view: 'dashboard', active: activeView === 'dashboard' },
        { id: 'history', label: 'Study Log', icon: History, view: 'history', active: activeView === 'history' },
        { id: 'leaderboard', label: 'Ranking', icon: Trophy, view: 'leaderboard', active: activeView === 'leaderboard' },
      ],
    },
    {
      id: 'calendar',
      label: 'Schedule',
      icon: CalendarDays,
      primaryView: 'calendar',
      active: activeView === 'calendar' || activeView === 'exam_countdown',
    },
    {
      id: 'profile',
      label: 'Profile',
      icon: UserCircle2,
      primaryView: 'profile',
      active: activeView === 'profile',
    },
    {
      id: 'tools',
      label: 'Tools',
      icon: Wrench,
      primaryView: 'quick_search',
      active: isToolsActive,
      children: [
        { id: 'quick_search', label: 'Quick Search', icon: Search, view: 'quick_search', active: activeView === 'quick_search' },
        { id: 'pdf_print', label: 'PDF & Quiz', icon: FileDown, view: 'pdf_print', active: activeView === 'pdf_print' },
        { id: 'word_tips', label: 'Academy Notes', icon: BookMarked, view: 'word_tips', active: activeView === 'word_tips' },
        { id: 'admin', label: 'Admin', icon: Shield, view: 'admin', active: activeView === 'admin' },
      ],
    },
  ];

  return (
    <aside
      className={`hidden lg:flex lg:flex-col lg:shrink-0 sticky top-0 h-screen leapest-sidebar z-30 select-none text-[#2B1F4A] dark:text-white transition-[width] duration-200 ease-out ${
        isCollapsed ? 'lg:w-[76px]' : 'lg:w-[232px] xl:w-[244px]'
      }`}
    >
      {/* Top Brand Crest Lockup + Collapse Toggle */}
      <div
        className={`shrink-0 pt-5 pb-4 ${
          isCollapsed ? 'px-2 flex flex-col items-center gap-3' : 'px-4'
        }`}
      >
        <div
          className={`flex items-start ${
            isCollapsed ? 'flex-col items-center gap-2.5' : 'justify-between gap-2'
          }`}
        >
          <button
            type="button"
            onClick={() => onNavigate('home')}
            title="Leapest Home"
            className={`flex items-center gap-2.5 cursor-pointer group min-w-0 ${
              isCollapsed ? 'flex-col justify-center' : 'text-left'
            }`}
          >
            <div className="relative w-10 h-10 rounded-full overflow-hidden shadow-[0_6px_16px_-6px_rgba(124,90,224,0.32)] ring-2 ring-purple-200 dark:ring-[#E4C988]/60 bg-white dark:bg-[#231B42] p-0.5 group-hover:scale-[1.04] transition-transform shrink-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="LEAPEST"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            {!isCollapsed && (
              <div className="leading-none min-w-0">
                <div className="font-display-serif text-[21px] font-bold tracking-[0.14em] text-[#2B1F4A] dark:text-white truncate">
                  LEAPEST
                </div>
                <div className="text-[9px] italic font-semibold text-purple-500 dark:text-[#E4C988]/85 mt-1 tracking-[0.06em] truncate">
                  Royal Academy
                </div>
              </div>
            )}
          </button>

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isCollapsed}
              title={isCollapsed ? 'Expand Menu' : 'Collapse Menu'}
              className="w-8 h-8 rounded-xl border border-purple-200/80 dark:border-white/15 bg-white/80 dark:bg-white/8 hover:bg-purple-50 dark:hover:bg-white/16 text-purple-600 dark:text-purple-100 hover:text-purple-800 dark:hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Subtle Lavender Hairline */}
        {!isCollapsed && (
          <div className="mt-4 flex items-center gap-2 text-purple-400/70 dark:text-[#E4C988]/60">
            <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-purple-300/70 dark:via-[#E4C988]/45 to-transparent" />
            <StarAccent className="w-2.5 h-2.5" />
            <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-purple-300/70 dark:via-[#E4C988]/45 to-transparent" />
          </div>
        )}
      </div>

      {/* Hierarchical Main Nav */}
      <nav
        aria-label="Main navigation"
        className={`flex-1 overflow-y-auto pb-2 space-y-1 no-scrollbar ${
          isCollapsed ? 'px-2.5' : 'px-3'
        }`}
      >
        {navGroups.map(group => {
          const Icon = group.icon;
          const hasChildren = Boolean(group.children && group.children.length > 0);
          const isOpen = Boolean(openGroups[group.id]);

          return (
            <div key={group.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  if (!hasChildren) {
                    if (group.primaryView) onNavigate(group.primaryView);
                    return;
                  }
                  if (isCollapsed) {
                    if (group.primaryView) onNavigate(group.primaryView);
                  } else {
                    toggleGroup(group.id);
                  }
                }}
                aria-current={group.active && !hasChildren ? 'page' : undefined}
                aria-expanded={hasChildren && !isCollapsed ? isOpen : undefined}
                title={isCollapsed ? group.label : undefined}
                aria-label={isCollapsed ? group.label : undefined}
                className={`w-full flex items-center rounded-2xl text-[13px] transition-all cursor-pointer whitespace-nowrap ${
                  isCollapsed ? 'justify-center px-0 py-2.5' : 'justify-between gap-2 px-3.5 py-2.5'
                } ${
                  group.active
                    ? 'bg-gradient-to-r from-purple-100 via-[#F2ECFF] to-white dark:from-white/24 dark:via-purple-200/20 dark:to-white/10 text-purple-800 dark:text-white font-bold shadow-[0_4px_14px_-8px_rgba(124,58,237,0.35),0_0_0_1px_rgba(196,181,253,0.65)_inset] dark:shadow-[0_6px_18px_-8px_rgba(196,181,253,0.65),0_0_0_1px_rgba(228,201,136,0.34)_inset]'
                    : 'text-[#4D3D70] dark:text-purple-100/80 hover:bg-purple-50/90 dark:hover:bg-white/10 hover:text-purple-800 dark:hover:text-white font-medium'
                }`}
              >
                <span className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
                  <Icon
                    className={`w-[17px] h-[17px] shrink-0 ${
                      group.active ? 'text-purple-600 dark:text-[#F6E4B0]' : 'text-purple-400 dark:text-purple-200/75'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate tracking-wide">{group.label}</span>}
                </span>
                {hasChildren && !isCollapsed && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 text-purple-400/80 dark:text-purple-200/65 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-purple-600 dark:text-[#F6E4B0]' : ''
                    }`}
                  />
                )}
              </button>

              {/* Hierarchical Sub-items */}
              {hasChildren && !isCollapsed && isOpen && (
                <div className="ml-5 pl-3 border-l border-purple-200/80 dark:border-[#E4C988]/25 space-y-0.5 py-0.5">
                  {group.children!.map(sub => {
                    const SubIcon = sub.icon;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => onNavigate(sub.view)}
                        aria-current={sub.active ? 'page' : undefined}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[12px] transition cursor-pointer whitespace-nowrap ${
                          sub.active
                            ? 'bg-purple-100/85 dark:bg-white/16 text-purple-800 dark:text-[#F6E4B0] font-bold'
                            : 'text-[#625285] dark:text-purple-100/72 hover:bg-purple-50/90 dark:hover:bg-white/8 hover:text-purple-800 dark:hover:text-white font-medium'
                        }`}
                      >
                        <SubIcon className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate">{sub.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom Utility Links & Motto */}
      <div
        className={`pt-3 pb-5 border-t border-purple-200/55 dark:border-white/12 space-y-0.5 shrink-0 ${
          isCollapsed ? 'px-2.5' : 'px-3'
        }`}
      >
        <button
          type="button"
          onClick={() => (onOpenSettings ? onOpenSettings() : onNavigate('settings'))}
          aria-current={activeView === 'settings' ? 'page' : undefined}
          title={isCollapsed ? 'Settings' : undefined}
          aria-label={isCollapsed ? 'Settings' : undefined}
          className={`w-full flex items-center rounded-2xl text-[13px] transition cursor-pointer whitespace-nowrap ${
            isCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3.5 py-2'
          } ${
            activeView === 'settings'
              ? 'bg-purple-100/90 dark:bg-white/18 text-purple-800 dark:text-white font-bold'
              : 'text-[#4D3D70] dark:text-purple-100/78 hover:bg-purple-50/90 dark:hover:bg-white/10 hover:text-purple-800 dark:hover:text-white font-medium'
          }`}
        >
          <Settings className="w-[17px] h-[17px] text-purple-400 dark:text-purple-200/80 shrink-0" />
          {!isCollapsed && <span>Settings</span>}
        </button>
        <button
          type="button"
          onClick={() => (onOpenGuide ? onOpenGuide() : onNavigate('guide'))}
          aria-current={activeView === 'guide' ? 'page' : undefined}
          title={isCollapsed ? 'Help' : undefined}
          aria-label={isCollapsed ? 'Help' : undefined}
          className={`w-full flex items-center rounded-2xl text-[13px] transition cursor-pointer whitespace-nowrap ${
            isCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3.5 py-2'
          } ${
            activeView === 'guide'
              ? 'bg-purple-100/90 dark:bg-white/18 text-purple-800 dark:text-white font-bold'
              : 'text-[#4D3D70] dark:text-purple-100/78 hover:bg-purple-50/90 dark:hover:bg-white/10 hover:text-purple-800 dark:hover:text-white font-medium'
          }`}
        >
          <HelpCircle className="w-[17px] h-[17px] text-purple-400 dark:text-purple-200/80 shrink-0" />
          {!isCollapsed && <span>Help</span>}
        </button>

        {!isCollapsed && (
          <div className="pt-4 flex flex-col items-center gap-1.5 text-center">
            <Sparkles className="w-3.5 h-3.5 text-purple-400/80 dark:text-[#E4C988]/70" />
            <p className="font-display-serif italic text-[13px] text-[#6B5B92] dark:text-purple-100/78 leading-tight tracking-wide">
              Learn today.
              <br />
              Leap tomorrow.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};
