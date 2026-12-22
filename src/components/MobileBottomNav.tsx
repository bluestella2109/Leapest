import React from 'react';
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
  const items: {
    id: MobileNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }[] = [
    { id: 'home', label: 'ホーム', icon: Home, onClick: onSelectHome },
    { id: 'wordbook', label: '単語帳', icon: BookOpen, onClick: onSelectWordbook },
    { id: 'grammar', label: '論表例文', icon: BookOpenCheck, onClick: onSelectGrammar },
    { id: 'timer_setup', label: 'タイマー', icon: Play, onClick: onSelectTimer },
    { id: 'exam', label: '模試', icon: ClipboardCheck, onClick: onSelectExam },
  ];

  return (
    <nav
      aria-label="モバイルナビゲーション"
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden border-t border-purple-200/90 dark:border-purple-800/70 bg-[#FAF7FF]/98 dark:bg-[#140E22]/98 backdrop-blur-sm shadow-[0_-4px_20px_rgba(36,23,56,0.1)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="grid grid-cols-5 h-16 w-full max-w-lg mx-auto">
        {items.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 transition-colors cursor-pointer select-none touch-manipulation active:scale-95 ${
                isActive
                  ? 'text-purple-700 dark:text-purple-300'
                  : 'text-[#6D5B8A] dark:text-purple-200/65 hover:text-[#241738] dark:hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-purple-600 dark:bg-purple-400"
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
