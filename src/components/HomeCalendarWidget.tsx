import React, { useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { ExamGoal } from '../types';
import { RubyLabel } from './RubyLabel';
import {
  CALENDAR_UPDATED_EVENT,
  CalendarEventCategory,
  CalendarEventItem,
  CalendarFetchState,
  buildLocalStudyEvents,
  computeTestDailyTarget,
  eventOccursOnDate,
  fetchSchoolCalendar,
  getDaysDiffFromToday,
  getEventStartYmd,
  getMonthGridDays,
  loadPersonalEvents,
  mergeAndSortEvents,
  toYmdLocal,
} from '../utils/calendarService';

interface HomeCalendarWidgetProps {
  examGoal: ExamGoal | null;
  totalWords?: number;
  masteredCount?: number;
  weakCount?: number;
  onOpenCalendar: () => void;
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function dotColorClass(category: CalendarEventCategory): string {
  if (category === 'test') return 'bg-rose-500';
  if (category === 'school') return 'bg-sky-500';
  return 'bg-purple-500';
}

export const HomeCalendarWidget: React.FC<HomeCalendarWidgetProps> = ({
  examGoal,
  totalWords = 0,
  masteredCount = 0,
  weakCount = 0,
  onOpenCalendar,
}) => {
  const [fetchState, setFetchState] = useState<CalendarFetchState | null>(null);
  const [personalEvents, setPersonalEvents] = useState<CalendarEventItem[]>(() =>
    loadPersonalEvents()
  );
  const [loading, setLoading] = useState(true);

  const today = useMemo(() => new Date(), []);
  const todayYmd = useMemo(() => toYmdLocal(today), [today]);

  const [viewYear, setViewYear] = useState(() => today.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => today.getMonth());

  useEffect(() => {
    let active = true;
    fetchSchoolCalendar(false).then(result => {
      if (!active) return;
      setFetchState(result);
      setLoading(false);
    });
    const syncPersonal = () => setPersonalEvents(loadPersonalEvents());
    window.addEventListener(CALENDAR_UPDATED_EVENT, syncPersonal);
    return () => {
      active = false;
      window.removeEventListener(CALENDAR_UPDATED_EVENT, syncPersonal);
    };
  }, []);

  const allEvents = useMemo(() => {
    const studyEvents = buildLocalStudyEvents(examGoal);
    return mergeAndSortEvents([...(fetchState?.events || []), ...personalEvents], studyEvents);
  }, [fetchState, personalEvents, examGoal]);

  const testTarget = useMemo(
    () =>
      totalWords > 0
        ? computeTestDailyTarget(allEvents, examGoal, totalWords, masteredCount, weakCount)
        : null,
    [allEvents, examGoal, totalWords, masteredCount, weakCount]
  );

  const monthDays = useMemo(() => getMonthGridDays(viewYear, viewMonth), [viewYear, viewMonth]);

  const visibleDays = useMemo(() => {
    if (monthDays.length === 42) {
      const lastRow = monthDays.slice(35);
      if (lastRow.every(d => !d.inCurrentMonth)) {
        return monthDays.slice(0, 35);
      }
    }
    return monthDays;
  }, [monthDays]);

  const nextEvent = useMemo(() => {
    return allEvents.find(ev => getDaysDiffFromToday(getEventStartYmd(ev)) >= 0) || null;
  }, [allEvents]);

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (viewMonth === 0) {
      setViewYear(y => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (viewMonth === 11) {
      setViewYear(y => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpenCalendar}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenCalendar();
        }
      }}
      aria-label="学習予定表を開く"
      className="leapest-card rounded-[26px] p-4 sm:p-5 h-full flex flex-col justify-between cursor-pointer group hover:border-purple-400/50 dark:hover:border-purple-400/40 transition-all"
    >
      {/* Month Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-purple-100/90 dark:bg-purple-500/20 text-purple-700 dark:text-purple-200 flex items-center justify-center shrink-0">
            <CalendarIcon className="w-4 h-4" />
          </span>
          <h3 className="font-bold text-[19px] text-[#241748] dark:text-white leading-none truncate tabular-nums">
            <RubyLabel
              jp={`${viewYear}年${viewMonth + 1}月`}
              en={`${MONTH_NAMES[viewMonth]} ${viewYear}`}
              jpClassName="text-[18px] font-extrabold leading-tight"
              enClassName="text-[9.5px] text-purple-500/75"
            />
          </h3>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="前の月"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#6F628B] dark:text-[#B8AED6] hover:bg-purple-100/80 dark:hover:bg-purple-500/20 transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="次の月"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#6F628B] dark:text-[#B8AED6] hover:bg-purple-100/80 dark:hover:bg-purple-500/20 transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Weekday Headers */}
      <div className="grid grid-cols-7 text-center mb-1">
        {WEEKDAYS.map((w, idx) => (
          <span
            key={w}
            className={`text-[10px] font-bold py-0.5 ${
              idx === 0
                ? 'text-rose-500/85 dark:text-rose-400/90'
                : idx === 6
                ? 'text-sky-600/85 dark:text-sky-400/90'
                : 'text-[#7F729B] dark:text-[#9E93BF]'
            }`}
          >
            {w}
          </span>
        ))}
      </div>

      {/* Month Grid */}
      {loading ? (
        <div className="grid grid-cols-7 gap-1 py-4">
          {Array.from({ length: 28 }).map((_, i) => (
            <div key={i} className="h-6 rounded-md bg-purple-100/60 dark:bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-y-0.5 text-center">
          {visibleDays.map(day => {
            const isToday = day.ymd === todayYmd;
            const dayEvents = allEvents.filter(ev => eventOccursOnDate(ev, day.ymd));
            const uniqueCats = Array.from(new Set(dayEvents.map(ev => ev.category))).slice(0, 3);
            return (
              <div key={day.ymd} className="flex flex-col items-center justify-center py-0.5">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums leading-none transition-colors ${
                    isToday
                      ? 'bg-gradient-to-br from-purple-600 to-violet-700 text-white shadow-[0_4px_12px_-2px_rgba(124,58,237,0.55)] ring-1 ring-[#E4C988]/50'
                      : day.inCurrentMonth
                      ? 'text-[#2C214A] dark:text-[#EAE5FA]'
                      : 'text-[#B5ABCC] dark:text-[#5C517A]'
                  }`}
                >
                  {day.day}
                </span>
                <span className="flex items-center justify-center gap-[2px] h-1.5 mt-0.5">
                  {uniqueCats.map(cat => (
                    <span
                      key={cat}
                      className={`w-1 h-1 rounded-full ${dotColorClass(cat)}`}
                    />
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Legend + Next Target Footer */}
      <div className="mt-3 pt-2.5 border-t border-purple-200/50 dark:border-purple-400/15 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[#6F628B] dark:text-[#B4A9D4]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              試験
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
              学校
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
              学習
            </span>
          </div>
          {testTarget && (
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300 font-bold tabular-nums whitespace-nowrap">
              <Star className="w-3 h-3 fill-current" />
              {testTarget.wordsPerDay} 語/日
            </span>
          )}
        </div>

        {nextEvent && !testTarget && (
          <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
            <span className="flex items-center gap-1.5 min-w-0">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColorClass(nextEvent.category)}`} />
              <span className="font-bold text-[#2C214A] dark:text-[#EAE5FA] truncate">
                {nextEvent.title}
              </span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-purple-500 shrink-0 group-hover:translate-x-0.5 transition" />
          </div>
        )}

        {testTarget && (
          <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
            <span className="font-bold text-rose-600 dark:text-rose-300 truncate">
              {testTarget.title}
            </span>
            <span className="font-extrabold text-[#1E1638] dark:text-white shrink-0 tabular-nums">
              {testTarget.daysLeft === 0 ? '今日' : `あと${testTarget.daysLeft}日`}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
