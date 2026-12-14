import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  RotateCw,
  Sparkles,
  Save,
  RotateCcw,
  Volume2,
  Database,
  Code2,
  FileSpreadsheet,
  Check,
  Cpu,
  Layers,
} from 'lucide-react';
import { WordItem, LEAP_PARTS, getLeapPart } from '../types';
import { WordOverrideMap } from '../utils/admin';
import { GOOGLE_SHEET_CSV_URL, parseCsv } from '../utils/csv';
import { speakWord } from '../utils/audio';
import { getWordPhonetic } from '../utils/phonetics';
import { WordEntriesCard } from './WordEntriesCard';

interface AdminDebugPanelProps {
  masterWords: WordItem[];
  rawCsvText: string;
  wordOverrides: WordOverrideMap;
  onSaveWordOverride: (
    id: number,
    patch: { word?: string; meaning?: string; example?: string; exampleJp?: string }
  ) => void;
  onRemoveWordOverride: (id: number) => void;
  onClearAllWordOverrides: () => void;
  onForceSyncWithCsv: () => Promise<void>;
  isSyncingSheet: boolean;
  lastSyncedTime: number | null;
}

export const AdminDebugPanel: React.FC<AdminDebugPanelProps> = ({
  masterWords,
  rawCsvText,
  wordOverrides,
  onSaveWordOverride,
  onRemoveWordOverride,
  onClearAllWordOverrides,
  onForceSyncWithCsv,
  isSyncingSheet,
  lastSyncedTime,
}) => {
  const [inspectId, setInspectId] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState('');

  const [editWordInput, setEditWordInput] = useState<string>('');
  const [editMeaningInput, setEditMeaningInput] = useState<string>('');
  const [editExampleInput, setEditExampleInput] = useState<string>('');
  const [editExampleJpInput, setEditExampleJpInput] = useState<string>('');
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const authoritativeCsvWords = useMemo(() => parseCsv(rawCsvText), [rawCsvText]);

  const authoritativeMap = useMemo(() => {
    const map = new Map<number, WordItem>();
    for (const w of authoritativeCsvWords) map.set(w.id, w);
    return map;
  }, [authoritativeCsvWords]);

  const activeMasterMap = useMemo(() => {
    const map = new Map<number, WordItem>();
    for (const w of masterWords) map.set(w.id, w);
    return map;
  }, [masterWords]);

  const discrepancies = useMemo(() => {
    const diffList: Array<{
      id: number;
      csvWord: string;
      csvMeaning: string;
      appWord: string;
      appMeaning: string;
      hasOverride: boolean;
    }> = [];

    const maxId = Math.max(
      authoritativeCsvWords.length > 0 ? Math.max(...authoritativeCsvWords.map(w => w.id)) : 0,
      masterWords.length > 0 ? Math.max(...masterWords.map(w => w.id)) : 0
    );

    for (let id = 1; id <= maxId; id++) {
      const csvItem = authoritativeMap.get(id);
      const appItem = activeMasterMap.get(id);

      if (!csvItem && appItem) {
        diffList.push({
          id,
          csvWord: '（CSV未登録）',
          csvMeaning: '（CSV未登録）',
          appWord: appItem.word,
          appMeaning: appItem.meaning,
          hasOverride: !!wordOverrides[id],
        });
        continue;
      }

      if (csvItem && !appItem) {
        diffList.push({
          id,
          csvWord: csvItem.word,
          csvMeaning: csvItem.meaning,
          appWord: '（サイト未登録）',
          appMeaning: '（サイト未登録）',
          hasOverride: !!wordOverrides[id],
        });
        continue;
      }

      if (csvItem && appItem) {
        const wordDiff = csvItem.word.trim() !== appItem.word.trim();
        const meaningDiff = csvItem.meaning.trim() !== appItem.meaning.trim();
        const exDiff = (csvItem.example || '').trim() !== (appItem.example || '').trim();
        const exJpDiff = (csvItem.exampleJp || '').trim() !== (appItem.exampleJp || '').trim();

        if (wordDiff || meaningDiff || exDiff || exJpDiff) {
          diffList.push({
            id,
            csvWord: csvItem.word,
            csvMeaning: csvItem.meaning,
            appWord: appItem.word,
            appMeaning: appItem.meaning,
            hasOverride: !!wordOverrides[id],
          });
        }
      }
    }

    return diffList;
  }, [authoritativeCsvWords, masterWords, authoritativeMap, activeMasterMap, wordOverrides]);

  const currentAppWord = activeMasterMap.get(inspectId);
  const currentCsvWord = authoritativeMap.get(inspectId);
  const currentOverride = wordOverrides[inspectId];

  useEffect(() => {
    const item = activeMasterMap.get(inspectId);
    if (item) {
      setEditWordInput(item.word);
      setEditMeaningInput(item.meaning);
      setEditExampleInput(item.example || '');
      setEditExampleJpInput(item.exampleJp || '');
    }
  }, [inspectId, activeMasterMap]);

  const handleSelectWord = (id: number) => {
    setInspectId(id);
  };

  const showFeedback = (msg: string) => {
    setStatusFeedback(msg);
    setTimeout(() => setStatusFeedback(null), 3500);
  };

  const handleSaveCurrentWord = () => {
    if (!currentAppWord) return;
    onSaveWordOverride(inspectId, {
      word: editWordInput.trim() || currentAppWord.word,
      meaning: editMeaningInput.trim() || currentAppWord.meaning,
      example: editExampleInput.trim(),
      exampleJp: editExampleJpInput.trim(),
    });
    showFeedback(`単語 No.${inspectId} の修正を保存しました（即時反映）`);
  };

  const handleResetCurrentWordToCsv = () => {
    if (currentCsvWord) {
      onRemoveWordOverride(inspectId);
      setEditWordInput(currentCsvWord.word);
      setEditMeaningInput(currentCsvWord.meaning);
      setEditExampleInput(currentCsvWord.example || '');
      setEditExampleJpInput(currentCsvWord.exampleJp || '');
      showFeedback(`単語 No.${inspectId} をCSVの元表記に復元しました`);
    }
  };

  const handleFixAllDiscrepancies = async () => {
    onClearAllWordOverrides();
    await onForceSyncWithCsv();
    showFeedback('すべての相違点を解消し、CSVファイルと完全同期しました');
  };

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return masterWords
      .filter(
        w =>
          String(w.id) === q ||
          w.word.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [searchQuery, masterWords]);

  const rawCsvLine = useMemo(() => {
    if (!rawCsvText) return '（CSVデータなし）';
    const lines = rawCsvText.split(/\r?\n/);
    for (const l of lines) {
      const trimmed = l.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith(`${inspectId},`)) {
        return trimmed;
      }
    }
    return currentAppWord?.rawCsvLine || `No.${inspectId} の生CSV行が見つかりません`;
  }, [rawCsvText, inspectId, currentAppWord]);

  return (
    <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
      {statusFeedback && (
        <div className="bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-700/80 rounded-2xl px-5 py-3 text-xs text-emerald-800 dark:text-emerald-300 font-bold flex items-center gap-2.5 shadow-md">
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{statusFeedback}</span>
        </div>
      )}

        {/* System & Sync Header */}
      <div className="bg-purple-50/70 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-500 to-violet-600 text-white flex items-center justify-center">
                <Cpu className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-[#241738] dark:text-white tracking-tight">
                データ構造インスペクター & CSV整合性デバッグ
              </h3>
            </div>
            <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70">
              Googleスプレッドシート（5列CSV: No., word, meaning, example, example_jp）との整合性を検証し、1単語単位で編集できます。
            </p>
          </div>

          <button
            onClick={() => onForceSyncWithCsv()}
            disabled={isSyncingSheet}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-sm shrink-0 cursor-pointer"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
            <span>{isSyncingSheet ? 'CSV取得中...' : 'CSVリアルタイム再同期'}</span>
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-800/50 font-mono text-[11px] text-[#5D4B7A] dark:text-purple-300/75 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 truncate">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="truncate text-[#241738] dark:text-purple-100">{GOOGLE_SHEET_CSV_URL}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {lastSyncedTime && (
              <span>
                最終同期: <strong className="text-[#241738] dark:text-white">{new Date(lastSyncedTime).toLocaleTimeString()}</strong>
              </span>
            )}
            <span>
              CSV: <strong className="text-[#241738] dark:text-white">{Math.round((rawCsvText?.length || 0) / 1024)} KB</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 space-y-1">
          <div className="text-[10px] uppercase tracking-wider font-bold text-[#5D4B7A] dark:text-purple-300/75">総単語数</div>
          <div className="text-2xl font-black font-mono text-[#241738] dark:text-white">
            {masterWords.length} <span className="text-xs font-normal text-[#5D4B7A]">語</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 space-y-1">
          <div className="text-[10px] uppercase tracking-wider font-bold text-[#5D4B7A] dark:text-purple-300/75">スキーマ</div>
          <div className="text-lg font-black font-mono text-purple-700 dark:text-purple-300">5-Col CSV</div>
          <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/65 font-mono">id / word / meaning / ex / jp</div>
        </div>

        <div className="p-4 rounded-2xl bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 space-y-1">
          <div className="text-[10px] uppercase tracking-wider font-bold text-[#5D4B7A] dark:text-purple-300/75">相違件数</div>
          <div
            className={`text-2xl font-black font-mono ${
              discrepancies.length > 0 ? 'text-purple-600 dark:text-purple-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {discrepancies.length} <span className="text-xs font-normal">件</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 space-y-1">
          <div className="text-[10px] uppercase tracking-wider font-bold text-[#5D4B7A] dark:text-purple-300/75">個別修正数</div>
          <div className="text-2xl font-black font-mono text-purple-600 dark:text-purple-300">
            {Object.keys(wordOverrides).length} <span className="text-xs font-normal">件</span>
          </div>
        </div>
      </div>

      {/* Part Ranges */}
      <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          <h4 className="text-xs font-bold text-[#241738] dark:text-white uppercase tracking-wider">
            パート構成・範囲インスペクター
          </h4>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {LEAP_PARTS.map(part => {
            const count = masterWords.filter(w => w.id >= part.start && w.id <= part.end).length;
            const expectedCount = part.end - part.start + 1;
            const isFull = count === expectedCount;

            return (
              <div
                key={part.id}
                className="p-3 rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200 dark:border-purple-800/50 text-xs space-y-1 cursor-pointer hover:border-purple-400 transition"
                onClick={() => handleSelectWord(part.start)}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#241738] dark:text-white">{part.shortName}</span>
                  <span className={`text-[10px] font-mono font-bold ${isFull ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-500'}`}>
                    {count}/{expectedCount}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#5D4B7A] dark:text-purple-300/70">
                  No.{part.start} 〜 {part.end}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Discrepancy Scanner */}
      <div className="bg-purple-50/60 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/50 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {discrepancies.length === 0 ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-purple-500" />
            )}
            <h4 className="text-sm font-bold text-[#241738] dark:text-white">
              CSVファイルとサイト表示の相違点チェック
            </h4>
          </div>

          {discrepancies.length > 0 && (
            <button
              onClick={handleFixAllDiscrepancies}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>相違点を一括修正（CSVに一致）</span>
            </button>
          )}
        </div>

        {discrepancies.length === 0 ? (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-3 text-xs text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>現在表示されているすべての単語・意味・例文はCSVと100%一致しています。</span>
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {discrepancies.map(diff => (
              <div
                key={diff.id}
                className="p-3.5 rounded-xl bg-white dark:bg-[#1B142B] border border-purple-300 dark:border-purple-800/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-purple-600 dark:text-purple-400">No.{diff.id}</span>
                    <strong className="text-[#241738] dark:text-white">{diff.appWord}</strong>
                  </div>
                  <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 truncate">
                    CSV: {diff.csvMeaning}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      onRemoveWordOverride(diff.id);
                      showFeedback(`No.${diff.id} をCSVの表記に修正しました`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
                  >
                    CSVに一致
                  </button>
                  <button
                    onClick={() => handleSelectWord(diff.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-purple-100 dark:bg-[#271C3F] text-[#3D2B5A] dark:text-purple-200 text-xs cursor-pointer"
                  >
                    詳細
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Single-Word Inspector & Editor */}
      <div className="bg-purple-50/60 dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/50 rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Code2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          <h4 className="text-sm font-bold text-[#241738] dark:text-white">
            単語データ構造インスペクター & 1単語修正フォーム
          </h4>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#4B386B] dark:text-purple-200 shrink-0">ID (No.):</span>
            <input
              type="number"
              min={1}
              max={masterWords.length || 2300}
              value={inspectId}
              onChange={e =>
                handleSelectWord(Math.max(1, Math.min(masterWords.length || 2300, Number(e.target.value) || 1)))
              }
              className="w-24 bg-white dark:bg-[#161024] border border-purple-300 dark:border-purple-700 rounded-xl px-3 py-2 text-center text-sm font-bold font-mono text-purple-700 dark:text-purple-300"
            />
          </div>

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="単語名または意味で検索してインスペクト..."
              className="w-full bg-white dark:bg-[#161024] border border-purple-300 dark:border-purple-800 rounded-xl pl-9 pr-4 py-2 text-xs text-[#241738] dark:text-white"
            />

            {searchResults.length > 0 && (
              <div className="absolute z-20 top-full left-0 right-0 mt-1.5 bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-800 rounded-xl p-2 shadow-2xl max-h-56 overflow-y-auto space-y-1">
                {searchResults.map(res => (
                  <button
                    key={res.id}
                    onClick={() => {
                      handleSelectWord(res.id);
                      setSearchQuery('');
                    }}
                    className="w-full p-2 rounded-lg hover:bg-purple-50 dark:hover:bg-purple-900/30 text-left flex items-center justify-between text-xs transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">No.{res.id}</span>
                      <strong className="text-[#241738] dark:text-white">{res.word}</strong>
                    </div>
                    <span className="text-[#5D4B7A] dark:text-purple-300/70 truncate max-w-xs">{res.meaning}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {currentAppWord && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-800/50 space-y-2">
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#5D4B7A] dark:text-purple-300/75 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-emerald-500" />
                  <span>生CSVテキスト行（{getLeapPart(inspectId)?.shortName}）</span>
                </div>
                <div className="p-3 rounded-xl bg-purple-50/70 dark:bg-[#23193A] font-mono text-xs text-emerald-700 dark:text-emerald-400 break-all leading-relaxed select-all">
                  {rawCsvLine}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-800/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-[#5D4B7A] dark:text-purple-300/75">
                    アプリ画面プレビュー（\分割・太字・例文対応）
                  </span>
                  <span className="font-ipa text-xs font-medium text-purple-700 dark:text-purple-300">
                    {getWordPhonetic(currentAppWord)}
                  </span>
                </div>
                <WordEntriesCard item={currentAppWord} showExamples={true} compact={true} />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#161024] border border-purple-200 dark:border-purple-800/50 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#241738] dark:text-white">
                    単語データ個別修正エディタ (No.{inspectId})
                  </span>
                  {currentOverride && (
                    <span className="text-[10px] font-mono font-bold text-purple-700 dark:text-purple-300">
                      カスタム修正済
                    </span>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-bold text-[#4B386B] dark:text-purple-200 block mb-1">
                    英単語 (word)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={editWordInput}
                      onChange={e => setEditWordInput(e.target.value)}
                      className="flex-1 bg-purple-50/60 dark:bg-[#23193A] border border-purple-300 dark:border-purple-700 rounded-xl px-3 py-2 text-xs font-bold text-[#241738] dark:text-white"
                    />
                    <button
                      onClick={() => speakWord(editWordInput)}
                      className="p-2 rounded-lg bg-purple-50 dark:bg-[#251B3D] text-purple-600 dark:text-purple-300 cursor-pointer"
                      title="発音テスト"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-[#4B386B] dark:text-purple-200 block mb-1">
                    意味 (meaning — \ で①②分割 / **太字**)
                  </label>
                  <textarea
                    rows={2}
                    value={editMeaningInput}
                    onChange={e => setEditMeaningInput(e.target.value)}
                    className="w-full bg-purple-50/60 dark:bg-[#23193A] border border-purple-300 dark:border-purple-700 rounded-xl px-3 py-2 text-xs text-[#241738] dark:text-white resize-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-[#4B386B] dark:text-purple-200 block mb-1">
                    英語例文 (example)
                  </label>
                  <textarea
                    rows={2}
                    value={editExampleInput}
                    onChange={e => setEditExampleInput(e.target.value)}
                    className="w-full bg-purple-50/60 dark:bg-[#23193A] border border-purple-300 dark:border-purple-700 rounded-xl px-3 py-2 text-xs text-[#241738] dark:text-white resize-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-[#4B386B] dark:text-purple-200 block mb-1">
                    例文の日本語訳 (example_jp)
                  </label>
                  <textarea
                    rows={2}
                    value={editExampleJpInput}
                    onChange={e => setEditExampleJpInput(e.target.value)}
                    className="w-full bg-purple-50/60 dark:bg-[#23193A] border border-purple-300 dark:border-purple-700 rounded-xl px-3 py-2 text-xs text-[#241738] dark:text-white resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-purple-200/70 dark:border-purple-900/50">
                <button
                  onClick={handleSaveCurrentWord}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>この単語を保存</span>
                </button>

                {currentOverride && (
                  <button
                    onClick={handleResetCurrentWordToCsv}
                    className="px-3 py-2.5 rounded-xl border border-purple-300 dark:border-purple-700 text-[#4B386B] dark:text-purple-200 text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>CSVに復元</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
