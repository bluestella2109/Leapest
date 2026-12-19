import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  TrendingUp,
  Calendar,
  Award,
  Flame,
  Clock,
  BookOpen,
  CheckCircle2,
  Crown,
  Shield,
  Swords,
  Compass,
  Trophy,
  Sparkles,
  BarChart3,
  Target,
  Triangle,
  Layers,
} from 'lucide-react';
import { WordItem, IDIOM_PARTS, SYNTAX_PARTS } from '../types';
import {
  getStoredSessions,
  getUserProfile,
  getLearnerRankInfo,
  getStudyDaysStats,
  getDashboardProgressionSeries,
  getMasteryRateByPart,
  formatDurationShort,
  formatDurationHuman,
  DashboardDayPoint,
} from '../utils/history';
import {
  getMasteredWords,
  getVagueWords,
  getWordMissCounts,
  getWeakWords,
  getDailyNewMasteredMap,
} from '../utils/wordbook';
import { stripWordMarkup } from '../utils/wordFormat';

interface DashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  words: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  onOpenWordbook?: () => void;
  onOpenIdioms?: () => void;
  onOpenSyntax?: () => void;
  onOpenQuiz?: () => void;
}

export const DashboardModal: React.FC<DashboardModalProps> = ({
  isOpen,
  onClose,
  words,
  idioms = [],
  syntaxItems = [],
  onOpenWordbook,
  onOpenIdioms,
  onOpenSyntax,
  onOpenQuiz,
}) => {
  const [rangeDays, setRangeDays] = useState<14 | 30>(14);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setRefreshTick(t => t + 1);
      setHoveredIdx(null);
    }
  }, [isOpen]);

  const sessions = useMemo(() => getStoredSessions(), [refreshTick]);
  const profile = useMemo(() => getUserProfile(), [refreshTick]);
  const masteredIds = useMemo(() => getMasteredWords(), [refreshTick]);
  const vagueIds = useMemo(() => getVagueWords(), [refreshTick]);
  const missCounts = useMemo(() => getWordMissCounts(), [refreshTick]);
  const weakWords = useMemo(() => getWeakWords(words), [words, refreshTick]);
  const idiomMasteredIds = useMemo(() => getMasteredWords('idioms'), [refreshTick]);
  const idiomVagueIds = useMemo(() => getVagueWords('idioms'), [refreshTick]);
  const idiomWeakCount = useMemo(
    () => (idioms.length > 0 ? getWeakWords(idioms, undefined, 'idioms').length : 0),
    [idioms, refreshTick]
  );
  const syntaxMasteredIds = useMemo(() => getMasteredWords('syntax'), [refreshTick]);
  const syntaxVagueIds = useMemo(() => getVagueWords('syntax'), [refreshTick]);
  const syntaxWeakCount = useMemo(
    () => (syntaxItems.length > 0 ? getWeakWords(syntaxItems, undefined, 'syntax').length : 0),
    [syntaxItems, refreshTick]
  );
  const dailyNewMap = useMemo(() => getDailyNewMasteredMap(), [refreshTick]);

  const rankInfo = useMemo(() => getLearnerRankInfo(profile.xp || 0), [profile.xp]);
  const studyDaysStats = useMemo(
    () => getStudyDaysStats(sessions, dailyNewMap),
    [sessions, dailyNewMap]
  );

  const series = useMemo(
    () => getDashboardProgressionSeries(sessions, rangeDays, masteredIds.size),
    [sessions, rangeDays, masteredIds.size]
  );

  const calendar28 = useMemo(
    () => getDashboardProgressionSeries(sessions, 28, masteredIds.size),
    [sessions, masteredIds.size]
  );

  const partStats = useMemo(
    () => getMasteryRateByPart(words, masteredIds),
    [words, masteredIds]
  );

  const todayPoint = series[series.length - 1];
  const masteryPct = words.length > 0 ? Math.round((masteredIds.size / words.length) * 1000) / 10 : 0;

  // Compute SVG chart geometry for Memorized Words Trajectory
  const chartData = useMemo(() => {
    const W = 680;
    const H = 220;
    const padL = 44;
    const padR = 18;
    const padT = 18;
    const padB = 34;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const maxValRaw = Math.max(...series.map(p => p.cumulativeMastered), 10);
    const step = maxValRaw <= 20 ? 5 : maxValRaw <= 100 ? 20 : maxValRaw <= 500 ? 100 : 250;
    const maxY = Math.ceil(maxValRaw / step) * step;

    const pts = series.map((p, idx) => {
      const x =
        series.length > 1
          ? padL + (idx / (series.length - 1)) * innerW
          : padL + innerW / 2;
      const y = padT + innerH - (p.cumulativeMastered / Math.max(1, maxY)) * innerH;
      return { x, y, point: p };
    });

    let linePath = '';
    let areaPath = '';
    if (pts.length > 0) {
      linePath = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
      areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;
    }

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map(ratio => ({
      val: Math.round(maxY * ratio),
      y: padT + innerH - ratio * innerH,
    }));

    return { W, H, padL, padR, padT, padB, innerW, innerH, maxY, pts, linePath, areaPath, yTicks };
  }, [series]);

  const maxStudyMin = useMemo(
    () => Math.max(10, Math.ceil(Math.max(...series.map(s => s.durationMinutes), 5) / 5) * 5),
    [series]
  );

  // RPG Achievements based on real metrics
  const achievements = useMemo(() => {
    const masteredCount = masteredIds.size;
    return [
      {
        id: 'first_step',
        title: '冒険の第一歩',
        desc: '1語以上を暗記済みにする',
        unlocked: masteredCount >= 1,
        icon: Compass,
      },
      {
        id: 'scholar_50',
        title: '言葉の探究者',
        desc: '50語以上の暗記を達成',
        unlocked: masteredCount >= 50,
        icon: Swords,
      },
      {
        id: 'paladin_250',
        title: '語彙の聖騎士',
        desc: '250語以上の暗記を達成',
        unlocked: masteredCount >= 250,
        icon: Shield,
      },
      {
        id: 'streak_3',
        title: '三日間の継続',
        desc: '学習日数3日以上を達成',
        unlocked: studyDaysStats.totalStudyDays >= 3,
        icon: Flame,
      },
      {
        id: 'streak_7',
        title: '週間の覇者',
        desc: '最長連続7日学習を達成',
        unlocked: studyDaysStats.longestStreakDays >= 7 || profile.streakDays >= 7,
        icon: Crown,
      },
      {
        id: 'quiz_hero',
        title: 'アリーナ英雄',
        desc: 'ゲーム最高スコア1,000pt突破',
        unlocked: (profile.quizBestScore || 0) >= 1000,
        icon: Trophy,
      },
    ];
  }, [masteredIds.size, studyDaysStats, profile.streakDays, profile.quizBestScore]);

  if (!isOpen) return null;

  const activeHoverPoint: DashboardDayPoint | null =
    hoveredIdx !== null && series[hoveredIdx] ? series[hoveredIdx] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-[#1B112B]/65 dark:bg-black/85 backdrop-blur-md animate-backdrop-fade">
      <div className="relative w-full max-w-5xl bg-[#FAF7FF] dark:bg-[#161024] border border-purple-200 dark:border-purple-800/60 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-modal-enter">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-7 py-3.5 sm:py-5 border-b border-purple-200/80 dark:border-purple-900/50 bg-white/80 dark:bg-[#1E1533]/80 backdrop-blur-sm gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/assets/aistudio/IMG_0088_76d3f81d.png"
              alt="Leapest ロゴ"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover shadow-md border-2 border-purple-300 dark:border-purple-600 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-extrabold text-[#241738] dark:text-white tracking-tight truncate">
                Leapest 統計ダッシュボード
              </h2>
              <p className="hidden sm:block text-xs text-[#5D4B7A] dark:text-purple-200/75">
                暗記済み単語の推移・学習日数カレンダー・Part攻略進捗・RPG実績
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:inline-flex p-1 rounded-xl bg-purple-100/80 dark:bg-[#271C3F] border border-purple-200 dark:border-purple-800/60">
              {([14, 30] as const).map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setRangeDays(d);
                    setHoveredIdx(null);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    rangeDays === d
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-[#5D4B7A] dark:text-purple-200/75 hover:text-[#241738] dark:hover:text-white'
                  }`}
                >
                  {d}日間
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 sm:p-2 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#5D4B7A] dark:text-purple-300 transition cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-5 sm:space-y-6">
          {/* Mobile Range Switcher */}
          <div className="sm:hidden flex justify-end">
            <div className="inline-flex p-1 rounded-xl bg-purple-100/80 dark:bg-[#271C3F] border border-purple-200 dark:border-purple-800/60">
              {([14, 30] as const).map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setRangeDays(d);
                    setHoveredIdx(null);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    rangeDays === d
                      ? 'bg-purple-600 text-white'
                      : 'text-[#5D4B7A] dark:text-purple-200/75'
                  }`}
                >
                  {d}日間
                </button>
              ))}
            </div>
          </div>

          {/* 4 Hero RPG KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            <div className="relative bg-white dark:bg-[#1E1533] border border-purple-200/90 dark:border-purple-800/50 rounded-2xl p-4 shadow-xs space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5D4B7A] dark:text-purple-200/75 font-semibold">
                <span>暗記済み単語</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-[#241738] dark:text-white">
                {masteredIds.size.toLocaleString()}
                <span className="text-xs font-normal text-[#6D5B8A] dark:text-purple-300/70 ml-1">
                  / {words.length.toLocaleString()}語
                </span>
              </div>
              <div className="text-[11px] font-mono text-purple-700 dark:text-purple-300 font-semibold">
                制覇率 {masteryPct}% · 今日 +{todayPoint?.newlyMastered || 0}語
              </div>
            </div>

            <div className="relative bg-white dark:bg-[#1E1533] border border-purple-200/90 dark:border-purple-800/50 rounded-2xl p-4 shadow-xs space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5D4B7A] dark:text-purple-200/75 font-semibold">
                <span>累計学習日数</span>
                <Calendar className="w-4 h-4 text-purple-500" />
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-[#241738] dark:text-white">
                {studyDaysStats.totalStudyDays}
                <span className="text-xs font-normal text-[#6D5B8A] dark:text-purple-300/70 ml-1">日</span>
              </div>
              <div className="text-[11px] font-mono text-purple-700 dark:text-purple-300 font-semibold">
                連続 {profile.streakDays}日 · 最長 {studyDaysStats.longestStreakDays}日
              </div>
            </div>

            <div className="relative bg-white dark:bg-[#1E1533] border border-purple-200/90 dark:border-purple-800/50 rounded-2xl p-4 shadow-xs space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5D4B7A] dark:text-purple-200/75 font-semibold">
                <span>冒険レベル & EXP</span>
                <Award className="w-4 h-4 text-violet-500" />
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-purple-700 dark:text-purple-300">
                Lv.{rankInfo.level}
                <span className="text-xs font-semibold text-[#5D4B7A] dark:text-purple-200/80 ml-1.5">
                  {(profile.xp || 0).toLocaleString()} XP
                </span>
              </div>
              <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 truncate font-medium">
                {rankInfo.title}
              </div>
            </div>

            <div className="relative bg-white dark:bg-[#1E1533] border border-purple-200/90 dark:border-purple-800/50 rounded-2xl p-4 shadow-xs space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5D4B7A] dark:text-purple-200/75 font-semibold">
                <span>累計学習時間</span>
                <Clock className="w-4 h-4 text-purple-500" />
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-[#241738] dark:text-white">
                {formatDurationShort(profile.totalStudySeconds)}
              </div>
              <div className="text-[11px] font-mono text-[#6D5B8A] dark:text-purple-300/75">
                {formatDurationHuman(profile.totalStudySeconds)} · 最高 {(profile.quizBestScore || 0).toLocaleString()}pt
              </div>
            </div>
          </div>

          {/* Chart 1: Cumulative Memorized Words Line + Area Trajectory */}
          <section className="relative bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#241738] dark:text-white">
                    暗記済み単語数の推移（直近{rangeDays}日間）
                  </h3>
                  <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/70">
                    グラフのポイントに触れると、その日の累計暗記数と増加数を確認できます
                  </p>
                </div>
              </div>

              <div className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-[#271C3F] px-3 py-1.5 rounded-xl border border-purple-200/80 dark:border-purple-800/60">
                {activeHoverPoint ? (
                  <span>
                    {activeHoverPoint.shortDate} ({activeHoverPoint.dayOfWeek}): 累計{' '}
                    <strong>{activeHoverPoint.cumulativeMastered}語</strong> (+{activeHoverPoint.newlyMastered}語)
                  </span>
                ) : (
                  <span>
                    現在 累計 <strong>{masteredIds.size}語</strong> 暗記済み
                  </span>
                )}
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartData.W} ${chartData.H}`}
                className="w-full h-56 sm:h-64 min-w-[460px] select-none"
                role="img"
                aria-label="暗記済み単語数の推移グラフ"
              >
                <defs>
                  <linearGradient id="leapestMasteryGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.42" />
                    <stop offset="65%" stopColor="#C4B5FD" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid Lines & Y Labels */}
                {chartData.yTicks.map((tick, idx) => (
                  <g key={idx}>
                    <line
                      x1={chartData.padL}
                      x2={chartData.W - chartData.padR}
                      y1={tick.y}
                      y2={tick.y}
                      stroke="currentColor"
                      className="text-purple-200/70 dark:text-purple-900/60"
                      strokeDasharray={idx === 0 ? undefined : '4 4'}
                      strokeWidth="1"
                    />
                    <text
                      x={chartData.padL - 8}
                      y={tick.y + 4}
                      textAnchor="end"
                      className="fill-[#6D5B8A] dark:fill-purple-300/70 text-[10px] font-mono"
                    >
                      {tick.val}
                    </text>
                  </g>
                ))}

                {/* Area & Line */}
                {chartData.areaPath && (
                  <path d={chartData.areaPath} fill="url(#leapestMasteryGrad)" />
                )}
                {chartData.linePath && (
                  <path
                    d={chartData.linePath}
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* X-Axis Labels + Interactive Dots */}
                {chartData.pts.map((pt, idx) => {
                  const showLabel =
                    rangeDays === 14
                      ? idx % 2 === 0 || idx === chartData.pts.length - 1
                      : idx % 5 === 0 || idx === chartData.pts.length - 1;
                  const isHovered = hoveredIdx === idx;
                  return (
                    <g
                      key={pt.point.dateKey}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onClick={() => setHoveredIdx(idx)}
                      className="cursor-pointer"
                    >
                      {/* Invisible wider hit zone */}
                      <rect
                        x={pt.x - 10}
                        y={chartData.padT}
                        width={20}
                        height={chartData.innerH + 10}
                        fill="transparent"
                      />
                      {isHovered && (
                        <line
                          x1={pt.x}
                          x2={pt.x}
                          y1={chartData.padT}
                          y2={chartData.padT + chartData.innerH}
                          stroke="#8B5CF6"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered || pt.point.isToday ? 5 : 3.2}
                        className={
                          isHovered || pt.point.isToday
                            ? 'fill-purple-600 stroke-white dark:stroke-[#1E1533]'
                            : 'fill-purple-400 stroke-white dark:stroke-[#1E1533]'
                        }
                        strokeWidth="2"
                      />
                      {showLabel && (
                        <text
                          x={pt.x}
                          y={chartData.H - 10}
                          textAnchor="middle"
                          className={`text-[10px] font-mono ${
                            pt.point.isToday
                              ? 'fill-purple-700 dark:fill-purple-300 font-bold'
                              : 'fill-[#6D5B8A] dark:fill-purple-300/70'
                          }`}
                        >
                          {pt.point.shortDate}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Row 2: Study Days Heatmap Calendar + Daily Study Time Bar Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* 28-Day Quest Attendance Calendar */}
            <section className="lg:col-span-5 bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 rounded-3xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                    直近28日 学習スタンプカレンダー
                  </h3>
                </div>
                <span className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300">
                  今週 {studyDaysStats.thisWeekStudyDays}/7日
                </span>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {calendar28.map(day => {
                  const intensity =
                    day.durationMinutes >= 20 || day.newlyMastered >= 20
                      ? 'high'
                      : day.durationMinutes >= 5 || day.newlyMastered >= 5
                      ? 'mid'
                      : day.hasActivity
                      ? 'low'
                      : 'none';

                  const tileCls =
                    intensity === 'high'
                      ? 'bg-purple-600 text-white border-purple-700 shadow-xs'
                      : intensity === 'mid'
                      ? 'bg-purple-400 text-white border-purple-500'
                      : intensity === 'low'
                      ? 'bg-purple-200 dark:bg-purple-800/80 text-purple-900 dark:text-purple-100 border-purple-300 dark:border-purple-700'
                      : 'bg-purple-50/70 dark:bg-[#251B3D] text-[#7D6B99] dark:text-purple-300/50 border-purple-200/70 dark:border-purple-900/50';

                  return (
                    <div
                      key={day.dateKey}
                      title={`${day.shortDate} (${day.dayOfWeek}) · 学習 ${day.durationMinutes}分 · 新規暗記 +${day.newlyMastered}語`}
                      className={`aspect-square rounded-xl border flex flex-col items-center justify-center text-[10px] font-mono transition ${tileCls} ${
                        day.isToday ? 'ring-2 ring-violet-500 ring-offset-1 dark:ring-offset-[#1E1533]' : ''
                      }`}
                    >
                      <span className="font-bold leading-none">{day.shortDate.split('/')[1]}</span>
                      <span className="text-[8px] opacity-80 mt-0.5">{day.dayOfWeek}</span>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[10px] text-[#5D4B7A] dark:text-purple-200/70 pt-1">
                <span>今月の学習日数: <strong className="font-mono text-[#241738] dark:text-white">{studyDaysStats.thisMonthStudyDays}日</strong></span>
                <div className="flex items-center gap-1">
                  <span>少</span>
                  <span className="w-2.5 h-2.5 rounded bg-purple-100 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800" />
                  <span className="w-2.5 h-2.5 rounded bg-purple-200 dark:bg-purple-800" />
                  <span className="w-2.5 h-2.5 rounded bg-purple-400" />
                  <span className="w-2.5 h-2.5 rounded bg-purple-600" />
                  <span>多</span>
                </div>
              </div>
            </section>

            {/* Daily Study Time Bar Chart */}
            <section className="lg:col-span-7 bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 rounded-3xl p-5 shadow-sm space-y-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                    日別学習時間（分） & 新規暗記数
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-[#5D4B7A] dark:text-purple-300/75">
                  最大 {maxStudyMin}分スケール
                </span>
              </div>

              <div className="flex items-end gap-1.5 h-44 pt-4 border-b border-purple-200/80 dark:border-purple-900/50 pb-2">
                {series.map(d => {
                  const pct =
                    d.durationMinutes > 0
                      ? Math.max(8, Math.min(100, Math.round((d.durationMinutes / maxStudyMin) * 100)))
                      : d.newlyMastered > 0
                      ? 10
                      : 4;
                  return (
                    <div
                      key={d.dateKey}
                      title={`${d.shortDate} (${d.dayOfWeek}): ${d.durationMinutes}分 / +${d.newlyMastered}語`}
                      className="flex-1 flex flex-col items-center justify-end h-full gap-1 group"
                    >
                      <span className="text-[9px] font-mono text-[#5D4B7A] dark:text-purple-300/80 opacity-85">
                        {d.durationMinutes > 0 ? `${Math.round(d.durationMinutes)}` : ''}
                      </span>
                      <div className="w-full max-w-[20px] h-28 bg-purple-100/70 dark:bg-[#271C3F] rounded-t-lg flex items-end overflow-hidden">
                        <div
                          style={{ height: `${pct}%` }}
                          className={`w-full rounded-t-lg transition-all duration-500 ${
                            d.isToday
                              ? 'bg-gradient-to-t from-purple-600 to-violet-400'
                              : d.hasActivity
                              ? 'bg-purple-400/85 dark:bg-purple-500/80'
                              : 'bg-purple-200/40 dark:bg-purple-900/30'
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[9px] font-mono truncate max-w-full ${
                          d.isToday
                            ? 'font-bold text-purple-700 dark:text-purple-300'
                            : 'text-[#6D5B8A] dark:text-purple-300/65'
                        }`}
                      >
                        {rangeDays === 14 ? d.shortDate.split('/')[1] : d.isToday ? '今日' : ''}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs text-[#5D4B7A] dark:text-purple-200/80">
                <span>累計練習単語: <strong className="font-mono text-[#241738] dark:text-white">{profile.totalWordsLearned.toLocaleString()}語</strong></span>
                <div className="flex items-center gap-2">
                  {onOpenWordbook && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenWordbook();
                      }}
                      className="text-xs font-bold text-purple-700 dark:text-purple-300 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>単語帳へ</span>
                    </button>
                  )}
                  {onOpenQuiz && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenQuiz();
                      }}
                      className="text-xs font-bold text-violet-700 dark:text-violet-300 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>クエストへ</span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Row 3: LEAP Part Mastery Breakdown + RPG Achievements */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Part Mastery Progress */}
            <section className="lg:col-span-6 bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 rounded-3xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                  パート別 攻略達成率
                </h3>
                <span className="text-[11px] font-mono text-[#5D4B7A] dark:text-purple-300/75">
                  全 {words.length.toLocaleString()}語
                </span>
              </div>

              <div className="space-y-3">
                {partStats.map(ps => (
                  <div key={ps.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#241738] dark:text-white">{ps.shortName}</span>
                        <span className="text-[11px] font-mono text-[#6D5B8A] dark:text-purple-300/70">
                          No.{ps.rangeLabel}
                        </span>
                      </div>
                      <div className="font-mono font-bold text-purple-700 dark:text-purple-300">
                        {ps.mastered}/{ps.total} ({ps.percent}%)
                      </div>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-purple-100 dark:bg-[#271C3F] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-purple-400 via-violet-500 to-emerald-500 rounded-full transition-all duration-500"
                        style={{ width: `${ps.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* RPG Quest Achievements */}
            <section className="lg:col-span-6 bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 rounded-3xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                  RPG クエスト実績バッジ
                </h3>
                <span className="text-[11px] font-mono font-bold text-purple-700 dark:text-purple-300">
                  達成 {achievements.filter(a => a.unlocked).length} / {achievements.length}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {achievements.map(ach => {
                  const Icon = ach.icon;
                  return (
                    <div
                      key={ach.id}
                      className={`p-3 rounded-2xl border flex items-center gap-3 transition ${
                        ach.unlocked
                          ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-300 dark:border-purple-700'
                          : 'bg-purple-50/35 dark:bg-[#19122B] border-purple-200/60 dark:border-purple-900/40 opacity-60'
                      }`}
                    >
                      <div
                        className={`p-2 rounded-xl shrink-0 ${
                          ach.unlocked
                            ? 'bg-purple-600 text-white shadow-xs'
                            : 'bg-purple-100 dark:bg-[#271C3F] text-purple-400 dark:text-purple-500'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#241738] dark:text-white truncate">
                          {ach.title}
                        </div>
                        <div className="text-[10px] text-[#5D4B7A] dark:text-purple-200/75 truncate">
                          {ach.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Row 4: Automatic Weak-Word Extraction Summary */}
          <section className="bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 rounded-3xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-rose-500" />
                <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                  苦手単語の自動抽出（間違い回数・微妙ベース）
                </h3>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-[#5D4B7A] dark:text-purple-300/80">
                <span>抽出合計: <strong className="text-rose-600 dark:text-rose-400">{weakWords.length}語</strong></span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Triangle className="w-3 h-3 text-amber-500" />
                  <span>微妙:</span>
                  <strong className="text-amber-600 dark:text-amber-400">{vagueIds.size}語</strong>
                </span>
              </div>
            </div>

            {weakWords.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#5D4B7A] dark:text-purple-300/75 bg-purple-50/50 dark:bg-[#251B3D] rounded-2xl border border-dashed border-purple-200 dark:border-purple-800/60">
                現在、苦手単語はありません。「未暗記」または「微妙」を記録すると自動でここに集約されます。
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {weakWords.slice(0, 6).map(w => {
                  const misses = Number(missCounts[w.id] || 0);
                  const isVague = vagueIds.has(w.id);
                  return (
                    <div
                      key={w.id}
                      className="p-3 rounded-2xl bg-purple-50/60 dark:bg-[#251B3D] border border-purple-200/80 dark:border-purple-800/50 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-purple-600 dark:text-purple-400">
                            No.{w.id}
                          </span>
                          <span className="text-xs font-extrabold text-[#241738] dark:text-white truncate">
                            {stripWordMarkup(w.word)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 truncate mt-0.5">
                          {w.meaning}
                        </div>
                      </div>
                      <div className="shrink-0 flex items-center gap-1 font-mono text-[11px] font-bold">
                        {misses > 0 && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400">
                            <X className="w-3 h-3" />
                            <span>{misses}</span>
                          </span>
                        )}
                        {isVague && (
                          <span
                            className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            title="微妙"
                          >
                            <Triangle className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {idioms.length > 0 && (
            <section className="bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 rounded-3xl p-5 shadow-sm space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                    英熟語 攻略進捗（全 {idioms.length} 熟語）
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    習得 {idiomMasteredIds.size}/{idioms.length} (
                    {Math.round((idiomMasteredIds.size / idioms.length) * 100)}%)
                  </span>
                  <span className="text-amber-600 dark:text-amber-400">微妙 {idiomVagueIds.size}</span>
                  <span className="text-rose-600 dark:text-rose-400">苦手 {idiomWeakCount}</span>
                  {onOpenIdioms && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenIdioms();
                      }}
                      className="text-purple-700 dark:text-purple-300 font-sans font-bold hover:underline cursor-pointer"
                    >
                      熟語帳へ
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {IDIOM_PARTS.map(p => {
                  const seg = idioms.filter(w => w.id >= p.start && w.id <= p.end);
                  const done = seg.filter(w => idiomMasteredIds.has(w.id)).length;
                  const pct = seg.length > 0 ? Math.round((done / seg.length) * 100) : 0;
                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl bg-purple-50/70 dark:bg-[#251B3D] border border-purple-200/80 dark:border-purple-800/50 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{p.shortName}</span>
                        <span className="font-mono text-purple-700 dark:text-purple-300">
                          {done}/{seg.length}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-purple-200/70 dark:bg-purple-950 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-purple-500 to-emerald-500 transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {syntaxItems.length > 0 && (
            <section className="bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-800/60 rounded-3xl p-5 shadow-sm space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <h3 className="text-sm font-extrabold text-[#241738] dark:text-white">
                    英語構文 攻略進捗（全 {syntaxItems.length} 構文）
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    習得 {syntaxMasteredIds.size}/{syntaxItems.length} (
                    {Math.round((syntaxMasteredIds.size / syntaxItems.length) * 100)}%)
                  </span>
                  <span className="text-amber-600 dark:text-amber-400">微妙 {syntaxVagueIds.size}</span>
                  <span className="text-rose-600 dark:text-rose-400">苦手 {syntaxWeakCount}</span>
                  {onOpenSyntax && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSyntax();
                      }}
                      className="text-purple-700 dark:text-purple-300 font-sans font-bold hover:underline cursor-pointer"
                    >
                      構文帳へ
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {SYNTAX_PARTS.map(p => {
                  const seg = syntaxItems.filter(w => w.id >= p.start && w.id <= p.end);
                  const done = seg.filter(w => syntaxMasteredIds.has(w.id)).length;
                  const pct = seg.length > 0 ? Math.round((done / seg.length) * 100) : 0;
                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl bg-purple-50/70 dark:bg-[#251B3D] border border-purple-200/80 dark:border-purple-800/50 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{p.shortName}</span>
                        <span className="font-mono text-purple-700 dark:text-purple-300">
                          {done}/{seg.length}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-purple-200/70 dark:bg-purple-950 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-purple-500 to-emerald-500 transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 sm:py-4 border-t border-purple-200/80 dark:border-purple-900/50 bg-white/80 dark:bg-[#1E1533]/80">
          <div className="text-[11px] sm:text-xs text-[#5D4B7A] dark:text-purple-200/75 truncate">
            学習結果がリアルタイムで反映されます
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 sm:px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition shadow cursor-pointer shrink-0"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
