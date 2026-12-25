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
    { id: 'home' as MobileNavTab, label: 'ホーム', icon: Home, onClick: onSelectHome },
    { id: 'wordbook' as MobileNavTab, label: '単語帳', icon: BookOpen, onClick: onSelectWordbook },
  ];

  const sideRight = [
    { id: 'grammar' as MobileNavTab, label: '論表', icon: BookOpenCheck, onClick: onSelectGrammar },
    { id: 'exam' as MobileNavTab, label: '模試', icon: ClipboardCheck, onClick: onSelectExam },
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
            ? 'text-purple-600 dark:text-purple-300'
            : 'text-[#6F628B] dark:text-[#A99DC9] hover:text-[#2A1D47] dark:hover:text-white'
        }`}
      >
        <Icon className={`w-[21px] h-[21px] shrink-0 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
        <span
          className={`text-[10px] leading-none whitespace-nowrap ${
            isActive ? 'font-extrabold' : 'font-semibold'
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
        aria-label="モバイルナビゲーション"
        className="pointer-events-auto relative mx-auto max-w-md rounded-[28px] bg-white/95 dark:bg-[#21193F]/95 backdrop-blur-xl border border-purple-200/70 dark:border-purple-400/20 shadow-[0_14px_34px_-10px_rgba(67,38,140,0.22)] dark:shadow-[0_16px_38px_-10px_rgba(6,4,18,0.68)]"
      >
        <div className="grid grid-cols-5 items-center h-[64px] px-2">
          {sideLeft.map(renderTab)}

          {/* Elevated Center Primary FAB — タイマー学習 */}
          <div className="flex flex-col items-center justify-center relative">
            <button
              type="button"
              onClick={onSelectTimer}
              aria-label="タイマー学習を始める"
              aria-current={isTimerActive ? 'page' : undefined}
              className={`-mt-7 w-14 h-14 rounded-full flex items-center justify-center bg-gradient-to-br from-purple-500 via-purple-600 to-violet-700 text-white shadow-[0_10px_24px_-4px_rgba(124,58,237,0.55)] ring-[4px] ring-[#F4F2FA] dark:ring-[#141026] transition-transform active:scale-95 cursor-pointer touch-manipulation ${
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
