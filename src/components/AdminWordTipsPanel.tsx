import React, { useEffect, useMemo, useState } from 'react';
import {
  Send,
  Pin,
  PinOff,
  Trash2,
  Edit2,
  Search,
  Volume2,
  Check,
  AlertCircle,
  Loader2,
  BookMarked,
  X,
} from 'lucide-react';
import { WordItem } from '../types';
import { speakWord } from '../utils/audio';
import {
  PublishedWordTip,
  WORD_TIP_CATEGORY_LABELS,
  WordTipCategory,
  deleteWordTip,
  publishWordTip,
  subscribePublishedWordTips,
  updateWordTip,
} from '../utils/wordTipsService';

interface AdminWordTipsPanelProps {
  masterWords: WordItem[];
}

export const AdminWordTipsPanel: React.FC<AdminWordTipsPanelProps> = ({ masterWords }) => {
  const [tips, setTips] = useState<PublishedWordTip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Quick lookup from masterWords
  const [lookup, setLookup] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [word, setWord] = useState('');
  const [meaning, setMeaning] = useState('');
  const [tip, setTip] = useState('');
  const [exampleEn, setExampleEn] = useState('');
  const [exampleJp, setExampleJp] = useState('');
  const [category, setCategory] = useState<WordTipCategory>('word');
  const [pinned, setPinned] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribePublishedWordTips(
      list => {
        setTips(list);
        setIsLoading(false);
      },
      err => {
        setIsLoading(false);
        const msg = err instanceof Error ? err.message : '配信メモの取得に失敗しました';
        setNotice({ type: 'err', text: msg });
      }
    );
    return () => unsub();
  }, []);

  const lookupResults = useMemo(() => {
    const q = lookup.trim().toLowerCase();
    if (!q) return [];
    const num = Number(q);
    return masterWords
      .filter(
        w =>
          (!Number.isNaN(num) && w.id === num) ||
          w.word.toLowerCase().includes(q) ||
          w.meaning.includes(lookup.trim())
      )
      .slice(0, 6);
  }, [lookup, masterWords]);

  const resetForm = () => {
    setEditingId(null);
    setWord('');
    setMeaning('');
    setTip('');
    setExampleEn('');
    setExampleJp('');
    setCategory('word');
    setPinned(false);
  };

  const applyLookupWord = (w: WordItem) => {
    setWord(w.word);
    setMeaning(w.meaning);
    setExampleEn(w.example || '');
    setExampleJp(w.exampleJp || '');
    setCategory('word');
    setLookup('');
  };

  const startEdit = (item: PublishedWordTip) => {
    setEditingId(item.id);
    setWord(item.word);
    setMeaning(item.meaning);
    setTip(item.tip);
    setExampleEn(item.exampleEn);
    setExampleJp(item.exampleJp);
    setCategory(item.category);
    setPinned(item.pinned);
    setNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!word.trim() || !meaning.trim() || !tip.trim()) {
      setNotice({ type: 'err', text: '英単語・意味・覚え方を入力してください' });
      return;
    }
    setIsSaving(true);
    setNotice(null);
    try {
      if (editingId) {
        await updateWordTip(editingId, {
          word,
          meaning,
          tip,
          exampleEn,
          exampleJp,
          category,
          pinned,
        });
        setNotice({ type: 'ok', text: `「${word.trim()}」の配信メモを更新しました` });
      } else {
        await publishWordTip({
          word,
          meaning,
          tip,
          exampleEn,
          exampleJp,
          category,
          pinned,
        });
        setNotice({
          type: 'ok',
          text: `「${word.trim()}」を全学習者へ配信しました`,
        });
      }
      resetForm();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '配信に失敗しました',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePin = async (item: PublishedWordTip) => {
    try {
      await updateWordTip(item.id, {
        word: item.word,
        meaning: item.meaning,
        tip: item.tip,
        exampleEn: item.exampleEn,
        exampleJp: item.exampleJp,
        category: item.category,
        pinned: !item.pinned,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '固定表示の変更に失敗しました',
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteWordTip(id);
      if (editingId === id) resetForm();
      setConfirmDeleteId(null);
      setNotice({ type: 'ok', text: '配信メモを削除しました' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '削除に失敗しました',
      });
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-purple-200/60 dark:border-purple-400/16 bg-purple-50/70 dark:bg-[#221738] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#1E1638] dark:text-purple-50 flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-purple-600 dark:text-purple-300" />
            <span>英単語・覚え方配信（学習者リアルタイム共有）</span>
          </h3>
          <p className="text-xs text-[#594E78] dark:text-purple-200/75 mt-1">
            ここで配信した英単語・語源・ゴロ・覚え方メモは、全学習者のホーム画面と「配信メモ」に即時表示されます。
          </p>
        </div>
        <div className="text-xs font-bold text-[#3D2B5A] dark:text-purple-200 tabular-nums">
          配信中: {tips.length}件
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-200'
          }`}
        >
          {notice.type === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span className="flex-1 min-w-0">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="閉じる"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Composer Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-purple-200/60 dark:border-purple-400/16 bg-white dark:bg-[#1E1533] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-[#1E1638] dark:text-purple-50">
            {editingId ? '配信メモを編集' : '新しい覚え方を配信'}
          </h4>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-[#645785] dark:text-purple-300 hover:underline cursor-pointer"
            >
              編集をキャンセル
            </button>
          )}
        </div>

        {/* Auto-fill from masterWords */}
        {!editingId && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8A76AB] dark:text-purple-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookup}
              onChange={e => setLookup(e.target.value)}
              placeholder="単語帳から自動入力（番号・英単語・意味で検索）..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-purple-200/65 dark:border-purple-400/20 bg-purple-50/40 dark:bg-[#18102A] text-xs text-[#1E1638] dark:text-white placeholder:text-[#8A76AB] dark:placeholder:text-purple-400/60"
            />
            {lookupResults.length > 0 && (
              <div className="mt-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#1F183B] divide-y divide-purple-100 dark:divide-purple-900/50 overflow-hidden">
                {lookupResults.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => applyLookupWord(item)}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-purple-50 dark:hover:bg-purple-900/30 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">
                      <span className="font-mono text-[#8A76AB] dark:text-purple-400 mr-2">
                        #{item.id}
                      </span>
                      <strong className="text-[#1E1638] dark:text-white">{item.word}</strong>
                      <span className="text-[#594E78] dark:text-purple-200/80 ml-2">
                        {item.meaning}
                      </span>
                    </span>
                    <span className="text-[11px] font-bold text-purple-600 dark:text-purple-300 shrink-0">
                      入力
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#594E78] dark:text-purple-200">
              英単語・表現 *
            </label>
            <input
              type="text"
              value={word}
              onChange={e => setWord(e.target.value)}
              maxLength={120}
              placeholder="例: ubiquitous"
              className="w-full px-3 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#18102A] text-sm text-[#1E1638] dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#594E78] dark:text-purple-200">
              意味 *
            </label>
            <input
              type="text"
              value={meaning}
              onChange={e => setMeaning(e.target.value)}
              maxLength={240}
              placeholder="例: どこにでもある、遍在する"
              className="w-full px-3 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#18102A] text-sm text-[#1E1638] dark:text-white"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#594E78] dark:text-purple-200">
            覚え方・語源・ポイント *
          </label>
          <textarea
            value={tip}
            onChange={e => setTip(e.target.value)}
            maxLength={1200}
            rows={3}
            placeholder="語源・語呂合わせ・類義語との違い・試験で問われるポイントなど..."
            className="w-full px-3 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#18102A] text-sm text-[#1E1638] dark:text-white leading-relaxed resize-y"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#594E78] dark:text-purple-200">
              例文（英語・任意）
            </label>
            <input
              type="text"
              value={exampleEn}
              onChange={e => setExampleEn(e.target.value)}
              maxLength={400}
              placeholder="Smartphones are now ubiquitous."
              className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#18102A] text-xs text-[#1E1638] dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#594E78] dark:text-purple-200">
              例文訳（日本語・任意）
            </label>
            <input
              type="text"
              value={exampleJp}
              onChange={e => setExampleJp(e.target.value)}
              maxLength={400}
              placeholder="スマートフォンは今やどこにでもある。"
              className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#18102A] text-xs text-[#1E1638] dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={category}
              onChange={e => setCategory(e.target.value as WordTipCategory)}
              className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#18102A] text-xs font-bold text-[#3D2B5A] dark:text-purple-100"
            >
              {(Object.keys(WORD_TIP_CATEGORY_LABELS) as WordTipCategory[]).map(key => (
                <option key={key} value={key}>
                  {WORD_TIP_CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs font-bold text-[#4B3A69] dark:text-purple-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={pinned}
                onChange={e => setPinned(e.target.checked)}
                className="accent-purple-600"
              />
              <span>先頭に固定表示</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{editingId ? '更新して反映' : '学習者へ配信する'}</span>
          </button>
        </div>
      </form>

      {/* Published List */}
      <section className="space-y-3">
        <h4 className="text-xs font-bold text-[#594E78] dark:text-purple-200/80 tracking-wide">
          配信済みの覚え方一覧
        </h4>
        {isLoading ? (
          <div className="py-8 text-center text-xs text-[#645785] dark:text-purple-300 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>読み込み中...</span>
          </div>
        ) : tips.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-purple-300/70 dark:border-purple-400/18 p-8 text-center text-xs text-[#645785] dark:text-purple-300/80">
            まだ配信された覚え方はありません。上のフォームから最初の1件を配信できます。
          </div>
        ) : (
          <div className="divide-y divide-purple-200/70 dark:divide-purple-800/50 rounded-2xl border border-purple-200/60 dark:border-purple-400/16 bg-white dark:bg-[#1E1533] overflow-hidden">
            {tips.map(item => (
              <div key={item.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.pinned && (
                        <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      )}
                      <span className="text-base font-extrabold text-[#1E1638] dark:text-white">
                        {item.word}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakWord(item.word)}
                        className="p-1 text-purple-600 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 rounded-lg cursor-pointer"
                        aria-label={`${item.word}の発音を再生`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs text-[#645785] dark:text-purple-300/80">
                        {WORD_TIP_CATEGORY_LABELS[item.category]}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#4B3A69] dark:text-purple-200 mt-0.5">
                      {item.meaning}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(item)}
                      className="p-1.5 rounded-lg text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                      title={item.pinned ? '固定解除' : '先頭に固定'}
                    >
                      {item.pinned ? (
                        <PinOff className="w-3.5 h-3.5" />
                      ) : (
                        <Pin className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="p-1.5 rounded-lg text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                      title="編集"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          削除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-1 rounded-lg text-[11px] text-[#645785] dark:text-purple-300 cursor-pointer"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="削除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs sm:text-[13px] text-[#35264F] dark:text-purple-100/90 leading-relaxed whitespace-pre-wrap">
                  {item.tip}
                </p>
                {item.exampleEn && (
                  <div className="pt-1 text-xs text-[#645785] dark:text-purple-300/80 space-y-0.5">
                    <div className="font-medium">{item.exampleEn}</div>
                    {item.exampleJp && <div>{item.exampleJp}</div>}
                  </div>
                )}
                <div className="text-[10px] text-[#8A76AB] dark:text-purple-400/75 tabular-nums">
                  {item.authorName} ·{' '}
                  {new Date(item.publishedAtMs || Date.now()).toLocaleString('ja-JP', {
                    year: 'numeric',
                    month: 'numeric',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
