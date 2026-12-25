import React, { useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronRight } from 'lucide-react';
import { ExamGoal } from '../types';
import {
  CalendarEventCategory,
  CalendarFetchState,
  buildLocalStudyEvents,
  eventOccursOnDate,
  fetchSchoolCalendar,
  formatShortMonthDay,
  getCountdownLabel,
  getDaysDiffFromToday,
  getEventStartYmd,
  getWeekDaysFromAnchor,
  mergeAndSortEvents,
  toYmdLocal,
} from '../utils/calendarService';

interface HomeCalendarWidgetProps {
  examGoal: ExamGoal | null;
  onOpenCalendar: () => void;
}

function dotColorClass(category: CalendarEventCategory): string {
  if (category === 'test') return 'bg-rose-400';
  if (category === 'school') return 'bg-sky-400';
  return 'bg-purple-300';
}

export const HomeCalendarWidget: React.FC<HomeCalendarWidgetProps> = ({
  examGoal,
  onOpenCalendar,
}) => {
  const [fetchState, setFetchState] = useState<CalendarFetchState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchSchoolCalendar(false).then(result => {
      if (!active) return;
      setFetchState(result);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const today = useMemo(() => new Date(), []);
  const todayYmd = useMemo(() => toYmdLocal(today), [today]);
  const weekDays = useMemo(() => getWeekDaysFromAnchor(today), [today]);

  const allEvents = useMemo(() => {
    const studyEvents = buildLocalStudyEvents(examGoal);
    return mergeAndSortEvents(fetchState?.events || [], studyEvents);
  }, [fetchState, examGoal]);

  const upcoming = useMemo(() => {
    return allEvents
      .filter(ev => getDaysDiffFromToday(getEventStartYmd(ev)) >= 0)
      .slice(0, 2);
  }, [allEvents]);

  return (
    <button
      type="button"
      onClick={onOpenCalendar}
      className="w-full text-left rounded-2xl bg-[#160E28]/78 hover:bg-[#1E1336]/88 backdrop-blur-md border border-[#C9A45C]/45 hover:border-[#E4C988]/75 p-3 shadow-lg transition cursor-pointer group"
      aria-label="学校・学習カレンダーを開く"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <CalendarIcon className="w-3.5 h-3.5 text-[#E4C988] shrink-0" />
          <span className="text-[11px] font-black text-[#F4E6C8] tracking-wide truncate tabular-nums">
            {today.getFullYear()}年{today.getMonth() + 1}月
          </span>
        </div>
        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-purple-200/85 group-hover:text-white transition shrink-0">
          開く
          <ChevronRight className="w-3 h-3" />
        </span>
      </div>

      {/* Mini 7-day Week Strip */}
      <div className="grid grid-cols-7 gap-0.5 mb-2.5 pb-2 border-b border-white/12">
        {weekDays.map(day => {
          const isToday = day.ymd === todayYmd;
          const dayEvents = allEvents.filter(ev => eventOccursOnDate(ev, day.ymd));
          const uniqueCats = Array.from(new Set(dayEvents.map(ev => ev.category))).slice(0, 3);
          return (
            <div
              key={day.ymd}
              className={`flex flex-col items-center py-1 rounded-lg ${
                isToday ? 'bg-purple-500/85 text-white' : 'text-purple-100/85'
              }`}
            >
              <span
                className={`text-[8px] font-bold leading-none mb-0.5 ${
                  isToday
                    ? 'text-purple-100'
                    : day.weekday === 0
                      ? 'text-rose-300'
                      : day.weekday === 6
                        ? 'text-sky-300'
                        : 'text-purple-200/70'
                }`}
              >
                {day.label}
              </span>
              <span className="text-[11px] font-extrabold leading-none tabular-nums">
                {day.day}
              </span>
              <span className="flex items-center gap-[2px] h-1.5 mt-0.5">
                {uniqueCats.map(cat => (
                  <span key={cat} className={`w-1 h-1 rounded-full ${dotColorClass(cat)}`} />
                ))}
              </span>
            </div>
          );
        })}
      </div>

      {/* Next 2 Upcoming Events */}
      {loading ? (
        <div className="space-y-1.5">
          <div className="h-4 rounded bg-white/10 animate-pulse" />
          <div className="h-4 rounded bg-white/10 animate-pulse w-4/5" />
        </div>
      ) : upcoming.length === 0 ? (
        <p className="text-[10px] font-semibold text-purple-200/75 text-center py-1">
          {fetchState && !fetchState.ok
            ? '公開設定後に学校予定を表示'
            : '直近の予定はありません'}
        </p>
      ) : (
        <div className="space-y-1.5">
          {upcoming.map(ev => {
            const ymd = getEventStartYmd(ev);
            return (
              <div key={ev.id} className="flex items-center gap-1.5 min-w-0">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColorClass(ev.category)}`} />
                <span className="text-[10px] font-bold text-[#F4E6C8]/90 shrink-0 tabular-nums">
                  {formatShortMonthDay(ymd)}
                </span>
                <span className="text-[10px] font-semibold text-white/95 truncate flex-1 min-w-0">
                  {ev.title}
                </span>
                <span className="text-[9px] font-extrabold text-amber-200/90 shrink-0 tabular-nums">
                  {getCountdownLabel(ymd)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </button>
  );
};
