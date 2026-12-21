import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Database,
  Eye,
  Filter,
  Layers,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALPHABET_LOWER,
  ALPHABET_UPPER,
  SampleSource,
  TrainingSample,
} from '../utils/handwritingTrainer';
import {
  HandwritingSampleDetailModal,
  HandwritingSampleThumbnail,
  formatSampleDate,
  formatSampleSourceLabel,
} from './HandwritingSamplePreview';

type SourceFilter = 'all' | SampleSource;
type SortOption = 'newest' | 'oldest' | 'label_asc' | 'strokes_desc';

interface HandwritingSampleTableProps {
  samples: TrainingSample[];
  selectedChar: string;
  isDark: boolean;
  isBusy: boolean;
  pendingDirty: boolean;
  onDeleteSample: (id: string) => Promise<void>;
  onDeleteSamplesBatch: (ids: string[]) => Promise<void>;
  onRecompileModel: () => Promise<void>;
  onLoadBundledDataset: () => Promise<void>;
}

export const HandwritingSampleTable: React.FC<HandwritingSampleTableProps> = ({
  samples,
  selectedChar,
  isDark,
  isBusy,
  pendingDirty,
  onDeleteSample,
  onDeleteSamplesBatch,
  onRecompileModel,
  onLoadBundledDataset,
}) => {
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [charFilter, setCharFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [pageSize, setPageSize] = useState<number>(24);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewSample, setPreviewSample] = useState<TrainingSample | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const sourceCounts = useMemo(() => {
    const counts = {
      all: samples.length,
      manual: 0,
      json_import: 0,
      csv_import: 0,
      synthetic: 0,
    };
    for (const s of samples) {
      counts[s.source] = (counts[s.source] || 0) + 1;
    }
    return counts;
  }, [samples]);

  const charCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of samples) {
      map[s.label] = (map[s.label] || 0) + 1;
    }
    return map;
  }, [samples]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim();
    const qLower = q.toLowerCase();

    const list = samples.filter(s => {
      if (sourceFilter !== 'all' && s.source !== sourceFilter) return false;
      if (charFilter === 'upper') {
        if (s.label < 'A' || s.label > 'Z') return false;
      } else if (charFilter === 'lower') {
        if (s.label < 'a' || s.label > 'z') return false;
      } else if (charFilter !== 'all') {
        if (s.label !== charFilter) return false;
      }

      if (q.length > 0) {
        const matchLabel = q.length === 1 ? s.label === q || s.label.toLowerCase() === qLower : false;
        const matchId = s.id.toLowerCase().includes(qLower);
        if (!matchLabel && !matchId) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'newest') return b.createdAt - a.createdAt;
      if (sortBy === 'oldest') return a.createdAt - b.createdAt;
      if (sortBy === 'label_asc') {
        if (a.label !== b.label) return a.label.localeCompare(b.label);
        return b.createdAt - a.createdAt;
      }
      // strokes_desc
      const sa = a.strokeCount ?? a.orderedStrokes?.length ?? 0;
      const sb = b.strokeCount ?? b.orderedStrokes?.length ?? 0;
      if (sb !== sa) return sb - sa;
      return b.createdAt - a.createdAt;
    });

    return list;
  }, [samples, sourceFilter, charFilter, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  // Prune selectedIds that no longer exist in samples
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const validSet = new Set(samples.map(s => s.id));
    let changed = false;
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (validSet.has(id)) next.add(id);
      else changed = true;
    }
    if (changed) setSelectedIds(next);
  }, [samples, selectedIds]);

  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageItems = useMemo(
    () => filteredAndSorted.slice(startIdx, startIdx + pageSize),
    [filteredAndSorted, startIdx, pageSize]
  );

  const allPageSelected =
    pageItems.length > 0 && pageItems.every(item => selectedIds.has(item.id));

  const toggleSelectAllOnPage = () => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const item of pageItems) next.delete(item.id);
      } else {
        for (const item of pageItems) next.add(item.id);
      }
      return next;
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDeleteOne = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteSample(id);
      setSelectedIds(prev => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    await onDeleteSamplesBatch(ids);
    setSelectedIds(new Set());
  };

  const resetFilters = () => {
    setSourceFilter('all');
    setCharFilter('all');
    setSearchQuery('');
    setCurrentPage(1);
  };

  const hasActiveFilter =
    sourceFilter !== 'all' || charFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <section className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-extrabold text-[#241738] dark:text-purple-50 flex items-center gap-2">
            <Database className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
            <span>④ 登録・学習サンプル管理テーブル（プレビュー＆個別削除）</span>
          </h4>
          <p className="text-xs text-[#6E5B8C] dark:text-purple-300/75 mt-0.5 tabular-nums">
            登録済み {samples.length.toLocaleString()}件中 {filteredAndSorted.length.toLocaleString()}件を表示
            {pendingDirty ? ' · 削除・変更の未反映あり（モデル再統合で認識器へ反映）' : ''}
          </p>
        </div>

        {pendingDirty && samples.length > 0 && (
          <button
            type="button"
            disabled={isBusy}
            onClick={onRecompileModel}
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-bold flex items-center gap-1.5 shadow disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 transition"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>変更をモデルへ反映</span>
          </button>
        )}
      </div>

      {/* Source Segmented Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-purple-50/80 dark:bg-[#271B42] border border-purple-200/70 dark:border-purple-800/60 w-fit max-w-full">
        {(
          [
            { id: 'all', label: 'すべて', count: sourceCounts.all },
            { id: 'manual', label: '手書き', count: sourceCounts.manual },
            { id: 'json_import', label: 'JSON取込', count: sourceCounts.json_import },
            { id: 'csv_import', label: 'CSV取込', count: sourceCounts.csv_import },
            { id: 'synthetic', label: '合成生成', count: sourceCounts.synthetic },
          ] as const
        ).map(tab => {
          const active = sourceFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSourceFilter(tab.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                active
                  ? 'bg-white dark:bg-[#1B142B] text-[#241738] dark:text-purple-50 shadow-xs'
                  : 'text-[#5D4B7A] dark:text-purple-300/80 hover:text-[#241738] dark:hover:text-purple-100'
              }`}
            >
              {tab.label} ({tab.count.toLocaleString()})
            </button>
          );
        })}
      </div>

      {/* Search, Char Filter, Sort, Page Size */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-[#7D6B99] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="文字 (例: B, a) や ID で検索..."
            className="w-full pl-8 pr-8 py-2 rounded-xl border border-purple-200 dark:border-purple-800/70 bg-purple-50/40 dark:bg-[#1B142B] text-xs text-[#241738] dark:text-purple-100 placeholder-[#7D6B99] focus:outline-none focus:border-purple-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCurrentPage(1);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D6B99] hover:text-[#241738] dark:hover:text-purple-100 cursor-pointer"
              aria-label="検索をクリア"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={charFilter}
          onChange={e => {
            setCharFilter(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="文字フィルタ"
          className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B142B] text-xs font-bold text-[#3D2B5A] dark:text-purple-100 tabular-nums"
        >
          <option value="all">全文字 ({samples.length.toLocaleString()})</option>
          <option value="upper">大文字 A–Z</option>
          <option value="lower">小文字 a–z</option>
          <optgroup label="大文字">
            {ALPHABET_UPPER.map(ch => (
              <option key={ch} value={ch}>
                {ch} ({(charCounts[ch] || 0).toLocaleString()})
              </option>
            ))}
          </optgroup>
          <optgroup label="小文字">
            {ALPHABET_LOWER.map(ch => (
              <option key={ch} value={ch}>
                {ch} ({(charCounts[ch] || 0).toLocaleString()})
              </option>
            ))}
          </optgroup>
        </select>

        <button
          type="button"
          onClick={() => {
            setCharFilter(prev => (prev === selectedChar ? 'all' : selectedChar));
            setCurrentPage(1);
          }}
          className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition ${
            charFilter === selectedChar
              ? 'bg-purple-600 border-purple-600 text-white'
              : 'bg-white dark:bg-[#1B142B] border-purple-200 dark:border-purple-800/70 text-[#4B3A69] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/30'
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          <span>「{selectedChar}」で絞込</span>
        </button>

        <select
          value={sortBy}
          onChange={e => {
            setSortBy(e.target.value as SortOption);
            setCurrentPage(1);
          }}
          aria-label="並び順"
          className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B142B] text-xs font-bold text-[#3D2B5A] dark:text-purple-100"
        >
          <option value="newest">新しい順</option>
          <option value="oldest">古い順</option>
          <option value="label_asc">文字順 (A–Z, a–z)</option>
          <option value="strokes_desc">画数が多い順</option>
        </select>

        <select
          value={pageSize}
          onChange={e => {
            setPageSize(Number(e.target.value));
            setCurrentPage(1);
          }}
          aria-label="表示件数"
          className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B142B] text-xs font-bold text-[#3D2B5A] dark:text-purple-100 tabular-nums"
        >
          <option value={24}>24件 / 頁</option>
          <option value={50}>50件 / 頁</option>
          <option value={100}>100件 / 頁</option>
        </select>
      </div>

      {/* Bulk Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-2 text-xs">
          <span className="font-bold text-rose-800 dark:text-rose-200 tabular-nums">
            {selectedIds.size.toLocaleString()}件を選択中
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-[#4B3A69] dark:text-purple-200 font-bold cursor-pointer"
            >
              選択解除
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleDeleteSelected}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>選択した{selectedIds.size}件を削除</span>
            </button>
          </div>
        </div>
      )}

      {/* Empty States or Data Table */}
      {samples.length === 0 ? (
        <div className="rounded-xl border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/40 dark:bg-[#23193A]/40 p-8 text-center space-y-3">
          <div className="text-sm font-bold text-[#241738] dark:text-purple-100">
            登録・学習されたサンプルデータはまだありません
          </div>
          <p className="text-xs text-[#6E5B8C] dark:text-purple-300/75 max-w-md mx-auto">
            上のパッドで手書き登録するか、添付データセットから手書き文字データを読み込んで学習できます。
          </p>
          <button
            type="button"
            disabled={isBusy}
            onClick={onLoadBundledDataset}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
          >
            添付データから学習する
          </button>
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="rounded-xl border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/40 dark:bg-[#23193A]/40 p-8 text-center space-y-3">
          <div className="text-sm font-bold text-[#241738] dark:text-purple-100">
            検索・フィルタ条件に一致するサンプルがありません
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-xs font-bold text-[#3D2B5A] dark:text-purple-100 cursor-pointer"
            >
              フィルタを解除
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-purple-200/80 dark:border-purple-800/60 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-purple-50/80 dark:bg-[#261B3E] border-b border-purple-200/80 dark:border-purple-800/60 text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300">
                <th className="py-2.5 pl-3 pr-2 w-9">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectAllOnPage}
                    className="accent-purple-600 cursor-pointer"
                    aria-label="表示中の全サンプルを選択"
                  />
                </th>
                <th className="py-2.5 px-2 w-16 whitespace-nowrap">プレビュー</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">文字</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">種別・形式</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">特徴量</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">登録日時 / ID</th>
                <th className="py-2.5 pl-2.5 pr-3 text-right whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-100 dark:divide-purple-800/40">
              {pageItems.map(sample => {
                const isChecked = selectedIds.has(sample.id);
                const hasStrokes =
                  Array.isArray(sample.orderedStrokes) && sample.orderedStrokes.length > 0;
                const strokeCount =
                  sample.strokeCount ?? sample.orderedStrokes?.length ?? null;
                const isUpper = sample.label >= 'A' && sample.label <= 'Z';

                return (
                  <tr
                    key={sample.id}
                    className={`transition-colors hover:bg-purple-50/55 dark:hover:bg-[#251A3B]/65 ${
                      isChecked ? 'bg-purple-50/80 dark:bg-[#291C45]/75' : ''
                    }`}
                  >
                    <td className="py-2 pl-3 pr-2 align-middle">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelectOne(sample.id)}
                        className="accent-purple-600 cursor-pointer"
                        aria-label={`${sample.label} (${sample.id}) を選択`}
                      />
                    </td>
                    <td className="py-2 px-2 align-middle">
                      <button
                        type="button"
                        onClick={() => setPreviewSample(sample)}
                        className="group relative block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 cursor-pointer"
                        title="クリックして詳細プレビュー"
                      >
                        <HandwritingSampleThumbnail
                          sample={sample}
                          size={44}
                          isDark={isDark}
                        />
                      </button>
                    </td>
                    <td className="py-2 px-2.5 align-middle whitespace-nowrap">
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-extrabold text-[#241738] dark:text-purple-50">
                          {sample.label}
                        </span>
                        <span className="text-[11px] text-[#6E5B8C] dark:text-purple-300/75">
                          {isUpper ? '大文字' : '小文字'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-2.5 align-middle whitespace-nowrap">
                      <div className="font-bold text-[#3D2B5A] dark:text-purple-100">
                        {formatSampleSourceLabel(sample.source)}
                      </div>
                      <div className="text-[11px] text-[#6E5B8C] dark:text-purple-300/75">
                        {hasStrokes ? '筆跡ストロークあり' : '20×20 画像特徴'}
                      </div>
                    </td>
                    <td className="py-2 px-2.5 align-middle whitespace-nowrap tabular-nums text-[#3D2B5A] dark:text-purple-200">
                      <div>
                        {strokeCount !== null ? `${strokeCount}画` : '—'} · 穴 {sample.holes}
                      </div>
                      <div className="text-[11px] text-[#6E5B8C] dark:text-purple-300/75">
                        縦横比 {sample.aspectRatio.toFixed(2)}
                        {sample.hasUpperDot ? ' · 上点' : ''}
                        {sample.hasCrossbar ? ' · 横棒' : ''}
                      </div>
                    </td>
                    <td className="py-2 px-2.5 align-middle whitespace-nowrap">
                      <div className="tabular-nums text-[#3D2B5A] dark:text-purple-200">
                        {formatSampleDate(sample.createdAt)}
                      </div>
                      <div
                        className="text-[10px] font-mono text-[#7D6B99] dark:text-purple-300/65 max-w-[160px] truncate"
                        title={sample.id}
                      >
                        {sample.id}
                      </div>
                    </td>
                    <td className="py-2 pl-2.5 pr-3 align-middle text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewSample(sample)}
                          className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-700/70 bg-white dark:bg-[#1B142B] hover:bg-purple-50 dark:hover:bg-purple-900/30 text-[#3D2B5A] dark:text-purple-200 font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>プレビュー</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || deletingId === sample.id}
                          onClick={() => handleDeleteOne(sample.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 transition"
                          aria-label={`${sample.label} (${sample.id}) を削除`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>削除</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {filteredAndSorted.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#5D4B7A] dark:text-purple-300/80">
          <div className="tabular-nums">
            全 {filteredAndSorted.length.toLocaleString()} 件中{' '}
            {(startIdx + 1).toLocaleString()}–
            {Math.min(startIdx + pageItems.length, filteredAndSorted.length).toLocaleString()} 件を表示
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(1)}
              className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B142B] disabled:opacity-35 cursor-pointer"
              aria-label="最初のページ"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B142B] disabled:opacity-35 cursor-pointer"
              aria-label="前のページ"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2.5 font-bold tabular-nums text-[#241738] dark:text-purple-100">
              {safePage.toLocaleString()} / {totalPages.toLocaleString()}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B142B] disabled:opacity-35 cursor-pointer"
              aria-label="次のページ"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
              className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B142B] disabled:opacity-35 cursor-pointer"
              aria-label="最後のページ"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Detail Preview Modal */}
      <HandwritingSampleDetailModal
        sample={previewSample}
        isDark={isDark}
        isBusy={isBusy}
        onClose={() => setPreviewSample(null)}
        onDelete={handleDeleteOne}
      />
    </section>
  );
};
