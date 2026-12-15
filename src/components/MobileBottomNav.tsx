import React from 'react';
import { Home, Play, BookOpen, ClipboardCheck, UserCircle2 } from 'lucide-react';

export type MobileNavTab = 'home' | 'timer_setup' | 'wordbook' | 'exam' | 'profile';

interface MobileBottomNavProps {
  activeTab: MobileNavTab;
  onSelectHome: () => void;
  onSelectTimer: () => void;
  onSelectWordbook: () => void;
  onSelectExam: () => void;
  onSelectProfile: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectHome,
  onSelectTimer,
  onSelectWordbook,
  onSelectExam,
  onSelectProfile,
}) => {
  const items: {
    id: MobileNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }[] = [
    { id: 'home', label: 'ホーム', icon: Home, onClick: onSelectHome },
    { id: 'timer_setup', label: 'タイマー', icon: Play, onClick: onSelectTimer },
    { id: 'wordbook', label: '単語帳', icon: BookOpen, onClick: onSelectWordbook },
    { id: 'exam', label: '模試', icon: ClipboardCheck, onClick: onSelectExam },
    { id: 'profile', label: 'マイページ', icon: UserCircle2, onClick: onSelectProfile },
  ];

  return (
    <nav
      aria-label="モバイルナビゲーション"
      className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-purple-200/90 dark:border-purple-800/70 bg-[#FAF7FF]/95 dark:bg-[#140E22]/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(36,23,56,0.08)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="grid grid-cols-5 h-15 max-w-lg mx-auto">
        {items.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 transition-colors cursor-pointer select-none ${
                isActive
                  ? 'text-purple-700 dark:text-purple-300'
                  : 'text-[#6D5B8A] dark:text-purple-200/65 hover:text-[#241738] dark:hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-gradient-to-r from-purple-500 to-violet-600"
                />
              )}
              <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
              <span className="text-[10px] font-bold leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
