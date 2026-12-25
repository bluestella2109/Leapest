import React, { useState, useCallback } from 'react';
import {
  ArrowLeft,
  Users,
  Sun,
  Moon,
  Volume2,
  Info,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Sparkles,
  RotateCcw,
  Menu,
} from 'lucide-react';
import { WordItem, ThemeMode } from '../types';
import { speakWord } from '../utils/audio';

interface PronounsReferenceScreenProps {
  words: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onMasteryChanged: () => void;
  onOpenMenu?: () => void;
}

type PronounCase = 'subject' | 'possessive' | 'object' | 'possessivePronoun' | 'reflexive';

interface CaseDetail {
  en: string;
  jp: string;
  pron: string;
}

interface PronounRow {
  personKey: string;
  category: string;
  subCategory: string;
  subject: CaseDetail;
  possessive: CaseDetail;
  object: CaseDetail;
  possessivePronoun: CaseDetail;
  reflexive: CaseDetail;
}

const PRONOUNS_DATA: PronounRow[] = [
  {
    personKey: '1st-sing',
    category: '一人称 (1st Person)',
    subCategory: '単数 (Singular)',
    subject: { en: 'I', jp: '私は / が', pron: 'アイ' },
    possessive: { en: 'my', jp: '私の', pron: 'マイ' },
    object: { en: 'me', jp: '私を / に', pron: 'ミー' },
    possessivePronoun: { en: 'mine', jp: '私のもの', pron: 'マイン' },
    reflexive: { en: 'myself', jp: '私自身を / 自ら', pron: 'マイセルフ' },
  },
  {
    personKey: '1st-plur',
    category: '一人称 (1st Person)',
    subCategory: '複数 (Plural)',
    subject: { en: 'we', jp: '私たちは / が', pron: 'ウィー' },
    possessive: { en: 'our', jp: '私たちの', pron: 'アワ(アウア)' },
    object: { en: 'us', jp: '私たちを / に', pron: 'アス' },
    possessivePronoun: { en: 'ours', jp: '私たちのもの', pron: 'アワーズ' },
    reflexive: { en: 'ourselves', jp: '私たち自身を / 自ら', pron: 'アワセルブズ' },
  },
  {
    personKey: '2nd-all',
    category: '二人称 (2nd Person)',
    subCategory: '単数・複数共通 (Singular / Plural)',
    subject: { en: 'you', jp: 'あなたは(が) / あなたたちは', pron: 'ユー' },
    possessive: { en: 'your', jp: 'あなたの / あなたたちの', pron: 'ユア' },
    object: { en: 'you', jp: 'あなたを(に) / あなたたちを', pron: 'ユー' },
    possessivePronoun: { en: 'yours', jp: 'あなたのもの / あなたたちのもの', pron: 'ユアーズ' },
    reflexive: { en: 'yourself / yourselves', jp: 'あなた自身 / あなたたち自身', pron: 'ユアセルフ / ユアセルブズ' },
  },
  {
    personKey: '3rd-masc',
    category: '三人称 (3rd Person)',
    subCategory: '男性 (Masculine)',
    subject: { en: 'he', jp: '彼は / が', pron: 'ヒー' },
    possessive: { en: 'his', jp: '彼の', pron: 'ヒズ' },
    object: { en: 'him', jp: '彼を / に', pron: 'ヒム' },
    possessivePronoun: { en: 'his', jp: '彼のもの', pron: 'ヒズ' },
    reflexive: { en: 'himself', jp: '彼自身を / 自ら', pron: 'ヒムセルフ' },
  },
  {
    personKey: '3rd-fem',
    category: '三人称 (3rd Person)',
    subCategory: '女性 (Feminine)',
    subject: { en: 'she', jp: '彼女は / が', pron: 'シー' },
    possessive: { en: 'her', jp: '彼女の', pron: 'ハー' },
    object: { en: 'her', jp: '彼女を / に', pron: 'ハー' },
    possessivePronoun: { en: 'hers', jp: '彼女のもの', pron: 'ハーズ' },
    reflexive: { en: 'herself', jp: '彼女自身を / 自ら', pron: 'ハーセルフ' },
  },
  {
    personKey: '3rd-neut',
    category: '三人称 (3rd Person)',
    subCategory: '中性・事物 (Neuter)',
    subject: { en: 'it', jp: 'それは / が', pron: 'イト' },
    possessive: { en: 'its', jp: 'それの', pron: 'イッツ' },
    object: { en: 'it', jp: 'それを / に', pron: 'イト' },
    possessivePronoun: { en: '—', jp: '（なし）', pron: '—' },
    reflexive: { en: 'itself', jp: 'それ自身を / それ自体', pron: 'イットセルフ' },
  },
  {
    personKey: '3rd-plur',
    category: '三人称 (3rd Person)',
    subCategory: '複数・ジェンダー中立 (Plural)',
    subject: { en: 'they', jp: '彼らは / 彼女らは / それらは', pron: 'デイ' },
    possessive: { en: 'their', jp: '彼らの / それらの', pron: 'ゼア' },
    object: { en: 'them', jp: '彼らを / それらを', pron: 'ゼム' },
    possessivePronoun: { en: 'theirs', jp: '彼らのもの / それらのもの', pron: 'ゼアーズ' },
    reflexive: { en: 'themselves', jp: '彼ら自身を / 自ら', pron: 'ゼムセルブズ' },
  },
];

const CASE_LABELS: { key: PronounCase; title: string; subtitle: string }[] = [
  { key: 'subject', title: '主格', subtitle: '〜は / が' },
  { key: 'possessive', title: '所有格', subtitle: '〜の (+名詞)' },
  { key: 'object', title: '目的格', subtitle: '〜を / に' },
  { key: 'possessivePronoun', title: '所有代名詞', subtitle: '〜のもの' },
  { key: 'reflexive', title: '反身代名詞', subtitle: '〜自身' },
];

export const PronounsReferenceScreen: React.FC<PronounsReferenceScreenProps> = ({
  theme,
  onToggleTheme,
  onBackToHome,
  onOpenMenu,
}) => {
  const [activeTab, setActiveTab] = useState<'table' | 'tips'>('table');
  const [concealedColumns, setConcealedColumns] = useState<Set<PronounCase>>(new Set());
  const [revealedCells, setRevealedCells] = useState<Set<string>>(new Set());

  const toggleColumnConceal = useCallback((col: PronounCase) => {
    setConcealedColumns(prev => {
      const next = new Set(prev);
      if (next.has(col)) {
        next.delete(col);
      } else {
        next.add(col);
      }
      return next;
    });
    setRevealedCells(prev => {
      const next = new Set(prev);
      Array.from(next).forEach(key => {
        if (key.endsWith(`-${col}`)) {
          next.delete(key);
        }
      });
      return next;
    });
  }, []);

  const maskAll = useCallback(() => {
    setConcealedColumns(new Set(['subject', 'possessive', 'object', 'possessivePronoun', 'reflexive']));
    setRevealedCells(new Set());
  }, []);

  const revealAll = useCallback(() => {
    setConcealedColumns(new Set());
    setRevealedCells(new Set());
  }, []);

  const toggleCellReveal = useCallback((cellKey: string) => {
    setRevealedCells(prev => {
      const next = new Set(prev);
      if (next.has(cellKey)) {
        next.delete(cellKey);
      } else {
        next.add(cellKey);
      }
      return next;
    });
  }, []);

  const handlePlayRow = useCallback((row: PronounRow) => {
    const list = [
      row.subject.en,
      row.possessive.en,
      row.object.en,
      row.possessivePronoun.en !== '—' ? row.possessivePronoun.en : '',
      row.reflexive.en.split('/')[0].trim(),
    ].filter(Boolean);
    speakWord(list.join(', '));
  }, []);

  const renderPronounCell = (
    rowIdx: number,
    caseKey: PronounCase,
    data: CaseDetail,
    isPrimaryBold = false
  ) => {
    const cellKey = `${rowIdx}-${caseKey}`;
    const isMaskedByCol = concealedColumns.has(caseKey);
    const isIndividuallyRevealed = revealedCells.has(cellKey);
    const isConcealed = isMaskedByCol && !isIndividuallyRevealed;

    if (isConcealed) {
      return (
        <button
          type="button"
          onClick={() => toggleCellReveal(cellKey)}
          className="w-full min-h-[52px] rounded-xl border border-rose-300 dark:border-rose-900/80 bg-rose-50/80 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 p-2 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center group"
          title="タップでめくる"
        >
          <EyeOff className="w-4 h-4 text-rose-500 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-bold tracking-tight">タップで確認</span>
        </button>
      );
    }

    return (
      <div className="relative group/cell min-h-[52px] flex items-center justify-between gap-1 p-1 rounded-xl hover:bg-purple-50/70 dark:hover:bg-[#251A3E]/70 transition">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span
              className={`font-mono ${
                isPrimaryBold
                  ? 'font-black text-purple-900 dark:text-purple-100 text-base sm:text-lg'
                  : 'font-bold text-purple-800 dark:text-purple-200 text-sm sm:text-base'
              }`}
            >
              {data.en}
            </span>
            {data.pron !== '—' && (
              <span className="text-[10px] font-mono text-purple-700 dark:text-purple-300">
                [{data.pron}]
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#594E78] dark:text-purple-200/80 leading-tight">
            {data.jp}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {data.en !== '—' && (
            <button
              type="button"
              onClick={() => speakWord(data.en.split('/')[0].trim())}
              className="p-1 rounded-lg text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/60 transition cursor-pointer"
              title="発音を聴く"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
          )}

          {isMaskedByCol && (
            <button
              type="button"
              onClick={() => toggleCellReveal(cellKey)}
              className="p-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition cursor-pointer"
              title="再度隠す"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="lg:hidden w-9 h-9 rounded-xl bg-white/85 dark:bg-[#231B42]/85 border border-purple-200/70 dark:border-purple-400/20 flex items-center justify-center text-[#3A2D5C] dark:text-purple-100 hover:border-purple-400/60 transition cursor-pointer shrink-0"
                aria-label="メニューを開く"
                title="メニューを開く"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHome}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span>戻る</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold tracking-tight truncate">
                人称代名詞 完全整理一覧表
              </h1>
              <p className="hidden sm:block text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-purple-700 dark:text-purple-300">
                PERSONAL PRONOUNS TABLE & STUDY DRILL
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-xl bg-purple-100/70 dark:bg-[#261F47] p-1 border border-purple-200/65 dark:border-purple-400/18">
              <button
                type="button"
                onClick={() => setActiveTab('table')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  activeTab === 'table'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-[#4B386B] dark:text-purple-200 hover:text-purple-800'
                }`}
              >
                活用表
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tips')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  activeTab === 'tips'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-[#4B386B] dark:text-purple-200 hover:text-purple-800'
                }`}
              >
                文法・見分け方
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 hover:border-purple-400 transition cursor-pointer shrink-0"
              aria-label="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-3.5 sm:px-6 py-4 sm:py-7 pb-24 md:pb-10 space-y-5">
        {/* Intro Banner */}
        <section className="rounded-2xl sm:rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md p-4 sm:p-5 shadow-sm space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm sm:text-base font-extrabold text-[#1E1638] dark:text-white">
                主格・所有格・目的格・所有代名詞・反身代名詞の5格体系
              </h2>
              <p className="text-xs text-[#594E78] dark:text-purple-200/80 mt-0.5 leading-relaxed">
                英語読解と英作文の核となる人称代名詞の変化です。暗記テスト用フィルターで列を赤シート風に隠してテストできます。
              </p>
            </div>
          </div>
        </section>

        {activeTab === 'table' ? (
          <div key="pronouns-table" className="space-y-3.5 animate-view-slide-in">
            {/* Memorization Mask Controls */}
            <div className="rounded-2xl border border-purple-200/60 dark:border-purple-400/16 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md p-3 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 text-rose-500" />
                  <span>暗記シート（列を隠す）:</span>
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {CASE_LABELS.map(col => {
                    const isMasked = concealedColumns.has(col.key);
                    return (
                      <button
                        key={col.key}
                        type="button"
                        onClick={() => toggleColumnConceal(col.key)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer border ${
                          isMasked
                            ? 'bg-rose-500 text-white border-rose-600 shadow-xs'
                            : 'bg-purple-50/80 dark:bg-[#251A3D] text-[#4B386B] dark:text-purple-200 border-purple-200/65 dark:border-purple-400/18 hover:border-purple-400'
                        }`}
                      >
                        {col.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={maskAll}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 hover:bg-rose-200 transition cursor-pointer"
                >
                  全マスク
                </button>
                <button
                  type="button"
                  onClick={revealAll}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-700 hover:bg-purple-200 transition cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>リセット</span>
                </button>
              </div>
            </div>

            {/* Comprehensive Table */}
            <div className="rounded-2xl sm:rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr className="border-b border-purple-200/65 dark:border-purple-400/20 bg-purple-50/90 dark:bg-[#261F47] text-[11px] font-mono font-extrabold uppercase tracking-wider text-[#4B386B] dark:text-purple-200">
                      <th className="py-3 px-3.5 w-36">人称区分</th>
                      <th className="py-3 px-3.5">
                        <div className="font-extrabold">主格 (S)</div>
                        <div className="text-[10px] text-[#645785] dark:text-purple-300/70 lowercase font-normal">〜は / が</div>
                      </th>
                      <th className="py-3 px-3.5">
                        <div className="font-extrabold">所有格</div>
                        <div className="text-[10px] text-[#645785] dark:text-purple-300/70 lowercase font-normal">〜の (+名詞)</div>
                      </th>
                      <th className="py-3 px-3.5">
                        <div className="font-extrabold">目的格 (O)</div>
                        <div className="text-[10px] text-[#645785] dark:text-purple-300/70 lowercase font-normal">〜を / に</div>
                      </th>
                      <th className="py-3 px-3.5">
                        <div className="font-extrabold">所有代名詞</div>
                        <div className="text-[10px] text-[#645785] dark:text-purple-300/70 lowercase font-normal">〜のもの</div>
                      </th>
                      <th className="py-3 px-3.5">
                        <div className="font-extrabold">反身代名詞</div>
                        <div className="text-[10px] text-[#645785] dark:text-purple-300/70 lowercase font-normal">〜自身</div>
                      </th>
                      <th className="py-3 px-2 text-center w-14">連続</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-100 dark:divide-purple-900/50 text-xs sm:text-sm">
                    {PRONOUNS_DATA.map((row, idx) => (
                      <tr
                        key={row.personKey}
                        className="hover:bg-purple-50/60 dark:hover:bg-[#241A3B]/60 transition"
                      >
                        {/* Person Label */}
                        <td className="py-3.5 px-3.5 align-middle border-r border-purple-100 dark:border-purple-900/40 bg-purple-50/25 dark:bg-[#1A122B]/30">
                          <div className="font-extrabold text-[#1E1638] dark:text-white leading-tight">
                            {row.category}
                          </div>
                          <div className="text-[10px] text-[#645785] dark:text-purple-300/75 mt-0.5">
                            {row.subCategory}
                          </div>
                        </td>

                        {/* Subject */}
                        <td className="py-2.5 px-3 align-middle">
                          {renderPronounCell(idx, 'subject', row.subject, true)}
                        </td>

                        {/* Possessive */}
                        <td className="py-2.5 px-3 align-middle">
                          {renderPronounCell(idx, 'possessive', row.possessive)}
                        </td>

                        {/* Object */}
                        <td className="py-2.5 px-3 align-middle">
                          {renderPronounCell(idx, 'object', row.object)}
                        </td>

                        {/* Possessive Pronoun */}
                        <td className="py-2.5 px-3 align-middle">
                          {renderPronounCell(idx, 'possessivePronoun', row.possessivePronoun)}
                        </td>

                        {/* Reflexive */}
                        <td className="py-2.5 px-3 align-middle">
                          {renderPronounCell(idx, 'reflexive', row.reflexive)}
                        </td>

                        {/* Row sequence voice */}
                        <td className="py-2.5 px-2 align-middle text-center">
                          <button
                            type="button"
                            onClick={() => handlePlayRow(row)}
                            className="p-1.5 rounded-lg border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                            title="行全体（主格〜反身代名詞）を連続発音"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Guide 1: Possessive vs Possessive Pronoun */}
            <div className="rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md p-5 sm:p-6 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300 font-extrabold text-base">
                <Info className="w-5 h-5 shrink-0" />
                <span>1. 所有格 (my, your...) と 所有代名詞 (mine, yours...) の見分け方</span>
              </div>
              <div className="text-xs sm:text-sm text-[#4B386B] dark:text-purple-100 leading-relaxed space-y-2">
                <p>
                  <strong>所有格</strong>は形容詞と同じ働きをし、必ず後ろに<strong className="text-purple-800 dark:text-purple-200">修飾する名詞</strong>が続きます（例: <span className="font-mono bg-purple-100 dark:bg-purple-900/60 px-1 rounded">my car</span>, <span className="font-mono bg-purple-100 dark:bg-purple-900/60 px-1 rounded">their goal</span>）。
                </p>
                <p>
                  <strong>所有代名詞</strong>は「所有格＋名詞」の役割を1語で担う独立した代名詞です。後ろに名詞を置かず単独で主語・補語・目的語になります（例: This umbrella is <span className="font-mono bg-purple-100 dark:bg-purple-900/60 px-1 rounded">mine</span> / この傘は私のものです）。
                </p>
                <div className="p-3 rounded-xl bg-purple-50 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18 text-xs">
                  <strong>注意:</strong> 代名詞 <span className="font-mono">it</span> には現代英語で「所有代名詞」が存在しません。「itsもの」という形はないため注意しましょう。
                </div>
              </div>
            </div>

            {/* Guide 2: Reflexive Pronouns */}
            <div className="rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md p-5 sm:p-6 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300 font-extrabold text-base">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>2. 反身代名詞 (-self / -selves) の2大用法</span>
              </div>
              <div className="space-y-3 text-xs sm:text-sm text-[#4B386B] dark:text-purple-100 leading-relaxed">
                <div className="p-3 rounded-xl bg-purple-50 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18 space-y-1">
                  <div className="font-bold text-purple-900 dark:text-purple-200">
                    A. 再帰用法（主語と目的語が同一のとき）
                  </div>
                  <p>
                    主語が自分自身に対して動作を行う場合、目的語に通常の代名詞ではなく反身代名詞を置きます。
                  </p>
                  <p className="font-mono text-purple-800 dark:text-purple-300">
                    He introduced <strong>himself</strong> to the class.（彼はクラスで自己紹介した）
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-purple-50 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18 space-y-1">
                  <div className="font-bold text-purple-900 dark:text-purple-200">
                    B. 強調用法（「自ら、ほかならぬ〜自身が」）
                  </div>
                  <p>
                    名詞の直後や文末に添えて、その人物自身が直接行ったことを強調します。取り除いても文法的に成立します。
                  </p>
                  <p className="font-mono text-purple-800 dark:text-purple-300">
                    I made this cake <strong>myself</strong>.（私が自力でこのケーキを作った）
                  </p>
                </div>
              </div>
            </div>

            {/* Guide 3: Exam Traps */}
            <div className="rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md p-5 sm:p-6 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300 font-extrabold text-base">
                <Sparkles className="w-5 h-5 shrink-0 text-amber-500" />
                <span>3. 試験で頻出する混同・落とし穴ポイント</span>
              </div>
              <ul className="space-y-2.5 text-xs sm:text-sm text-[#4B386B] dark:text-purple-100 leading-relaxed">
                <li className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60">
                  <strong className="text-amber-900 dark:text-amber-200">its と it's の違い:</strong>
                  <br />
                  <span className="font-mono font-bold">its</span> は「それの」という代名詞の所有格（アポストロフィなし）。
                  <br />
                  <span className="font-mono font-bold">it's</span> は <span className="font-mono">it is</span> または <span className="font-mono">it has</span> の短縮形です。
                </li>
                <li className="p-3 rounded-xl bg-purple-50 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18">
                  <strong className="text-purple-900 dark:text-purple-200">前置詞の後ろは「目的格」:</strong>
                  <br />
                  前置詞の目的語には必ず目的格を使います。
                  <br />
                  例: between you and <span className="font-mono font-bold text-purple-800 dark:text-purple-300">me</span>（ここだけの秘密ですが ※you and I は誤り）
                </li>
                <li className="p-3 rounded-xl bg-purple-50 dark:bg-[#261F47] border border-purple-200/65 dark:border-purple-400/18">
                  <strong className="text-purple-900 dark:text-purple-200">単数の they 用法:</strong>
                  <br />
                  相手の性別が不明な場合や特定しない場合、1人の人間であっても <span className="font-mono font-bold">they / their / them</span> を受けることが現代英語では標準となっています（例: Someone left <span className="font-mono font-bold text-purple-800 dark:text-purple-300">their</span> smartphone.）。
                </li>
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
