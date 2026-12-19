import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { X, Search, Volume2, Maximize2, BookOpen } from 'lucide-react';
import { WordItem, WordStatus, WordPriority, StudyDataset } from '../types';
import { stripWordMarkup, parseWordEntries } from '../utils/wordFormat';
import { getWordPhonetic } from '../utils/phonetics';
import { speakWord } from '../utils/audio';
import {
  getMasteredWords,
  getVagueWords,
  getWordMissCounts,
  getWordCorrectCounts,
  getWordBookmarks,
  getWordPriorities,
  setWordStatus,
  setWordPriority,
  toggleWordBookmark,
} from '../utils/wordbook';
import { getUserWordNotes, saveUserWordNote } from '../utils/wordInsights';
import { getIdiomInsights, getUserIdiomNotes, saveUserIdiomNote } from '../utils/idiomInsights';
import { getSyntaxInsights, getUserSyntaxNotes, saveUserSyntaxNote } from '../utils/syntaxInsights';
import { WordStatusButtons } from './WordStatusButtons';
import { WordDetailFullscreenModal } from './WordDetailFullscreenModal';

interface QuickDictionaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  words: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  onMasteryChanged: () => void;
}

export const QuickDictionaryModal: React.FC<QuickDictionaryModalProps> = ({
  isOpen,
  onClose,
  words,
  idioms = [],
  syntaxItems = [],
  onMasteryChanged,
}) => {
  const [dataset, setDataset] = useState<StudyDataset>('words');
  const [query, setQuery] = useState('');
  const [localVersion, setLocalVersion] = useState(0);
  const [selectedWordId, setSelectedWordId] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isIdiom = dataset === 'idioms' && idioms.length > 0;
  const isSyntax = dataset === 'syntax' && syntaxItems.length > 0;
  const activeList = isSyntax ? syntaxItems : isIdiom ? idioms : words;

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedWordId === null) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose, selectedWordId]);

  const bumpLocal = useCallback(() => {
    setLocalVersion(v => v + 1);
    onMasteryChanged();
  }, [onMasteryChanged]);

  const activeDataset: StudyDataset = isSyntax ? 'syntax' : isIdiom ? 'idioms' : 'words';
  const masteredSet = useMemo(() => getMasteredWords(activeDataset), [activeDataset, localVersion, isOpen]);
  const vagueSet = useMemo(() => getVagueWords(activeDataset), [activeDataset, localVersion, isOpen]);
  const missCounts = useMemo(() => getWordMissCounts(activeDataset), [activeDataset, localVersion, isOpen]);
  const correctCounts = useMemo(() => getWordCorrectCounts(activeDataset), [activeDataset, localVersion, isOpen]);
  const bookmarkSet = useMemo(() => getWordBookmarks(activeDataset), [activeDataset, localVersion, isOpen]);
  const priorities = useMemo(() => getWordPriorities(activeDataset), [activeDataset, localVersion, isOpen]);
  const userNotes = useMemo(
    () => (isSyntax ? getUserSyntaxNotes() : isIdiom ? getUserIdiomNotes() : getUserWordNotes()),
    [isSyntax, isIdiom, localVersion, isOpen]
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return activeList.slice(0, 20);
    }
    const exactOrPrefix: WordItem[] = [];
    const partial: WordItem[] = [];
    const numericId = /^\d+$/.test(q) ? Number(q) : null;

    for (const w of activeList) {
      if (numericId !== null && w.id === numericId) {
        exactOrPrefix.unshift(w);
        continue;
      }
      const cleanWord = stripWordMarkup(w.word).toLowerCase();
      const cleanMeaning = stripWordMarkup(w.meaning).toLowerCase();
      let matchMeta = false;
      if (isSyntax && !cleanWord.includes(q) && !cleanMeaning.includes(q)) {
        const ins = getSyntaxInsights(w);
        matchMeta =
          ins.synonyms.some(s => s.phrase.toLowerCase().includes(q) || s.meaning.toLowerCase().includes(q)) ||
          ins.antonyms.some(a => a.phrase.toLowerCase().includes(q) || a.meaning.toLowerCase().includes(q)) ||
          ins.patternLabel.toLowerCase().includes(q) ||
          ins.memoryTip.toLowerCase().includes(q);
      } else if (isIdiom && !cleanWord.includes(q) && !cleanMeaning.includes(q)) {
        const ins = getIdiomInsights(w);
        matchMeta =
          ins.synonyms.some(s => s.phrase.toLowerCase().includes(q) || s.meaning.toLowerCase().includes(q)) ||
          ins.antonyms.some(a => a.phrase.toLowerCase().includes(q) || a.meaning.toLowerCase().includes(q));
      }
      if (cleanWord === q || cleanWord.startsWith(q)) {
        exactOrPrefix.push(w);
      } else if (
        cleanWord.includes(q) ||
        cleanMeaning.includes(q) ||
        String(w.id).includes(q) ||
        matchMeta
      ) {
        partial.push(w);
      }
      if (exactOrPrefix.length + partial.length >= 60) break;
    }
    return [...exactOrPrefix, ...partial].slice(0, 40);
  }, [query, activeList, isIdiom, isSyntax]);

  if (!isOpen) return null;

  const selectedWord =
    selectedWordId !== null ? activeList.find(w => w.id === selectedWordId) || null : null;
  const selectedStatus: WordStatus = selectedWord
    ? masteredSet.has(selectedWord.id)
      ? 'mastered'
      : vagueSet.has(selectedWord.id)
      ? 'vague'
      : 'unmemorized'
    : 'unmemorized';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-sm animate-backdrop-fade"
      role="dialog"
      aria-modal="true"
      aria-label="クイック単語検索"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] bg-white dark:bg-[#181128] border border-purple-200 dark:border-purple-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-[#241738] dark:text-white animate-modal-enter mt-4 sm:mt-0"
      >
        {/* Top Search Bar */}
        <div className="p-4 border-b border-purple-100 dark:border-purple-900/50 space-y-2.5 bg-purple-50/70 dark:bg-[#22173B]">
          <div className="flex items-center gap-3">
            <Search className="w-5 h-5 text-purple-600 dark:text-purple-300 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={
                isSyntax
                  ? '英語構文・意味・似た構文・対義構文・番号で検索...'
                  : isIdiom
                  ? '英熟語・意味・言い換え・対義語・番号で検索...'
                  : '英単語・日本語の意味・番号 (No.) で即座に検索...'
              }
              className="flex-1 bg-transparent text-sm sm:text-base font-semibold outline-none placeholder:text-[#7D6C9A] dark:placeholder:text-purple-300/55"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="px-2 py-1 rounded-lg bg-purple-100 dark:bg-purple-900/60 text-xs font-bold text-purple-700 dark:text-purple-200 cursor-pointer"
              >
                クリア
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/50 text-[#5D4B7A] dark:text-purple-200 cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          {(idioms.length > 0 || syntaxItems.length > 0) && (
            <div className="inline-flex flex-wrap p-0.5 rounded-xl bg-purple-100/90 dark:bg-[#181128] border border-purple-200 dark:border-purple-800/60 gap-0.5">
              <button
                type="button"
                onClick={() => {
                  setDataset('words');
                  setSelectedWordId(null);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  activeDataset === 'words' ? 'bg-[#2D1F4B] dark:bg-purple-400 text-white dark:text-[#160F24]' : 'text-[#5D4B7A] dark:text-purple-200'
                }`}
              >
                英単語 ({words.length})
              </button>
              {idioms.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDataset('idioms');
                    setSelectedWordId(null);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    activeDataset === 'idioms' ? 'bg-[#2D1F4B] dark:bg-purple-400 text-white dark:text-[#160F24]' : 'text-[#5D4B7A] dark:text-purple-200'
                  }`}
                >
                  英熟語 ({idioms.length})
                </button>
              )}
              {syntaxItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDataset('syntax');
                    setSelectedWordId(null);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    activeDataset === 'syntax' ? 'bg-[#2D1F4B] dark:bg-purple-400 text-white dark:text-[#160F24]' : 'text-[#5D4B7A] dark:text-purple-200'
                  }`}
                >
                  英語構文 ({syntaxItems.length})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
          {results.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-[#6D5B8A] dark:text-purple-300/75">
              <BookOpen className="w-8 h-8 mx-auto opacity-60" />
              <p className="text-sm font-bold">
                一致する{isSyntax ? '英語構文' : isIdiom ? '英熟語' : '単語'}が見つかりませんでした
              </p>
            </div>
          ) : (
            results.map(w => {
              const status: WordStatus = masteredSet.has(w.id)
                ? 'mastered'
                : vagueSet.has(w.id)
                ? 'vague'
                : 'unmemorized';
              const missCount = missCounts[w.id] || 0;
              const phonetic = isIdiom || isSyntax ? '' : getWordPhonetic(w);
              const firstEntry = parseWordEntries(w)[0];

              return (
                <div
                  key={w.id}
                  className="p-3 rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-purple-50/40 dark:bg-[#211838] hover:border-purple-400 transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div
                    onClick={() => setSelectedWordId(w.id)}
                    className="min-w-0 flex-1 cursor-pointer space-y-0.5"
                  >
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-[#7D6C9A] dark:text-purple-300/75">
                        No.{w.id}
                      </span>
                      <span className="text-base font-extrabold text-[#241738] dark:text-white">
                        {stripWordMarkup(w.word)}
                      </span>
                      {phonetic && (
                        <span className="font-ipa text-[11px] text-[#6D5B8A] dark:text-purple-300/80">
                          {phonetic}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#4B386B] dark:text-purple-100/85 line-clamp-1 font-medium">
                      {firstEntry ? `${firstEntry.posTag ? `${firstEntry.posTag} ` : ''}${stripWordMarkup(firstEntry.meaningText)}` : stripWordMarkup(w.meaning)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => speakWord(stripWordMarkup(w.word))}
                      className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#181128] text-purple-600 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                      title="発音を聴く"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>

                    <WordStatusButtons
                      wordId={w.id}
                      status={status}
                      missCount={missCount}
                      correctCount={correctCounts[w.id] || 0}
                      size="xs"
                      showLabels={false}
                      onSelectStatus={(id, nextStatus) => {
                        setWordStatus(id, nextStatus, undefined, activeDataset);
                        bumpLocal();
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => setSelectedWordId(w.id)}
                      className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#181128] text-purple-600 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                      title="詳細を開く"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2.5 border-t border-purple-100 dark:border-purple-900/50 bg-purple-50/50 dark:bg-[#150E24] flex items-center justify-between text-[11px] text-[#6D5B8A] dark:text-purple-300/75">
          <span>
            全 {activeList.length} {isSyntax ? '構文' : isIdiom ? '熟語' : '語'}から瞬時に検索・ステータス変更が可能
          </span>
          <span className="hidden sm:inline font-mono">Ctrl + K / Cmd + K でいつでも開けます</span>
        </div>
      </div>

      {selectedWord && (
        <WordDetailFullscreenModal
          word={selectedWord}
          wordsList={activeList}
          dataset={activeDataset}
          wordStatus={selectedStatus}
          priority={(priorities[selectedWord.id] || 'none') as WordPriority}
          missCount={missCounts[selectedWord.id] || 0}
          correctCount={correctCounts[selectedWord.id] || 0}
          isBookmarked={bookmarkSet.has(selectedWord.id)}
          customNote={userNotes[selectedWord.id] || ''}
          onClose={() => setSelectedWordId(null)}
          onSelectWordId={id => setSelectedWordId(id)}
          onSelectStatus={(id, s) => {
            setWordStatus(id, s, undefined, activeDataset);
            bumpLocal();
          }}
          onChangePriority={(id, p) => {
            setWordPriority(id, p, activeDataset);
            bumpLocal();
          }}
          onToggleBookmark={id => {
            toggleWordBookmark(id, activeDataset);
            bumpLocal();
          }}
          onSaveNote={(id, note) => {
            if (isSyntax) saveUserSyntaxNote(id, note);
            else if (isIdiom) saveUserIdiomNote(id, note);
            else saveUserWordNote(id, note);
            bumpLocal();
          }}
        />
      )}
    </div>
  );
};
