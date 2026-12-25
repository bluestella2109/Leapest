import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Upload, FileText, Sparkles, AlertCircle } from 'lucide-react';
import {
  TextbookLesson,
  createLessonFromPaste,
  lessonToPasteFields,
  parseImportedJsonLessons,
} from '../utils/textbookStorage';

interface TextbookImportModalProps {
  isOpen: boolean;
  editingLesson: TextbookLesson | null;
  onClose: () => void;
  onSaveLesson: (lesson: TextbookLesson) => void;
  onImportLessons: (lessons: TextbookLesson[]) => void;
}

export const TextbookImportModal: React.FC<TextbookImportModalProps> = ({
  isOpen,
  editingLesson,
  onClose,
  onSaveLesson,
  onImportLessons,
}) => {
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState('');
  const [source, setSource] = useState('');
  const [englishText, setEnglishText] = useState('');
  const [japaneseText, setJapaneseText] = useState('');
  const [newWordsText, setNewWordsText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (editingLesson) {
      const f = lessonToPasteFields(editingLesson);
      setTitle(f.title);
      setUnit(f.unit);
      setSource(f.source);
      setEnglishText(f.englishText);
      setJapaneseText(f.japaneseText);
      setNewWordsText(f.newWordsText);
    } else {
      setTitle('');
      setUnit('');
      setSource('');
      setEnglishText('');
      setJapaneseText('');
      setNewWordsText('');
    }
  }, [isOpen, editingLesson]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);

    const nameLower = file.name.toLowerCase();
    if (nameLower.endsWith('.pdf') || /\.(png|jpe?g|webp|gif|heic)$/.test(nameLower)) {
      setErrorMsg(
        'PDF・画像ファイルは直接解析できないため、本文テキストをコピーして下の欄に貼り付けるか、.txt / .md / .json ファイルを選択してください。'
      );
      return;
    }

    try {
      const text = await file.text();
      if (nameLower.endsWith('.json')) {
        const imported = parseImportedJsonLessons(text);
        if (imported.length === 0) {
          setErrorMsg('JSON内に有効な本文データが見つかりませんでした。');
          return;
        }
        onImportLessons(imported);
        onClose();
        return;
      }

      // .txt / .md file → populate fields so user can review & adjust
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (!title.trim() && baseTitle) {
        setTitle(baseTitle);
      }

      // Simple auto-split if file contains a section header for Japanese translation or new words
      const sections = text.replace(/\r\n/g, '\n').split(/\n-{3,}\n/);
      if (sections.length >= 2) {
        setEnglishText(sections[0].trim());
        setJapaneseText(sections[1].trim());
        if (sections[2]) setNewWordsText(sections[2].trim());
      } else {
        setEnglishText(text.trim());
      }
    } catch {
      setErrorMsg('ファイルの読み込みに失敗しました。文字コード（UTF-8）または形式を確認してください。');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!englishText.trim()) {
      setErrorMsg('英文（本文）を入力してください。');
      return;
    }
    const lesson = createLessonFromPaste({
      title: title.trim() || '新しいレッスン',
      unit: unit.trim() || undefined,
      source: source.trim() || undefined,
      englishText,
      japaneseText,
      newWordsText,
      existing: editingLesson ?? undefined,
    });
    onSaveLesson(lesson);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={editingLesson ? '本文を編集' : '教科書の本文を追加'}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-[#FAF7FF] dark:bg-[#19112A] border border-purple-200 dark:border-purple-800/70 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-purple-200/80 dark:border-purple-800/60 bg-white/80 dark:bg-[#1F1634]/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-200 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black text-[#241738] dark:text-white truncate">
                {editingLesson ? '本文を編集' : '教科書の本文を追加'}
              </h2>
              <p className="text-[11px] text-[#6E5B8C] dark:text-purple-300/85 truncate">
                英文を自動分割し、単語帳・熟語帳・構文帳と自動リンクします
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#5D4B7A] dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer shrink-0"
            aria-label="閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Quick file upload */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-purple-50/90 dark:bg-[#23193A]/80 border border-dashed border-purple-300/80 dark:border-purple-700/60">
            <div className="text-xs text-[#4D3B6C] dark:text-purple-200 leading-snug">
              <span className="font-bold">ファイルから読み込む</span>
              <span className="block text-[11px] text-[#7A6699] dark:text-purple-300/80">
                対応: .txt / .md / .json（--- で区切ると 英文 / 日本語訳 / 新出語 に自動振分）
              </span>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#19112A] border border-purple-300 dark:border-purple-700 text-xs font-extrabold text-purple-800 dark:text-purple-100 hover:bg-purple-100/60 dark:hover:bg-purple-900/50 transition cursor-pointer shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>ファイル選択</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.json,.pdf,image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {/* Meta row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200">
                タイトル <span className="text-rose-500">*</span>
              </span>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="例: Lesson 3 The Power of Music"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#120D1D] border border-purple-200 dark:border-purple-800 text-sm text-[#241738] dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200">
                パート / ページ（任意）
              </span>
              <input
                type="text"
                value={unit}
                onChange={e => setUnit(e.target.value)}
                placeholder="例: Part 1 / p.32"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#120D1D] border border-purple-200 dark:border-purple-800 text-sm text-[#241738] dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200">
              教科書名・出典（任意）
            </span>
            <input
              type="text"
              value={source}
              onChange={e => setSource(e.target.value)}
              placeholder="例: CROWN English Communication I"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#120D1D] border border-purple-200 dark:border-purple-800 text-sm text-[#241738] dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </label>

          {/* English text */}
          <label className="block space-y-1">
            <span className="flex items-center justify-between text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200">
              <span>
                英文（本文） <span className="text-rose-500">*</span>
              </span>
              <span className="font-normal text-[#7A6699] dark:text-purple-300/75">
                空行で段落分割・`## 見出し` 対応
              </span>
            </span>
            <textarea
              rows={6}
              value={englishText}
              onChange={e => setEnglishText(e.target.value)}
              placeholder={'## Scene 1\nPaste your English textbook passage here. Sentences are automatically separated for listening and translation.\n\nLeave a blank line between paragraphs.'}
              className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#120D1D] border border-purple-200 dark:border-purple-800 text-sm leading-relaxed text-[#241738] dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500 font-serif"
            />
          </label>

          {/* Japanese translation */}
          <label className="block space-y-1">
            <span className="flex items-center justify-between text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200">
              <span>日本語訳（任意）</span>
              <span className="font-normal text-[#7A6699] dark:text-purple-300/75">
                1文ずつ（句点または改行で）英文に自動対応
              </span>
            </span>
            <textarea
              rows={4}
              value={japaneseText}
              onChange={e => setJapaneseText(e.target.value)}
              placeholder="英文の段落・文の順番に合わせて日本語訳を貼り付けられます。"
              className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#120D1D] border border-purple-200 dark:border-purple-800 text-sm leading-relaxed text-[#241738] dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </label>

          {/* New words */}
          <label className="block space-y-1">
            <span className="flex items-center justify-between text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200">
              <span>新出語リスト（任意・自動で黄色マーカー）</span>
              <span className="font-normal text-[#7A6699] dark:text-purple-300/75">
                1行1語（例: `discover: [動] 発見する`）
              </span>
            </span>
            <textarea
              rows={4}
              value={newWordsText}
              onChange={e => setNewWordsText(e.target.value)}
              placeholder={'discover: [動] 発見する\nenvironment: [名] 環境\nlook forward to: 〜を楽しみにする'}
              className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#120D1D] border border-purple-200 dark:border-purple-800 text-sm leading-relaxed text-[#241738] dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono"
            />
          </label>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-purple-200/60 dark:border-purple-800/50">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-purple-200 dark:border-purple-700 text-xs font-bold text-[#5D4B7A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer"
            >
              キャンセル
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold shadow-sm transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{editingLesson ? '変更を保存' : '本文を登録して学ぶ'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
