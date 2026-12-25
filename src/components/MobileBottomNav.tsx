import React from 'react';
import { createPortal } from 'react-dom';
import { Home, Play, BookOpen, BookOpenCheck, ClipboardCheck } from 'lucide-react';

export type MobileNavTab = 'home' | 'wordbook' | 'grammar' | 'timer_setup' | 'exam';

interface MobileBottomNavProps {
  activeTab: MobileNavTab;
  onSelectHome: () => void;
  onSelectWordbook: () => void;
  onSelectGrammar: () => void;
  onSelectTimer: () => void;
  onSelectExam: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectHome,
  onSelectWordbook,
  onSelectGrammar,
  onSelectTimer,
  onSelectExam,
}) => {
  if (typeof document === 'undefined') return null;

  const sideLeft = [
    { id: 'home' as MobileNavTab, label: 'Home', icon: Home, onClick: onSelectHome },
    { id: 'wordbook' as MobileNavTab, label: 'Vocab', icon: BookOpen, onClick: onSelectWordbook },
  ];

  const sideRight = [
    { id: 'grammar' as MobileNavTab, label: 'Grammar', icon: BookOpenCheck, onClick: onSelectGrammar },
    { id: 'exam' as MobileNavTab, label: 'Exam', icon: ClipboardCheck, onClick: onSelectExam },
  ];

  const isTimerActive = activeTab === 'timer_setup';

  const renderTab = (item: {
    id: MobileNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={item.onClick}
        aria-current={isActive ? 'page' : undefined}
        className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 py-1.5 rounded-2xl transition-all cursor-pointer select-none touch-manipulation active:scale-95 ${
          isActive
            ? 'text-[#FFE9B0]'
            : 'text-[#DDD3F6]/80 hover:text-white'
        }`}
      >
        <Icon className={`w-[20px] h-[20px] shrink-0 ${isActive ? 'stroke-[2.3] drop-shadow-[0_0_8px_rgba(243,213,138,0.55)]' : 'stroke-[1.8]'}`} />
        <span
          className={`text-[10px] tracking-[0.02em] leading-none whitespace-nowrap ${
            isActive ? 'font-bold' : 'font-medium'
          }`}
        >
          {item.label}
        </span>
      </button>
    );
  };

  return createPortal(
    <div
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden pointer-events-none px-3"
      style={{
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)',
        transform: 'translate3d(0, 0, 0)',
      }}
    >
      <nav
        aria-label="Mobile navigation"
        className="pointer-events-auto relative mx-auto max-w-md rounded-[28px] bg-gradient-to-b from-[#3A286E]/94 via-[#2D1F58]/95 to-[#231747]/97 backdrop-blur-xl border border-[#F3D58A]/25 shadow-[0_14px_34px_-10px_rgba(20,11,48,0.55),inset_0_1px_0_rgba(255,244,214,0.22)]"
      >
        <div className="grid grid-cols-5 items-center h-[64px] px-2">
          {sideLeft.map(renderTab)}

          {/* Elevated Center Primary FAB — Timer Drill */}
          <div className="flex flex-col items-center justify-center relative">
            <button
              type="button"
              onClick={onSelectTimer}
              aria-label="Start Timer Drill"
              aria-current={isTimerActive ? 'page' : undefined}
              className={`-mt-7 w-14 h-14 rounded-full flex items-center justify-center bg-gradient-to-br from-[#9D7BF2] via-[#6C46D8] to-[#43238E] text-white shadow-[0_10px_24px_-4px_rgba(91,56,199,0.68),0_0_0_1px_rgba(243,213,138,0.45)] ring-[4px] ring-[#F4F2FA] dark:ring-[#141026] transition-transform active:scale-95 cursor-pointer touch-manipulation ${
                isTimerActive ? 'scale-105' : 'hover:scale-105'
              }`}
            >
              <Play className="w-6 h-6 fill-current ml-0.5" />
            </button>
          </div>

          {sideRight.map(renderTab)}
        </div>
      </nav>
    </div>,
    document.body
  );
};
