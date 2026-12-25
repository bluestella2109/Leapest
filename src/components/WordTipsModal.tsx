import React, { useMemo, useState } from 'react';
import { X, Search, Volume2, Copy, Check, Pin, BookMarked } from 'lucide-react';
import { speakWord } from '../utils/audio';
import {
  PublishedWordTip,
  WORD_TIP_CATEGORY_LABELS,
  WordTipCategory,
} from '../utils/wordTipsService';

interface WordTipsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tips: PublishedWordTip[];
}

export const WordTipsModal: React.FC<WordTipsModalProps> = ({ isOpen, onClose, tips }) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | WordTipCategory>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tips.filter(item => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q) ||
        item.tip.toLowerCase().includes(q)
      );
    });
  }, [tips, query, activeCategory]);

  if (!isOpen) return null;

  const handleCopy = async (item: PublishedWordTip) => {
    try {
      const text = `${item.word}：${item.meaning}\n${item.tip}${
        item.exampleEn ? `\n例: ${item.exampleEn}` : ''
      }`;
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(prev => (prev === item.id ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#1E1638]/42 dark:bg-[#0B0816]/70 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="配信メモ・覚え方"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-[28px] leapest-modal overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/88 dark:bg-[#1F183B]/88 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookMarked className="w-5 h-5 text-purple-600 dark:text-purple-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[#1E1330] dark:text-white truncate">
                配信メモ・覚え方
              </h2>
              <p className="text-xs text-[#6D5A8B] dark:text-purple-300/80">
                管理者が届けた英単語のポイントと覚え方
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#6D5A8B] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
            aria-label="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Category Tabs */}
        <div className="px-5 py-3 border-b border-[#EFE8F9] dark:border-purple-400/15 space-y-2.5 bg-[#FAF7FD] dark:bg-[#140D23]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8B76AC] dark:text-purple-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="単語・意味・覚え方で検索..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5DAF3] dark:border-purple-400/20 bg-white dark:bg-[#1E1433] text-sm text-[#1E1330] dark:text-white placeholder:text-[#9A87B8] dark:placeholder:text-purple-400/60"
            />
          </div>
          <div className="flex items-center gap-1 overflow-x-auto">
            {([
              { id: 'all', label: 'すべて' },
              { id: 'word', label: '英単語' },
              { id: 'idiom', label: '英熟語' },
              { id: 'syntax', label: '構文' },
              { id: 'grammar', label: '文法・論表' },
              { id: 'other', label: 'その他' },
            ] as const).map(tab => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    active
                      ? 'bg-[#2B1B47] dark:bg-purple-600 text-white'
                      : 'text-[#5C4978] dark:text-purple-200/80 hover:bg-purple-100/70 dark:hover:bg-purple-900/40'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-2">
          {filtered.length === 0 ? (
            <div className="py-14 text-center text-sm text-[#6D5A8B] dark:text-purple-300/80">
              {tips.length === 0
                ? 'まだ配信された覚え方はありません。'
                : '条件に合うメモが見つかりませんでした。'}
            </div>
          ) : (
            <div className="divide-y divide-[#EFE8F9] dark:divide-purple-900/50">
              {filtered.map(item => (
                <article key={item.id} className="py-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.pinned && <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                        <h3 className="text-lg font-extrabold text-[#1E1330] dark:text-white tracking-tight">
                          {item.word}
                        </h3>
                        <button
                          type="button"
                          onClick={() => speakWord(item.word)}
                          className="p-1.5 rounded-lg text-purple-600 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                          aria-label={`${item.word}の発音を再生`}
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <span className="text-xs text-[#8A76AB] dark:text-purple-300/75">
                          {WORD_TIP_CATEGORY_LABELS[item.category]}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[#473466] dark:text-purple-200 mt-0.5">
                        {item.meaning}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      className="p-2 rounded-lg text-[#6D5A8B] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer shrink-0"
                      aria-label="メモをコピー"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <p className="text-sm text-[#2E2046] dark:text-purple-100/90 leading-relaxed whitespace-pre-wrap">
                    {item.tip}
                  </p>

                  {item.exampleEn && (
                    <div className="pt-1 text-xs sm:text-[13px] text-[#594E78] dark:text-purple-200/80 space-y-0.5">
                      <div className="font-medium">{item.exampleEn}</div>
                      {item.exampleJp && <div>{item.exampleJp}</div>}
                    </div>
                  )}

                  <div className="text-[11px] text-[#9A87B8] dark:text-purple-400/70 tabular-nums">
                    {new Date(item.publishedAtMs || Date.now()).toLocaleDateString('ja-JP', {
                      year: 'numeric',
                      month: 'numeric',
                      day: 'numeric',
                    })}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
