import React from 'react';
import { SignalLow, SignalMedium, SignalHigh } from 'lucide-react';
import { WordPriority } from '../types';

interface WordPriorityControlProps {
  wordId: number;
  priority: WordPriority;
  onChangePriority: (id: number, nextPriority: WordPriority) => void;
  size?: 'xs' | 'sm' | 'md';
  showPrefix?: boolean;
  className?: string;
}

const LEVELS: Array<{
  id: Exclude<WordPriority, 'none'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  activeCls: string;
  idleCls: string;
}> = [
  {
    id: 'low',
    label: '低',
    icon: SignalLow,
    activeCls: 'bg-sky-600 border-sky-600 text-white shadow-xs',
    idleCls:
      'bg-white/90 dark:bg-[#1F183B] border-purple-200/65 dark:border-purple-400/18 text-sky-700 dark:text-sky-300 hover:border-sky-400',
  },
  {
    id: 'medium',
    label: '中',
    icon: SignalMedium,
    activeCls: 'bg-amber-500 border-amber-500 text-white shadow-xs',
    idleCls:
      'bg-white/90 dark:bg-[#1F183B] border-purple-200/65 dark:border-purple-400/18 text-amber-700 dark:text-amber-300 hover:border-amber-400',
  },
  {
    id: 'high',
    label: '高',
    icon: SignalHigh,
    activeCls: 'bg-rose-600 border-rose-600 text-white shadow-xs',
    idleCls:
      'bg-white/90 dark:bg-[#1F183B] border-purple-200/65 dark:border-purple-400/18 text-rose-700 dark:text-rose-300 hover:border-rose-400',
  },
];

export const WordPriorityControl: React.FC<WordPriorityControlProps> = ({
  wordId,
  priority,
  onChangePriority,
  size = 'sm',
  showPrefix = true,
  className = '',
}) => {
  const padCls =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[10px] gap-0.5 rounded-md'
      : size === 'sm'
      ? 'px-2 py-1 text-[11px] gap-1 rounded-lg'
      : 'px-2.5 py-1.5 text-xs gap-1 rounded-xl';

  const iconCls = size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  return (
    <div
      className={`inline-flex items-center gap-1 ${className}`}
      role="group"
      aria-label="マイ重要度設定"
      onClick={e => e.stopPropagation()}
    >
      {showPrefix && (
        <span className="text-[10px] font-bold text-[#645785] dark:text-purple-300/80 mr-0.5 whitespace-nowrap">
          重要度
        </span>
      )}
      {LEVELS.map(lvl => {
        const Icon = lvl.icon;
        const isActive = priority === lvl.id;
        return (
          <button
            key={lvl.id}
            type="button"
            onClick={() => onChangePriority(wordId, isActive ? 'none' : lvl.id)}
            aria-pressed={isActive}
            title={`マイ重要度「${lvl.label}」${isActive ? '（再タップで解除）' : ''}`}
            className={`inline-flex items-center justify-center font-bold border transition cursor-pointer select-none ${padCls} ${
              isActive ? lvl.activeCls : lvl.idleCls
            }`}
          >
            <Icon className={iconCls} />
            <span>{lvl.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export const WordPriorityBadge: React.FC<{ priority: WordPriority }> = ({ priority }) => {
  if (priority === 'none') return null;
  const meta =
    priority === 'high'
      ? {
          label: '重要度:高',
          icon: SignalHigh,
          cls: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700',
        }
      : priority === 'medium'
      ? {
          label: '重要度:中',
          icon: SignalMedium,
          cls: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700',
        }
      : {
          label: '重要度:低',
          icon: SignalLow,
          cls: 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-700',
        };
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-none ${meta.cls}`}
    >
      <Icon className="w-3 h-3" />
      <span>{meta.label}</span>
    </span>
  );
};
