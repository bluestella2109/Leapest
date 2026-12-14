import React, { useState, useMemo, useEffect } from 'react';
import {
  Play,
  Settings,
  History,
  BookOpen,
  Gamepad2,
  BarChart3,
  Bell,
  Sun,
  Moon,
  Menu,
  ArrowRight,
  Clock,
  Compass,
  Crown,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, ThemeMode } from '../types';
import { getUserProfile, getLearnerRankInfo } from '../utils/history';
import { getSystemNotice } from '../utils/admin';
import { getMasteredWords } from '../utils/wordbook';
import { RpgFrameCorners, RpgSigilDivider } from './RpgDecorations';
import { HamburgerMenuDrawer } from './HamburgerMenuDrawer';
import academyPainting from '../assets/paintings/school_of_athens.jpg';
import portraitPainting from '../assets/paintings/mona_lisa.jpg';
import starryPainting from '../assets/paintings/starry_night.jpg';
import pearlPainting from '../assets/paintings/pearl_earring.jpg';

interface HomeScreenProps {
  settings: TimerSettings;
  words: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onStart: () => void;
  onOpenQuiz: () => void;
  onOpenDashboard: () => void;
  onOpenSettings: (tab?: 'display' | 'time' | 'range' | 'audio') => void;
  onOpenHistory: () => void;
  onOpenWordbook: () => void;
  onOpenAdmin: () => void;
  onQuickIntervalChange: (sec: number) => void;
  onQuickRangeChange: (start: number, end: number) => void;
  onDisplayModeChange: (mode: ScreenDisplayMode) => void;
  onToggleOnlyUnmemorized: () => void;
  onMasteryChanged: () => void;
  isSyncingSheet?: boolean;
  lastSyncedTime?: number | null;
  onSyncSheet?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  words,
  theme,
  onToggleTheme,
  onStart,
  onOpenQuiz,
  onOpenDashboard,
  onOpenSettings,
  onOpenHistory,
  onOpenWordbook,
  onOpenAdmin,
  isSyncingSheet = false,
  onSyncSheet,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Set<number>>(() => getMasteredWords());

  useEffect(() => {
    setMasteredIds(getMasteredWords());
  }, [words]);

  const profile = useMemo(() => getUserProfile(), [words, masteredIds.size]);
  const rankInfo = getLearnerRankInfo(profile.xp || 0);
  const noticeText = getSystemNotice();

  const galleryExhibits = [
    {
      id: 'mona',
      artwork: portraitPainting,
      objectPosition: 'object-top',
      exhibitNo: 'GALLERY II',
      title: '『モナ・リザ』（c. 1503–1519）',
      subtitle: 'レオナルド・ダ・ヴィンチ · ルーヴル美術館',
      featureTitle: '単語図鑑 ＆ 覚え方アーカイブ',
      description:
        '全2,300語の英単語について、丸付き番号ごとの意味・例文・語源の覚え方・トピック・備考を全画面ウィンドウでじっくり学べます。',
      primaryLabel: '単語図鑑を開く',
      primaryIcon: BookOpen,
      onPrimary: onOpenWordbook,
    },
    {
      id: 'starry',
      artwork: starryPainting,
      objectPosition: 'object-center',
      exhibitNo: 'GALLERY III',
      title: '『ローヌ川の星月夜』（1888）',
      subtitle: 'フィンセント・ファン・ゴッホ · オルセー美術館',
      featureTitle: '冒険クエスト ＆ 9種の試練',
      description:
        '4択クイズ、例文空欄補充、スペル試練、神経衰弱、スピード連打、発音リスニングなど9種類のゲームで語彙力を試します。',
      primaryLabel: 'クエストへ出陣',
      primaryIcon: Gamepad2,
      onPrimary: onOpenQuiz,
    },
    {
      id: 'pearl',
      artwork: pearlPainting,
      objectPosition: 'object-top',
      exhibitNo: 'GALLERY IV',
      title: '『真珠の耳飾りの少女』（c. 1665）',
      subtitle: 'ヨハネス・フェルメール · マウリッツハイス美術館',
      featureTitle: '冒険統計 ＆ 精密ペースメーカー',
      description:
        '暗記済み単語の推移グラフや28日間の学習カレンダーで成長を可視化。タイマー秒数や出題範囲も思いのままに設計できます。',
      primaryLabel: '統計ダッシュボード',
      primaryIcon: BarChart3,
      onPrimary: onOpenDashboard,
    },
  ];

  const directoryButtons = [
    {
      title: '精密タイマー学習',
      desc: '1/100秒ペースメーカーで集中反復',
      icon: Play,
      onClick: onStart,
      accent: true,
    },
    {
      title: '単語図鑑（全2,300語）',
      desc: '詳細・標準・一覧と全画面カード',
      icon: BookOpen,
      onClick: onOpenWordbook,
    },
    {
      title: '冒険クエスト（9種）',
      desc: 'RPGバトル＆多彩なクイズに挑戦',
      icon: Gamepad2,
      onClick: onOpenQuiz,
    },
    {
      title: '冒険統計ボード',
      desc: '暗記推移グラフ・学習日数カレンダー',
      icon: BarChart3,
      onClick: onOpenDashboard,
    },
    {
      title: '学習履歴・ランク',
      desc: '獲得EXP・冒険ランク・過去の記録',
      icon: History,
      onClick: onOpenHistory,
    },
    {
      title: 'タイマー・出題設定',
      desc: '秒数・Part範囲・表示・音声を調整',
      icon: Settings,
      onClick: () => onOpenSettings('time'),
    },
  ];

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col justify-between relative z-10 overflow-x-hidden transition-colors duration-300">
      {/* Subtle Pale Amethyst & Champagne Glow Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="animate-sun-drift absolute -top-28 -left-24 w-[520px] h-[520px] rounded-full bg-purple-300/30 dark:bg-purple-600/15 blur-3xl" />
        <div
          className="animate-sun-drift absolute top-40 -right-28 w-[460px] h-[460px] rounded-full bg-[#E4C988]/20 dark:bg-[#C9A45C]/10 blur-3xl"
          style={{ animationDelay: '3s' }}
        />
      </div>

      {/* Minimal Royal Top Bar: Brand + Theme + Hamburger Menu Button */}
      <header className="sticky top-0 z-30 border-b border-[#C9A45C]/40 dark:border-[#C9A45C]/25 bg-[#FAF7FF]/92 dark:bg-[#120D1D]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-10 h-10 rounded-full object-cover shadow-md border-2 border-[#C9A45C]/75"
            />
            <span className="text-xl font-extrabold tracking-tight text-[#241738] dark:text-[#F7F3FF] whitespace-nowrap">
              Leapest
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white/90 dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 hover:border-[#C9A45C] transition cursor-pointer"
              title={theme === 'light' ? '濃紫テーマに切替' : '淡紫テーマに切替'}
              aria-label="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-[#C9A45C]/70 bg-gradient-to-r from-[#2D1F4B] to-[#3B2863] dark:from-[#271B42] dark:to-[#352459] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm hover:opacity-95 transition cursor-pointer"
              aria-label="メニューを開く"
              aria-expanded={isMenuOpen}
            >
              <Menu className="w-4 h-4 text-[#E4C988]" />
              <span>メニュー</span>
            </button>
          </div>
        </div>
      </header>

      {/* Optional Admin Notice */}
      {noticeText && (
        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-purple-100 to-violet-100 dark:from-purple-950/70 dark:to-violet-950/70 border border-[#C9A45C]/50 text-xs font-semibold text-purple-950 dark:text-purple-100 flex items-center justify-center gap-2 shadow-xs">
            <Bell className="w-3.5 h-3.5 text-[#A88438] dark:text-[#E4C988] shrink-0" />
            <span>{noticeText}</span>
          </div>
        </div>
      )}

      {/* Main Western Palace Guide & Gallery Showcase */}
      <main className="relative z-10 flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-10 space-y-10">
        {/* Hero Salon: Site Introduction + Classical School of Athens Painting + Primary CTA */}
        <section className="relative animate-card-enter rounded-[2rem] border-2 border-[#C9A45C]/65 dark:border-[#C9A45C]/40 bg-white/92 dark:bg-[#181128]/95 p-6 sm:p-9 lg:p-11 shadow-2xl shadow-purple-950/10 dark:shadow-black/60 overflow-hidden">
          <RpgFrameCorners />

          {/* Inner filigree border accent */}
          <div className="pointer-events-none absolute inset-3 rounded-[1.45rem] border border-[#C9A45C]/30 dark:border-[#C9A45C]/20" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left: Site Guide & Action Gateways */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-6 py-1">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.22em] text-[#8C6D32] dark:text-[#E4C988]">
                  <Crown className="w-4 h-4" />
                  <span>LEAPEST GRAND SALON · 必修英単語2300</span>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-[#241738] dark:text-white leading-[1.2] text-balance">
                  西洋の宮殿と名画に抱かれる、
                  <span className="text-purple-700 dark:text-purple-300">優雅なる語彙の旅。</span>
                </h1>

                <p className="text-sm sm:text-base text-[#4B386B] dark:text-purple-100/85 leading-relaxed">
                  <strong>Leapest（リーペスト）</strong>へようこそ。ここは高校必修英単語2,300語を、
                  1/100秒精度の<strong>精密タイマー</strong>、語源と例文を深く味わう<strong>単語図鑑</strong>、
                  9種類の<strong>冒険クイズアリーナ</strong>、そして学習の歩みを描く<strong>冒険統計ダッシュボード</strong>で楽しく制覇するための総合学習サロンです。
                </p>

                {/* Quiet unboxed status metadata */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#5D4B7A] dark:text-purple-200/80 pt-1">
                  <span className="font-mono font-bold text-[#8C6D32] dark:text-[#E4C988]">
                    Lv.{rankInfo.level} {rankInfo.title}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    収録語数 <strong className="font-mono text-[#241738] dark:text-white">{words.length.toLocaleString()}語</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    現在の暗記済み <strong className="font-mono text-emerald-700 dark:text-emerald-400">{masteredIds.size}語</strong>
                  </span>
                </div>
              </div>

              {/* Primary Buttons to Launch Core Features & Quests */}
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={onStart}
                    className="py-4 px-5 rounded-2xl bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-purple-600/25 border border-[#E4C988]/40 flex items-center justify-center gap-2.5 transition transform hover:-translate-y-0.5 cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>タイマー学習を始める</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenQuiz}
                    className="py-4 px-5 rounded-2xl bg-[#2D1F4B] dark:bg-purple-400 hover:opacity-95 text-purple-50 dark:text-[#160F24] font-extrabold text-sm sm:text-base shadow-lg border border-[#C9A45C]/55 flex items-center justify-center gap-2.5 transition transform hover:-translate-y-0.5 cursor-pointer"
                  >
                    <Gamepad2 className="w-5 h-5" />
                    <span>冒険クエスト（9種）</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenWordbook}
                    className="py-3 px-4 rounded-xl border border-[#C9A45C]/50 bg-purple-50/75 dark:bg-[#23193A] hover:border-[#C9A45C] text-xs font-bold text-[#241738] dark:text-purple-100 flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-purple-600 dark:text-purple-300" />
                    <span>単語図鑑</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenDashboard}
                    className="py-3 px-4 rounded-xl border border-[#C9A45C]/50 bg-purple-50/75 dark:bg-[#23193A] hover:border-[#C9A45C] text-xs font-bold text-[#241738] dark:text-purple-100 flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <BarChart3 className="w-4 h-4 text-purple-600 dark:text-purple-300" />
                    <span>統計ボード</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMenuOpen(true)}
                    className="col-span-2 sm:col-span-1 py-3 px-4 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:border-[#C9A45C] text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Menu className="w-4 h-4 text-[#A88438] dark:text-[#E4C988]" />
                    <span>全メニュー</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Ornate Museum Frame featuring Famous Renaissance Academy Painting */}
            <div className="lg:col-span-6 flex flex-col">
              <figure className="h-full flex flex-col justify-between rounded-2xl p-3 sm:p-4 bg-gradient-to-br from-[#EFE6D2] via-[#E3D2B0] to-[#C9A45C]/55 dark:from-[#2A1F3D] dark:via-[#231935] dark:to-[#3E2F4C] border-2 border-[#C9A45C]/80 shadow-xl">
                <div className="relative flex-1 min-h-[260px] sm:min-h-[320px] rounded-xl overflow-hidden bg-[#201633] border border-[#8C6D32]/60 shadow-inner">
                  <img
                    src={academyPainting}
                    alt="ラファエロ・サンティ『アテネの学堂』（1509–1511）"
                    className="w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
                </div>
                <figcaption className="pt-3 px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[#2C1E10] dark:text-[#F4E6C8]">
                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-[#785923] dark:text-[#E4C988]">
                      GALLERY I · HIGH RENAISSANCE
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold">
                      『アテネの学堂』（ラファエロ・サンティ, 1509–1511）
                    </div>
                  </div>
                  <span className="text-[11px] font-medium opacity-80">
                    ヴァチカン美術館
                  </span>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* Classical Gallery Divider */}
        <RpgSigilDivider label="GALERIE DES CHEFS-D'ŒUVRE · 各機能と名画のご案内" />

        {/* Famous Western Paintings Exhibition + Feature / Quest Gateways */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {galleryExhibits.map((ex, idx) => {
            const Icon = ex.primaryIcon;
            return (
              <article
                key={ex.id}
                className="relative animate-card-enter flex flex-col justify-between rounded-3xl border border-[#C9A45C]/55 dark:border-[#C9A45C]/35 bg-white/95 dark:bg-[#1B142B]/95 p-4 sm:p-5 shadow-xl shadow-purple-950/10 dark:shadow-black/50 overflow-hidden"
                style={{ animationDelay: `${idx * 80}ms` }}
              >
                <RpgFrameCorners />

                <div className="relative z-10 space-y-4">
                  {/* Double-beveled Museum Oil Painting Frame */}
                  <figure className="rounded-2xl p-2.5 bg-gradient-to-br from-[#F3EAD5] via-[#DFC99B] to-[#C29C4E]/60 dark:from-[#2B2040] dark:via-[#221936] dark:to-[#3A2C4A] border border-[#C9A45C]/75 shadow-md">
                    <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#1D1330] border border-[#8C6D32]/50">
                      <img
                        src={ex.artwork}
                        alt={ex.title}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover ${ex.objectPosition} transition-transform duration-500 hover:scale-103`}
                      />
                    </div>
                    <figcaption className="pt-2.5 px-1 space-y-0.5 text-[#2C1E10] dark:text-[#F4E6C8]">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#785923] dark:text-[#E4C988]">
                        {ex.exhibitNo}
                      </div>
                      <div className="text-sm font-extrabold leading-snug">{ex.title}</div>
                      <div className="text-[11px] opacity-80">{ex.subtitle}</div>
                    </figcaption>
                  </figure>

                  {/* Site Feature Guide */}
                  <div className="space-y-1.5 px-1">
                    <h2 className="text-base sm:text-lg font-extrabold text-[#241738] dark:text-white">
                      {ex.featureTitle}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#5D4B7A] dark:text-purple-200/80 leading-relaxed">
                      {ex.description}
                    </p>
                  </div>
                </div>

                {/* Gateway CTA Button */}
                <div className="relative z-10 pt-5">
                  <button
                    type="button"
                    onClick={ex.onPrimary}
                    className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white text-xs sm:text-sm font-extrabold shadow-md border border-[#E4C988]/30 flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Icon className="w-4 h-4" />
                    <span>{ex.primaryLabel}</span>
                    <ArrowRight className="w-4 h-4 opacity-85" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        {/* Clean Directory of All Features & Quests Buttons */}
        <section className="relative rounded-3xl border border-[#C9A45C]/45 dark:border-[#C9A45C]/30 bg-white/92 dark:bg-[#1B142B]/92 p-5 sm:p-7 shadow-lg space-y-5 overflow-hidden">
          <RpgFrameCorners />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-[#A88438] dark:text-[#E4C988]" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#241738] dark:text-white">
                すべての機能・クエストへ
              </h2>
            </div>
            <p className="text-xs text-[#5D4B7A] dark:text-purple-200/75">
              右上のハンバーガーメニューからも、いつでもすべての機能にアクセスできます
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {directoryButtons.map(btn => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.title}
                  type="button"
                  onClick={btn.onClick}
                  className={`p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                    btn.accent
                      ? 'bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600 border-[#E4C988]/50 text-white shadow-md hover:opacity-95'
                      : 'bg-purple-50/75 dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 hover:border-[#C9A45C] text-[#241738] dark:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2.5 rounded-xl shrink-0 ${
                        btn.accent
                          ? 'bg-white/15 text-white'
                          : 'bg-white dark:bg-[#181128] text-purple-700 dark:text-purple-300 border border-[#C9A45C]/40'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold truncate">{btn.title}</div>
                      <div
                        className={`text-[11px] truncate ${
                          btn.accent ? 'text-purple-100' : 'text-[#5D4B7A] dark:text-purple-200/75'
                        }`}
                      >
                        {btn.desc}
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    className={`w-4 h-4 shrink-0 ${
                      btn.accent ? 'text-white/85' : 'text-[#A88438] dark:text-[#E4C988]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 pb-6 pt-2 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#6D5B8A] dark:text-purple-300/65">
        <span>Leapest — 必修英単語2300 西洋学習サロン</span>
        <span className="inline-flex items-center gap-1.5 font-mono">
          <Clock className="w-3.5 h-3.5 text-[#A88438] dark:text-[#E4C988]" />
          <span>タイマー / 単語図鑑 / クエスト / 統計ダッシュボードはメニューから開けます</span>
        </span>
      </footer>

      {/* Hamburger Menu Drawer */}
      <HamburgerMenuDrawer
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onStartTimer={onStart}
        onOpenWordbook={onOpenWordbook}
        onOpenQuiz={onOpenQuiz}
        onOpenDashboard={onOpenDashboard}
        onOpenHistory={onOpenHistory}
        onOpenSettings={onOpenSettings}
        onOpenAdmin={onOpenAdmin}
        onSyncSheet={onSyncSheet}
        isSyncingSheet={isSyncingSheet}
        rankTitle={rankInfo.title}
        level={rankInfo.level}
        xp={profile.xp || 0}
        masteredCount={masteredIds.size}
        totalWordsCount={words.length}
      />
    </div>
  );
};
