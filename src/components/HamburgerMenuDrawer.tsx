import React, { useEffect } from 'react';
import {
  X,
  Play,
  BookOpen,
  Gamepad2,
  BarChart3,
  History,
  Settings,
  Shield,
  RefreshCw,
  Sun,
  Moon,
  Clock,
  Crown,
  ChevronRight,
} from 'lucide-react';
import { ThemeMode } from '../types';
import { RpgFrameCorners } from './RpgDecorations';

interface HamburgerMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onStartTimer: () => void;
  onOpenWordbook: () => void;
  onOpenQuiz: () => void;
  onOpenDashboard: () => void;
  onOpenHistory: () => void;
  onOpenSettings: (tab?: 'display' | 'time' | 'range' | 'audio') => void;
  onOpenAdmin: () => void;
  onSyncSheet?: () => void;
  isSyncingSheet?: boolean;
  rankTitle: string;
  level: number;
  xp: number;
  masteredCount: number;
  totalWordsCount: number;
}

export const HamburgerMenuDrawer: React.FC<HamburgerMenuDrawerProps> = ({
  isOpen,
  onClose,
  theme,
  onToggleTheme,
  onStartTimer,
  onOpenWordbook,
  onOpenQuiz,
  onOpenDashboard,
  onOpenHistory,
  onOpenSettings,
  onOpenAdmin,
  onSyncSheet,
  isSyncingSheet = false,
  rankTitle,
  level,
  xp,
  masteredCount,
  totalWordsCount,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const navigate = (fn: () => void) => {
    onClose();
    fn();
  };

  const primaryDestinations = [
    {
      label: '精密タイマー学習を開始',
      desc: '1/100秒ペースメーカーで集中暗記',
      icon: Play,
      onClick: () => navigate(onStartTimer),
      highlight: true,
    },
    {
      label: 'タイマー秒数・出題範囲の設定',
      desc: 'Part別範囲・表示モード・未暗記フィルター',
      icon: Clock,
      onClick: () => navigate(() => onOpenSettings('range')),
    },
    {
      label: '単語図鑑（全2,300語）',
      desc: '全画面詳細・覚え方・例文・マイメモ',
      icon: BookOpen,
      onClick: () => navigate(onOpenWordbook),
    },
    {
      label: '冒険クエスト & ゲーム（9種）',
      desc: '4択・スペル・神経衰弱・リスニング試練',
      icon: Gamepad2,
      onClick: () => navigate(onOpenQuiz),
    },
    {
      label: '冒険統計ダッシュボード',
      desc: '暗記数推移グラフ・学習スタンプカレンダー',
      icon: BarChart3,
      onClick: () => navigate(onOpenDashboard),
    },
    {
      label: '学習履歴・RPGステータス',
      desc: '累計学習時間・最高記録・セッションログ',
      icon: History,
      onClick: () => navigate(onOpenHistory),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#170F26]/65 dark:bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="機能・クエストメニュー"
      onClick={onClose}
    >
      <aside
        onClick={e => e.stopPropagation()}
        className="relative w-full max-w-sm h-dvh bg-[#FAF7FF] dark:bg-[#140E22] border-l border-[#C9A45C]/45 dark:border-[#C9A45C]/30 shadow-2xl flex flex-col overflow-hidden animate-card-enter"
      >
        <RpgFrameCorners />

        {/* Drawer Header */}
        <div className="relative z-10 flex items-center justify-between px-5 py-4 border-b border-purple-200/80 dark:border-purple-900/50 bg-white/85 dark:bg-[#1B1330]/90">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-8 h-8 rounded-full object-cover border border-[#C9A45C]/70"
            />
            <div>
              <div className="text-sm font-extrabold tracking-tight text-[#241738] dark:text-white">
                Leapest メニュー
              </div>
              <div className="text-[10px] font-mono tracking-wider text-[#8C6D32] dark:text-[#E4C988]">
                SALON & QUEST DIRECTORY
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#5D4B7A] dark:text-purple-200 transition cursor-pointer"
            aria-label="メニューを閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Adventurer Summary Card */}
          <div className="rounded-2xl border border-[#C9A45C]/45 bg-gradient-to-br from-white via-purple-50/70 to-violet-100/50 dark:from-[#1E1535] dark:via-[#24193E] dark:to-[#19112C] p-4 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-gradient-to-br from-[#C9A45C] to-[#9E7B34] text-white">
                  <Crown className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-[#241738] dark:text-white">
                    {rankTitle}
                  </div>
                  <div className="text-[11px] font-mono text-[#7C602B] dark:text-[#E4C988]">
                    Lv.{level} · {xp.toLocaleString()} XP
                  </div>
                </div>
              </div>
              <div className="text-right font-mono">
                <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                  {masteredCount} / {totalWordsCount}
                </div>
                <div className="text-[10px] text-[#5D4B7A] dark:text-purple-300/70">暗記済み</div>
              </div>
            </div>
          </div>

          {/* Primary Features & Quests */}
          <div className="space-y-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-[#8C6D32] dark:text-[#E4C988] px-1">
              機能・クエスト一覧
            </div>

            <div className="space-y-2">
              {primaryDestinations.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className={`w-full p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                      item.highlight
                        ? 'bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600 border-[#D6B46C]/60 text-white shadow-md hover:opacity-95'
                        : 'bg-white/95 dark:bg-[#1E1535] border-purple-200/90 dark:border-purple-800/60 hover:border-[#C9A45C] dark:hover:border-[#C9A45C]/70 text-[#241738] dark:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`p-2 rounded-xl shrink-0 ${
                          item.highlight
                            ? 'bg-white/15 text-white'
                            : 'bg-purple-50 dark:bg-[#271C42] text-purple-700 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800/50'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold truncate">
                          {item.label}
                        </div>
                        <div
                          className={`text-[11px] truncate ${
                            item.highlight
                              ? 'text-purple-100'
                              : 'text-[#5D4B7A] dark:text-purple-200/70'
                          }`}
                        >
                          {item.desc}
                        </div>
                      </div>
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 ${
                        item.highlight ? 'text-white/80' : 'text-purple-400 dark:text-purple-500'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* System & Admin Tools */}
          <div className="space-y-2 pt-2 border-t border-purple-200/70 dark:border-purple-900/50">
            <div className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-[#6D5B8A] dark:text-purple-300/70 px-1">
              設定・同期・管理
            </div>

            <button
              type="button"
              onClick={() => navigate(() => onOpenSettings('display'))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white/80 dark:bg-[#1E1535] hover:border-purple-400 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center justify-between transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>表示・音声・タイマー詳細設定</span>
              </span>
              <ChevronRight className="w-4 h-4 text-purple-400" />
            </button>

            {onSyncSheet && (
              <button
                type="button"
                onClick={() => {
                  onSyncSheet();
                }}
                disabled={isSyncingSheet}
                className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white/80 dark:bg-[#1E1535] hover:border-purple-400 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center justify-between transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <RefreshCw className={`w-4 h-4 text-purple-600 dark:text-purple-400 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                  <span>スプレッドシート最新データ同期</span>
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white/80 dark:bg-[#1E1535] hover:border-purple-400 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center justify-between transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                {theme === 'light' ? (
                  <Moon className="w-4 h-4 text-purple-600" />
                ) : (
                  <Sun className="w-4 h-4 text-purple-300" />
                )}
                <span>{theme === 'light' ? '濃紫テーマ（ダーク）へ切替' : '淡紫テーマ（ライト）へ切替'}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate(onOpenAdmin)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-white/80 dark:bg-[#1E1535] hover:border-purple-400 text-xs font-bold text-[#5D4B7A] dark:text-purple-200 flex items-center justify-between transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-purple-500 dark:text-purple-400" />
                <span>管理者コンソール</span>
              </span>
              <ChevronRight className="w-4 h-4 text-purple-400" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
