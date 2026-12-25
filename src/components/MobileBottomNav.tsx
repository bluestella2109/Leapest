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

  if (typeof document === 'undefined') return null;

  return createPortal(
    <nav
      aria-label="モバイルナビゲーション"
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden border-t border-purple-200 dark:border-purple-800/70 bg-purple-50/95 dark:bg-purple-950/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(var(--app-accent-rgb),0.1)]"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        transform: 'translate3d(0, 0, 0)',
      }}
    >
      <div className="grid grid-cols-5 h-[72px] w-full max-w-lg mx-auto px-1">
        {items.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[56px] px-1 py-1.5 rounded-xl transition-colors cursor-pointer select-none touch-manipulation active:scale-95 ${
                isActive
                  ? 'text-purple-700 dark:text-purple-200'
                  : 'text-purple-800/65 dark:text-purple-200/65 hover:text-purple-950 dark:hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-[3px] rounded-b-full bg-purple-700 dark:bg-purple-400"
                />
              )}
              <span
                className={`flex items-center justify-center w-9 h-7 rounded-lg transition-colors ${
                  isActive ? 'bg-purple-200/70 dark:bg-purple-800/60' : ''
                }`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'stroke-[2.5]' : 'stroke-[1.9]'}`} />
              </span>
              <span
                className={`text-[11px] leading-none whitespace-nowrap ${
                  isActive ? 'font-black' : 'font-bold'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>,
    document.body
  );
};
