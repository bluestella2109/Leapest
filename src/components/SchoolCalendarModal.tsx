import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  Calendar as CalendarIcon,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  LayoutGrid,
  Columns2,
  RefreshCw,
  MapPin,
  Clock,
  GraduationCap,
  BookOpen,
  AlertCircle,
  CalendarClock,
  Plus,
  Trash2,
  Target,
  Upload,
} from 'lucide-react';
import { ExamGoal } from '../types';
import {
  CALENDAR_UPDATED_EVENT,
  CalendarEventCategory,
  CalendarEventItem,
  CalendarFetchState,
  CalendarLayoutMode,
  MAX_IMPORT_ICS_BYTES,
  addPersonalEvent,
  buildLocalStudyEvents,
  computeTestDailyTarget,
  deletePersonalEvent,
  eventOccursOnDate,
  fetchSchoolCalendar,
  formatEventTime,
  formatJpMonthDay,
  getCountdownLabel,
  getDaysDiffFromToday,
  getEventStartYmd,
  getMonthGridDays,
  getWeekDaysFromAnchor,
  importIcsEventsToPersonal,
  loadCalendarLayout,
  loadPersonalEvents,
  mergeAndSortEvents,
  saveCalendarLayout,
  toYmdLocal,
} from '../utils/calendarService';

interface SchoolCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  examGoal: ExamGoal | null;
  totalWords?: number;
  masteredCount?: number;
  weakCount?: number;
  onOpenExamCountdown?: () => void;
}

type CategoryFilter = 'all' | CalendarEventCategory;

const LAYOUT_OPTIONS: Array<{
  mode: CalendarLayoutMode;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { mode: 'month', label: '月間', icon: LayoutGrid },
  { mode: 'week', label: '週間', icon: CalendarDays },
  { mode: 'agenda', label: 'リスト', icon: List },
  { mode: 'compact', label: 'コンパクト', icon: Columns2 },
];

const CATEGORY_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'すべて' },
  { id: 'test', label: 'テスト' },
  { id: 'school', label: '学校予定' },
  { id: 'study', label: '学習予定' },
];

const WEEKDAY_HEADERS = ['日', '月', '火', '水', '木', '金', '土'];

function categoryPillClass(category: CalendarEventCategory): string {
  if (category === 'test') {
    return 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 border-rose-300/80 dark:border-rose-700/60';
  }
  if (category === 'school') {
    return 'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-200 border-sky-300/80 dark:border-sky-700/60';
  }
  return 'bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-200 border-purple-300/80 dark:border-purple-700/60';
}

function categoryDotClass(category: CalendarEventCategory): string {
  if (category === 'test') return 'bg-rose-500';
  if (category === 'school') return 'bg-sky-500';
  return 'bg-purple-500';
}

function categoryLabel(category: CalendarEventCategory): string {
  if (category === 'test') return 'テスト';
  if (category === 'school') return '学校予定';
  return '学習予定';
}

function failureNoticeText(reason?: CalendarFetchState['reason']): string {
  if (reason === 'not_public') {
    return '学校カレンダーがまだ公開設定になっていません。管理者側で公開設定を有効にすると、ここに学校の予定やテスト日程が自動で表示されます。';
  }
  if (reason === 'invalid_config') {
    return '学校カレンダーの接続設定を確認してください。現在はアプリ内の学習予定と試験日のみ表示しています。';
  }
  return '学校カレンダーの取得に一時的に失敗しました。通信状態を確認のうえ、更新ボタンをお試しください。';
}

export const SchoolCalendarModal: React.FC<SchoolCalendarModalProps> = ({
  isOpen,
  onClose,
  examGoal,
  totalWords = 0,
  masteredCount = 0,
  weakCount = 0,
  onOpenExamCountdown,
}) => {
  const today = useMemo(() => new Date(), []);
  const todayYmd = useMemo(() => toYmdLocal(today), [today]);

  const [layout, setLayout] = useState<CalendarLayoutMode>(() => loadCalendarLayout());
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [weekAnchor, setWeekAnchor] = useState<Date>(() => new Date());
  const [selectedYmd, setSelectedYmd] = useState<string>(todayYmd);

  const [loading, setLoading] = useState(false);
  const [fetchState, setFetchState] = useState<CalendarFetchState | null>(null);
  const [personalEvents, setPersonalEvents] = useState<CalendarEventItem[]>(() =>
    loadPersonalEvents()
  );

  // Add personal event / study memo form state
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState(todayYmd);
  const [newTime, setNewTime] = useState('');
  const [newMemo, setNewMemo] = useState('');
  const [newCategory, setNewCategory] = useState<'study' | 'test'>('study');
  const [formError, setFormError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const icsInputRef = React.useRef<HTMLInputElement | null>(null);

  const loadEvents = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    const result = await fetchSchoolCalendar(forceRefresh);
    setFetchState(result);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadEvents(false);
    setPersonalEvents(loadPersonalEvents());
    const handleSync = () => setPersonalEvents(loadPersonalEvents());
    window.addEventListener(CALENDAR_UPDATED_EVENT, handleSync);
    return () => window.removeEventListener(CALENDAR_UPDATED_EVENT, handleSync);
  }, [isOpen, loadEvents]);

  useEffect(() => {
    setNewDate(selectedYmd);
  }, [selectedYmd]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleLayoutChange = (next: CalendarLayoutMode) => {
    setLayout(next);
    saveCalendarLayout(next);
  };

  const studyEvents = useMemo(
    () => (isOpen ? buildLocalStudyEvents(examGoal) : []),
    [isOpen, examGoal]
  );

  const allEvents = useMemo(
    () => mergeAndSortEvents([...(fetchState?.events || []), ...personalEvents], studyEvents),
    [fetchState, personalEvents, studyEvents]
  );

  const testTarget = useMemo(
    () =>
      totalWords > 0
        ? computeTestDailyTarget(allEvents, examGoal, totalWords, masteredCount, weakCount)
        : null,
    [allEvents, examGoal, totalWords, masteredCount, weakCount]
  );

  const handleAddPersonalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setFormError('タイトルを入力してください');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
      setFormError('日付を選択してください');
      return;
    }
    addPersonalEvent({
      title: newTitle,
      dateYmd: newDate,
      timeHm: newTime || undefined,
      memo: newMemo || undefined,
      category: newCategory,
    });
    setPersonalEvents(loadPersonalEvents());
    setSelectedYmd(newDate);
    setNewTitle('');
    setNewTime('');
    setNewMemo('');
    setFormError(null);
    setIsAddFormOpen(false);
  };

  const handleDeletePersonal = (id: string) => {
    deletePersonalEvent(id);
    setPersonalEvents(loadPersonalEvents());
  };

  const handleIcsFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_ICS_BYTES) {
      setImportNotice({ ok: false, text: 'ファイルサイズが大きすぎます（2MB以下）' });
      return;
    }
    try {
      const text = await file.text();
      const res = importIcsEventsToPersonal(text);
      if (res.ok) {
        setPersonalEvents(loadPersonalEvents());
        setImportNotice({
          ok: true,
          text:
            res.addedCount > 0
              ? `カレンダーから${res.addedCount}件の予定を取り込みました`
              : '新しい予定はありませんでした（すでに登録済み）',
        });
      } else {
        setImportNotice({ ok: false, text: res.error || '読み込みに失敗しました' });
      }
    } catch {
      setImportNotice({ ok: false, text: 'ファイルの読み込みに失敗しました' });
    }
  };

  const filteredEvents = useMemo(() => {
    if (filter === 'all') return allEvents;
    return allEvents.filter(ev => ev.category === filter);
  }, [allEvents, filter]);

  const monthCells = useMemo(
    () => getMonthGridDays(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const weekDays = useMemo(() => getWeekDaysFromAnchor(weekAnchor), [weekAnchor]);

  const selectedDayEvents = useMemo(
    () => filteredEvents.filter(ev => eventOccursOnDate(ev, selectedYmd)),
    [filteredEvents, selectedYmd]
  );

  const upcomingEvents = useMemo(
    () => filteredEvents.filter(ev => getDaysDiffFromToday(getEventStartYmd(ev)) >= 0),
    [filteredEvents]
  );

  const groupedUpcoming = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of upcomingEvents.slice(0, 60)) {
      const ymd = getEventStartYmd(ev);
      const list = map.get(ymd) || [];
      list.push(ev);
      map.set(ymd, list);
    }
    return Array.from(map.entries());
  }, [upcomingEvents]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const shiftWeek = (delta: number) => {
    const next = new Date(
      weekAnchor.getFullYear(),
      weekAnchor.getMonth(),
      weekAnchor.getDate() + delta * 7
    );
    setWeekAnchor(next);
  };

  const jumpToToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setWeekAnchor(now);
    setSelectedYmd(toYmdLocal(now));
  };

  if (!isOpen) return null;

  const updatedLabel = fetchState?.updatedAt
    ? new Date(fetchState.updatedAt).toLocaleTimeString('ja-JP', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const renderEventDetailCard = (ev: CalendarEventItem) => (
    <div
      key={ev.id}
      className={`rounded-2xl border p-3 transition ${
        ev.category === 'test'
          ? 'bg-rose-50/80 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/60'
          : ev.category === 'school'
            ? 'bg-sky-50/80 dark:bg-sky-950/35 border-sky-200 dark:border-sky-800/60'
            : 'bg-purple-50/80 dark:bg-purple-950/35 border-purple-200 dark:border-purple-800/60'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${categoryPillClass(
                ev.category
              )}`}
            >
              {ev.category === 'test' ? (
                <AlertCircle className="w-3 h-3" />
              ) : ev.category === 'school' ? (
                <GraduationCap className="w-3 h-3" />
              ) : (
                <BookOpen className="w-3 h-3" />
              )}
              {categoryLabel(ev.category)}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
              <Clock className="w-3 h-3" />
              {formatEventTime(ev)}
            </span>
          </div>
          <p className="text-sm font-extrabold text-[#241738] dark:text-white leading-snug break-words">
            {ev.title}
          </p>
          {ev.location && (
            <p className="flex items-center gap-1 text-[11px] font-medium text-[#5D4B7A] dark:text-purple-200/85">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{ev.location}</span>
            </p>
          )}
          {ev.description && (
            <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/80 whitespace-pre-line leading-relaxed pt-0.5">
              {ev.description}
            </p>
          )}
        </div>
        {ev.source === 'personal' ? (
          <button
            type="button"
            onClick={() => handleDeletePersonal(ev.id)}
            className="shrink-0 p-1 rounded-lg text-[#7A6699] dark:text-purple-300/75 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-100/70 dark:hover:bg-rose-950/50 transition cursor-pointer"
            aria-label="予定を削除"
            title="削除"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ) : (
          ev.source === 'app' && (
            <span className="shrink-0 text-[10px] font-bold text-[#8C6D32] dark:text-[#E4C988]">
              学習記録
            </span>
          )
        )}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#1A102E]/70 dark:bg-black/80 backdrop-blur-md animate-backdrop-fade"
      role="dialog"
      aria-modal="true"
      aria-label="学校・学習カレンダー"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#FAF7FF] dark:bg-[#161024] border border-[#C9A45C]/45 dark:border-purple-800/60 rounded-3xl shadow-2xl overflow-hidden animate-modal-enter"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-purple-200/80 dark:border-purple-900/60 bg-white/80 dark:bg-[#211638]/85 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-purple-600 to-violet-700 border border-[#E4C988]/50 flex items-center justify-center text-white shadow-sm shrink-0">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-[#241738] dark:text-white leading-tight truncate">
                学校・学習カレンダー
              </h2>
              <p className="text-[11px] font-medium text-[#6E5B8C] dark:text-purple-300/85 truncate">
                テスト日程・学校行事と英単語の学習予定をひと目で確認
                {updatedLabel ? ` · ${updatedLabel}更新` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setNewDate(selectedYmd);
                setFormError(null);
                setIsAddFormOpen(prev => !prev);
              }}
              className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">予定を追加</span>
              <span className="sm:hidden">追加</span>
            </button>
            <button
              type="button"
              onClick={() => loadEvents(true)}
              disabled={loading}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B132C] hover:bg-purple-50 dark:hover:bg-[#281C40] text-[#4B386B] dark:text-purple-200 transition cursor-pointer disabled:opacity-50"
              aria-label="予定を再読み込み"
              title="更新"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-transparent hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#5D4B7A] dark:text-purple-300 transition cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Controls Bar: Layout Switcher + Category Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-6 py-2.5 border-b border-purple-200/70 dark:border-purple-900/40 bg-purple-50/50 dark:bg-[#1B132D]/70 shrink-0">
          {/* Layout Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#140E22] border border-purple-200/80 dark:border-purple-800/60 overflow-x-auto">
            {LAYOUT_OPTIONS.map(({ mode, label, icon: Icon }) => {
              const active = layout === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleLayoutChange(mode)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-[#5D4B7A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/35'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Category Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {CATEGORY_TABS.map(tab => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#241738] dark:bg-[#E4C988] border-[#241738] dark:border-[#E4C988] text-white dark:text-[#1A102E]'
                      : 'bg-white dark:bg-[#1B132C] border-purple-200/80 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-200 hover:border-purple-400'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Test Countdown Daily Word Target Banner */}
          {testTarget && (
            <div className="rounded-2xl border border-rose-300/75 dark:border-rose-700/60 bg-gradient-to-r from-rose-50 via-purple-50/80 to-amber-50/75 dark:from-rose-950/45 dark:via-purple-950/40 dark:to-amber-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 dark:bg-rose-500/25 border border-rose-400/40 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold text-rose-700 dark:text-rose-300 tracking-wide">
                    次のテストまで {testTarget.daysLeft === 0 ? '今日' : `あと${testTarget.daysLeft}日`}
                  </p>
                  <p className="text-sm font-black text-[#241738] dark:text-white truncate">
                    {testTarget.title}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums shrink-0">
                <span className="px-2.5 py-1 rounded-xl bg-white/90 dark:bg-[#1B132D] border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-200">
                  1日あたり 約{testTarget.wordsPerDay.toLocaleString()}語
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-[#1B132D]/80 border border-rose-200 dark:border-rose-800/50 text-[#4B386B] dark:text-purple-200/90">
                  未暗記 {testTarget.unmemorizedCount.toLocaleString()}語 · 要復習{' '}
                  {testTarget.weakCount.toLocaleString()}語
                </span>
              </div>
            </div>
          )}

          {/* Inline Add Personal Study Memo / Event Form */}
          {isAddFormOpen && (
            <form
              onSubmit={handleAddPersonalSubmit}
              className="rounded-2xl border border-purple-300 dark:border-purple-700/70 bg-white dark:bg-[#1E1533] p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-[#241738] dark:text-white">
                  個人の学習メモ・予定を追加
                </h4>
                <button
                  type="button"
                  onClick={() => setIsAddFormOpen(false)}
                  className="text-xs font-bold text-[#6E5B8C] dark:text-purple-300 hover:underline cursor-pointer"
                >
                  閉じる
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  placeholder="例: Unit 4 英単語復習・小テスト対策"
                  maxLength={60}
                  className="sm:col-span-6 px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-[#FAF7FF] dark:bg-[#140E22] text-sm font-bold text-[#241738] dark:text-white outline-none focus:border-purple-500"
                />
                <input
                  type="date"
                  value={newDate}
                  onChange={e => setNewDate(e.target.value)}
                  className="sm:col-span-3 px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-[#FAF7FF] dark:bg-[#140E22] text-xs font-bold text-[#241738] dark:text-white outline-none focus:border-purple-500"
                />
                <input
                  type="time"
                  value={newTime}
                  onChange={e => setNewTime(e.target.value)}
                  className="sm:col-span-3 px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-[#FAF7FF] dark:bg-[#140E22] text-xs font-bold text-[#241738] dark:text-white outline-none focus:border-purple-500"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={newMemo}
                  onChange={e => setNewMemo(e.target.value)}
                  placeholder="メモ（任意）: 範囲No.201〜300 など"
                  maxLength={240}
                  className="flex-1 px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-[#FAF7FF] dark:bg-[#140E22] text-xs font-medium text-[#241738] dark:text-white outline-none focus:border-purple-500"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setNewCategory('study')}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      newCategory === 'study'
                        ? 'bg-purple-600 border-purple-600 text-white'
                        : 'bg-[#FAF7FF] dark:bg-[#140E22] border-purple-200 dark:border-purple-800 text-[#5D4B7A] dark:text-purple-200'
                    }`}
                  >
                    学習予定
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewCategory('test')}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      newCategory === 'test'
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-[#FAF7FF] dark:bg-[#140E22] border-purple-200 dark:border-purple-800 text-[#5D4B7A] dark:text-purple-200'
                    }`}
                  >
                    テスト
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#241738] dark:bg-[#E4C988] text-white dark:text-[#1A102E] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    保存
                  </button>
                </div>
              </div>
              {formError && (
                <p className="text-xs font-bold text-rose-600 dark:text-rose-300">{formError}</p>
              )}
            </form>
          )}

          {/* Hidden .ics file input for offline manual import */}
          <input
            ref={icsInputRef}
            type="file"
            accept=".ics,text/calendar"
            onChange={handleIcsFileChange}
            className="hidden"
          />

          {/* Inline ICS import feedback */}
          {importNotice && (
            <div
              className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl border text-xs font-bold ${
                importNotice.ok
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-300/70 dark:border-emerald-700/50 text-emerald-900 dark:text-emerald-200'
                  : 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-300/70 dark:border-rose-700/50 text-rose-900 dark:text-rose-200'
              }`}
            >
              <span>{importNotice.text}</span>
              <button
                type="button"
                onClick={() => setImportNotice(null)}
                className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer shrink-0"
              >
                閉じる
              </button>
            </div>
          )}

          {/* Status notice if school calendar feed isn't available yet or showing cached data */}
          {fetchState && !fetchState.ok && (
            <div className="flex flex-wrap items-start justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-700/50 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
                <p className="leading-relaxed">{failureNoticeText(fetchState.reason)}</p>
              </div>
              <button
                type="button"
                onClick={() => icsInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-400/80 dark:border-amber-600/70 bg-white/90 dark:bg-[#1B132C] text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>.ics読込</span>
              </button>
            </div>
          )}
          {fetchState && fetchState.ok && fetchState.stale && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-sky-50/90 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 text-[11px] font-semibold text-sky-900 dark:text-sky-200">
              <span>
                {fetchState.fallbackSource === 'snapshot'
                  ? '保存済みの学校カレンダーを表示しています（通信が回復したら更新ボタンで最新化できます）'
                  : '前回の取得結果を表示しています（最新同期は更新ボタンをお試しください）'}
              </span>
              <button
                type="button"
                onClick={() => icsInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-sky-300/80 dark:border-sky-700/70 bg-white/85 dark:bg-[#1B132C] text-[11px] font-bold hover:bg-sky-100 dark:hover:bg-sky-900/40 transition cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3 h-3" />
                <span>.ics読込</span>
              </button>
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && !fetchState ? (
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: 28 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 sm:h-20 rounded-xl bg-purple-100/80 dark:bg-purple-900/30 animate-pulse"
                />
              ))}
            </div>
          ) : null}

          {/* Layout 1: Month Grid */}
          {layout === 'month' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base sm:text-lg font-black text-[#241738] dark:text-white tabular-nums">
                    {viewYear}年 {viewMonth + 1}月
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => shiftMonth(-1)}
                      className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B132C] hover:bg-purple-50 dark:hover:bg-[#281C40] text-[#4B386B] dark:text-purple-200 cursor-pointer"
                      aria-label="前の月"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={jumpToToday}
                      className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B132C] hover:bg-purple-50 dark:hover:bg-[#281C40] text-[11px] font-bold text-[#4B386B] dark:text-purple-200 cursor-pointer"
                    >
                      今日
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftMonth(1)}
                      className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B132C] hover:bg-purple-50 dark:hover:bg-[#281C40] text-[#4B386B] dark:text-purple-200 cursor-pointer"
                      aria-label="次の月"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 overflow-hidden bg-white dark:bg-[#1B132D]">
                  <div className="grid grid-cols-7 border-b border-purple-200/70 dark:border-purple-800/50 bg-purple-50/70 dark:bg-[#23183A]">
                    {WEEKDAY_HEADERS.map((label, idx) => (
                      <div
                        key={label}
                        className={`py-2 text-center text-[11px] font-extrabold ${
                          idx === 0
                            ? 'text-rose-600 dark:text-rose-300'
                            : idx === 6
                              ? 'text-sky-600 dark:text-sky-300'
                              : 'text-[#5D4B7A] dark:text-purple-200'
                        }`}
                      >
                        {label}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 divide-x divide-y divide-purple-100 dark:divide-purple-900/45">
                    {monthCells.map(cell => {
                      const dayEvents = filteredEvents.filter(ev =>
                        eventOccursOnDate(ev, cell.ymd)
                      );
                      const isToday = cell.ymd === todayYmd;
                      const isSelected = cell.ymd === selectedYmd;
                      return (
                        <button
                          key={cell.ymd}
                          type="button"
                          onClick={() => setSelectedYmd(cell.ymd)}
                          className={`min-h-[64px] sm:min-h-[82px] p-1 sm:p-1.5 text-left flex flex-col gap-1 transition cursor-pointer ${
                            isSelected
                              ? 'bg-purple-100/80 dark:bg-purple-900/45 ring-2 ring-inset ring-purple-500'
                              : cell.inCurrentMonth
                                ? 'hover:bg-purple-50/70 dark:hover:bg-[#261A3E]/60'
                                : 'bg-purple-50/35 dark:bg-[#140E22]/55 opacity-55 hover:opacity-85'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[11px] sm:text-xs font-extrabold tabular-nums ${
                                isToday
                                  ? 'bg-purple-600 text-white shadow-xs'
                                  : cell.weekday === 0
                                    ? 'text-rose-600 dark:text-rose-300'
                                    : cell.weekday === 6
                                      ? 'text-sky-600 dark:text-sky-300'
                                      : 'text-[#241738] dark:text-purple-100'
                              }`}
                            >
                              {cell.day}
                            </span>
                            {dayEvents.length > 0 && (
                              <span className="sm:hidden flex items-center gap-0.5">
                                {dayEvents.slice(0, 3).map(ev => (
                                  <span
                                    key={ev.id}
                                    className={`w-1.5 h-1.5 rounded-full ${categoryDotClass(
                                      ev.category
                                    )}`}
                                  />
                                ))}
                              </span>
                            )}
                          </div>

                          <div className="hidden sm:flex flex-col gap-0.5 w-full min-w-0">
                            {dayEvents.slice(0, 2).map(ev => (
                              <div
                                key={ev.id}
                                className={`px-1 py-0.5 rounded border text-[10px] font-bold truncate ${categoryPillClass(
                                  ev.category
                                )}`}
                              >
                                {ev.title}
                              </div>
                            ))}
                            {dayEvents.length > 2 && (
                              <span className="text-[9px] font-bold text-[#6E5B8C] dark:text-purple-300 pl-0.5 tabular-nums">
                                +{dayEvents.length - 2}件
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Selected Day Detail Panel */}
              <div className="lg:col-span-4 flex flex-col rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1B132D] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-purple-100 dark:border-purple-900/50 pb-2.5">
                  <div>
                    <p className="text-[10px] font-bold text-[#8C6D32] dark:text-[#E4C988]">
                      選択中の日程
                    </p>
                    <h4 className="text-base font-black text-[#241738] dark:text-white">
                      {formatJpMonthDay(selectedYmd)}
                    </h4>
                  </div>
                  <span className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
                    {selectedDayEvents.length}件
                  </span>
                </div>

                {selectedDayEvents.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-[#6E5B8C] dark:text-purple-300/80">
                    <CalendarIcon className="w-8 h-8 opacity-35 mb-2" />
                    <p className="text-xs font-bold">この日の予定はありません</p>
                  </div>
                ) : (
                  <div className="space-y-2.5 overflow-y-auto max-h-[380px] pr-0.5">
                    {selectedDayEvents.map(renderEventDetailCard)}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Layout 2: Week Timeline */}
          {layout === 'week' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base sm:text-lg font-black text-[#241738] dark:text-white tabular-nums">
                  {weekDays[0].month}/{weekDays[0].day} – {weekDays[6].month}/{weekDays[6].day}
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => shiftWeek(-1)}
                    className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B132C] hover:bg-purple-50 dark:hover:bg-[#281C40] text-[#4B386B] dark:text-purple-200 cursor-pointer"
                    aria-label="前の週"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={jumpToToday}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B132C] hover:bg-purple-50 dark:hover:bg-[#281C40] text-[11px] font-bold text-[#4B386B] dark:text-purple-200 cursor-pointer"
                  >
                    今週
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftWeek(1)}
                    className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/70 bg-white dark:bg-[#1B132C] hover:bg-purple-50 dark:hover:bg-[#281C40] text-[#4B386B] dark:text-purple-200 cursor-pointer"
                    aria-label="次の週"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-7 gap-2.5">
                {weekDays.map(day => {
                  const dayEvents = filteredEvents.filter(ev => eventOccursOnDate(ev, day.ymd));
                  const isToday = day.ymd === todayYmd;
                  return (
                    <div
                      key={day.ymd}
                      className={`rounded-2xl border p-2.5 flex flex-col gap-2 min-h-[150px] ${
                        isToday
                          ? 'bg-purple-50/90 dark:bg-purple-950/45 border-purple-400 dark:border-purple-500/80 shadow-xs'
                          : 'bg-white dark:bg-[#1B132D] border-purple-200/80 dark:border-purple-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-purple-100 dark:border-purple-900/50 pb-1.5">
                        <span
                          className={`text-xs font-extrabold ${
                            day.weekday === 0
                              ? 'text-rose-600 dark:text-rose-300'
                              : day.weekday === 6
                                ? 'text-sky-600 dark:text-sky-300'
                                : 'text-[#4B386B] dark:text-purple-200'
                          }`}
                        >
                          {day.label}
                        </span>
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-black tabular-nums ${
                            isToday
                              ? 'bg-purple-600 text-white'
                              : 'text-[#241738] dark:text-white'
                          }`}
                        >
                          {day.day}
                        </span>
                      </div>

                      {dayEvents.length === 0 ? (
                        <p className="text-[11px] text-[#8E7AA8] dark:text-purple-400/65 text-center my-auto">
                          予定なし
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {dayEvents.map(ev => (
                            <div
                              key={ev.id}
                              className={`rounded-xl border p-2 space-y-0.5 ${categoryPillClass(
                                ev.category
                              )}`}
                            >
                              <p className="text-[10px] font-bold opacity-80 tabular-nums">
                                {formatEventTime(ev)}
                              </p>
                              <p className="text-[11px] font-extrabold leading-snug break-words">
                                {ev.title}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Layout 3: Agenda List */}
          {layout === 'agenda' && (
            <div className="space-y-3">
              {groupedUpcoming.length === 0 ? (
                <div className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1B132D] py-12 text-center space-y-2">
                  <CalendarIcon className="w-9 h-9 mx-auto text-purple-300 dark:text-purple-700" />
                  <p className="text-sm font-bold text-[#4B386B] dark:text-purple-200">
                    表示できる今後の予定はありません
                  </p>
                </div>
              ) : (
                groupedUpcoming.map(([ymd, items]) => {
                  const diff = getDaysDiffFromToday(ymd);
                  return (
                    <div
                      key={ymd}
                      className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1B132D] overflow-hidden"
                    >
                      <div className="flex items-center justify-between px-4 py-2 bg-purple-50/75 dark:bg-[#23183A] border-b border-purple-100 dark:border-purple-900/50">
                        <span className="text-sm font-black text-[#241738] dark:text-white">
                          {formatJpMonthDay(ymd)}
                        </span>
                        <span
                          className={`text-[11px] font-extrabold tabular-nums ${
                            diff === 0
                              ? 'text-purple-600 dark:text-purple-300'
                              : diff <= 7
                                ? 'text-rose-600 dark:text-rose-300'
                                : 'text-[#6E5B8C] dark:text-purple-300'
                          }`}
                        >
                          {getCountdownLabel(ymd)}
                        </span>
                      </div>
                      <div className="p-3 space-y-2">{items.map(renderEventDetailCard)}</div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Layout 4: Compact Mini-Month + Next Events */}
          {layout === 'compact' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5 rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1B132D] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-[#241738] dark:text-white tabular-nums">
                    {viewYear}年 {viewMonth + 1}月
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => shiftMonth(-1)}
                      className="p-1 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#4B386B] dark:text-purple-200 cursor-pointer"
                      aria-label="前の月"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftMonth(1)}
                      className="p-1 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[#4B386B] dark:text-purple-200 cursor-pointer"
                      aria-label="次の月"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAY_HEADERS.map((label, idx) => (
                    <span
                      key={label}
                      className={`text-[10px] font-bold py-0.5 ${
                        idx === 0
                          ? 'text-rose-500'
                          : idx === 6
                            ? 'text-sky-500'
                            : 'text-[#6E5B8C] dark:text-purple-300'
                      }`}
                    >
                      {label}
                    </span>
                  ))}
                  {monthCells.map(cell => {
                    const dayEvents = filteredEvents.filter(ev =>
                      eventOccursOnDate(ev, cell.ymd)
                    );
                    const isToday = cell.ymd === todayYmd;
                    const isSelected = cell.ymd === selectedYmd;
                    return (
                      <button
                        key={cell.ymd}
                        type="button"
                        onClick={() => setSelectedYmd(cell.ymd)}
                        className={`h-8 rounded-lg flex flex-col items-center justify-center transition cursor-pointer ${
                          isSelected
                            ? 'bg-purple-600 text-white'
                            : isToday
                              ? 'bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-200 font-black'
                              : cell.inCurrentMonth
                                ? 'hover:bg-purple-50 dark:hover:bg-purple-900/30 text-[#241738] dark:text-purple-100'
                                : 'opacity-35 text-[#6E5B8C] dark:text-purple-300'
                        }`}
                      >
                        <span className="text-[11px] font-bold leading-none tabular-nums">
                          {cell.day}
                        </span>
                        <span className="flex items-center gap-0.5 mt-0.5 h-1">
                          {dayEvents.slice(0, 3).map(ev => (
                            <span
                              key={ev.id}
                              className={`w-1 h-1 rounded-full ${
                                isSelected ? 'bg-white' : categoryDotClass(ev.category)
                              }`}
                            />
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-7 rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1B132D] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-purple-100 dark:border-purple-900/50 pb-2">
                  <h4 className="text-sm font-black text-[#241738] dark:text-white">
                    直近の予定
                  </h4>
                  <span className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
                    {upcomingEvents.length}件
                  </span>
                </div>

                {upcomingEvents.length === 0 ? (
                  <p className="text-xs font-bold text-[#6E5B8C] dark:text-purple-300 py-8 text-center">
                    直近の予定はありません
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
                    {upcomingEvents.slice(0, 8).map(ev => {
                      const ymd = getEventStartYmd(ev);
                      return (
                        <div
                          key={ev.id}
                          className="flex items-center gap-3 px-3 py-2 rounded-xl border border-purple-100 dark:border-purple-900/50 bg-[#FAF7FF] dark:bg-[#23183A]/70"
                        >
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${categoryDotClass(
                              ev.category
                            )}`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-extrabold text-[#241738] dark:text-white truncate">
                              {ev.title}
                            </p>
                            <p className="text-[10px] font-semibold text-[#6E5B8C] dark:text-purple-300 tabular-nums">
                              {formatJpMonthDay(ymd)} · {formatEventTime(ev)}
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] font-extrabold text-[#8C6D32] dark:text-[#E4C988] tabular-nums">
                            {getCountdownLabel(ymd)}
                          </span>
                          {ev.source === 'personal' && (
                            <button
                              type="button"
                              onClick={() => handleDeletePersonal(ev.id)}
                              className="shrink-0 p-1 rounded-lg text-[#7A6699] dark:text-purple-300/75 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-100/70 dark:hover:bg-rose-950/50 transition cursor-pointer"
                              aria-label="予定を削除"
                              title="削除"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Legend & Exam Date Shortcut (NO Google Calendar external link, NO email) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-t border-purple-200/70 dark:border-purple-900/50 bg-white/80 dark:bg-[#211638]/85 shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              テスト・考査
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
              学校予定
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
              英単語学習
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => icsInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-700/70 bg-purple-50/80 dark:bg-[#1B132C] hover:bg-purple-100 dark:hover:bg-[#2A1E44] text-[#4B386B] dark:text-purple-200 text-xs font-bold transition cursor-pointer"
              title="カレンダーファイル(.ics)を端末から直接取り込み"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>.ics読込</span>
            </button>
            {onOpenExamCountdown && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenExamCountdown();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>試験日を設定</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
