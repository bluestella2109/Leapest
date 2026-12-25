import { ExamGoal } from '../types';
import { getLiveStreakInfo } from './history';
import {
  getMasteredWords,
  getVagueWords,
  getWordMissCounts,
  isWeakWord,
} from './wordbook';
import { parseIcsFeed } from './icsParser';

export type CalendarEventCategory = 'test' | 'school' | 'study';

export type CalendarLayoutMode = 'month' | 'week' | 'agenda' | 'compact';

export interface CalendarEventItem {
  id: string;
  title: string;
  start: string; // YYYY-MM-DD for all-day, ISO string for timed events
  end: string;
  allDay: boolean;
  location?: string;
  description?: string;
  category: CalendarEventCategory;
  source: 'google' | 'app' | 'personal';
}

export interface TestDailyTarget {
  title: string;
  targetYmd: string;
  daysLeft: number; // >= 0
  unmemorizedCount: number;
  weakCount: number;
  wordsPerDay: number;
}

export const CALENDAR_UPDATED_EVENT = 'leapest:calendar-updated';
const PERSONAL_EVENTS_KEY = 'leapest_personal_calendar_events_v1';

function emitCalendarUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(CALENDAR_UPDATED_EVENT));
  } catch {
    // ignore event errors
  }
}

export function loadPersonalEvents(): CalendarEventItem[] {
  try {
    const raw = window.localStorage.getItem(PERSONAL_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (it): it is CalendarEventItem =>
          Boolean(
            it &&
              typeof it.id === 'string' &&
              typeof it.title === 'string' &&
              typeof it.start === 'string'
          )
      )
      .map(it => ({
        id: it.id,
        title: it.title.slice(0, 60),
        start: it.start,
        end: typeof it.end === 'string' && it.end ? it.end : it.start,
        allDay: Boolean(it.allDay),
        description: typeof it.description === 'string' ? it.description.slice(0, 240) : undefined,
        category: it.category === 'test' ? 'test' : 'study',
        source: 'personal' as const,
      }));
  } catch {
    return [];
  }
}

function savePersonalEvents(events: CalendarEventItem[]): void {
  try {
    window.localStorage.setItem(PERSONAL_EVENTS_KEY, JSON.stringify(events));
  } catch {
    // ignore storage errors
  }
  emitCalendarUpdated();
}

export function addPersonalEvent(input: {
  title: string;
  dateYmd: string;
  timeHm?: string;
  memo?: string;
  category: 'study' | 'test';
}): CalendarEventItem {
  const cleanTitle = input.title.trim().slice(0, 60);
  const cleanMemo = (input.memo || '').trim().slice(0, 240);
  const hasTime = Boolean(input.timeHm && /^\d{2}:\d{2}$/.test(input.timeHm));

  let start = input.dateYmd;
  let end = input.dateYmd;
  if (hasTime && input.timeHm) {
    const [y, m, d] = input.dateYmd.split('-').map(Number);
    const [hh, mm] = input.timeHm.split(':').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0);
    start = dt.toISOString();
    end = new Date(dt.getTime() + 60 * 60 * 1000).toISOString();
  }

  const nextItem: CalendarEventItem = {
    id: `personal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: cleanTitle,
    start,
    end,
    allDay: !hasTime,
    description: cleanMemo || undefined,
    category: input.category,
    source: 'personal',
  };

  const current = loadPersonalEvents();
  savePersonalEvents([...current, nextItem].slice(-120));
  return nextItem;
}

export function deletePersonalEvent(eventId: string): void {
  const current = loadPersonalEvents();
  const next = current.filter(ev => ev.id !== eventId);
  if (next.length !== current.length) {
    savePersonalEvents(next);
  }
}

export function computeTestDailyTarget(
  events: CalendarEventItem[],
  examGoal: ExamGoal | null,
  totalWords: number,
  masteredCount: number,
  weakCount: number
): TestDailyTarget | null {
  const candidates: Array<{ title: string; ymd: string; daysLeft: number }> = [];

  for (const ev of events) {
    if (ev.category !== 'test') continue;
    const ymd = getEventStartYmd(ev);
    const diff = getDaysDiffFromToday(ymd);
    if (diff >= 0 && diff <= 365) {
      candidates.push({ title: ev.title, ymd, daysLeft: diff });
    }
  }

  if (examGoal && /^\d{4}-\d{2}-\d{2}$/.test(examGoal.targetDate)) {
    const diff = getDaysDiffFromToday(examGoal.targetDate);
    if (diff >= 0 && diff <= 365) {
      candidates.push({ title: examGoal.title, ymd: examGoal.targetDate, daysLeft: diff });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.daysLeft - b.daysLeft);
  const nearest = candidates[0];
  const unmemorizedCount = Math.max(0, totalWords - masteredCount);
  const divisor = Math.max(1, nearest.daysLeft);
  const wordsPerDay = unmemorizedCount > 0 ? Math.ceil(unmemorizedCount / divisor) : 0;

  return {
    title: nearest.title,
    targetYmd: nearest.ymd,
    daysLeft: nearest.daysLeft,
    unmemorizedCount,
    weakCount,
    wordsPerDay,
  };
}

export type CalendarFailureReason = 'not_public' | 'network_error' | 'invalid_config';

export type CalendarFallbackSource = 'live_cache' | 'snapshot';

export interface CalendarFetchState {
  ok: boolean;
  stale?: boolean;
  fallbackSource?: CalendarFallbackSource;
  reason?: CalendarFailureReason;
  updatedAt: number;
  events: CalendarEventItem[];
}

const SCHOOL_CALENDAR_CACHE_KEY = 'leapest_school_calendar_cache_v1';
const SCHOOL_CALENDAR_SNAPSHOT_URL = '/data/school-calendar.json';
export const MAX_IMPORT_ICS_BYTES = 2 * 1024 * 1024;

const LAYOUT_STORAGE_KEY = 'leapest_calendar_layout_v1';
const VALID_LAYOUTS: ReadonlySet<CalendarLayoutMode> = new Set([
  'month',
  'week',
  'agenda',
  'compact',
]);

export function loadCalendarLayout(): CalendarLayoutMode {
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (raw && VALID_LAYOUTS.has(raw as CalendarLayoutMode)) {
      return raw as CalendarLayoutMode;
    }
  } catch {
    // ignore storage errors
  }
  return 'month';
}

export function saveCalendarLayout(mode: CalendarLayoutMode): void {
  try {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function toYmdLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseEventDateLocal(ev: CalendarEventItem): Date {
  if (ev.allDay || /^\d{4}-\d{2}-\d{2}$/.test(ev.start)) {
    const [y, m, d] = ev.start.slice(0, 10).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }
  const dt = new Date(ev.start);
  return Number.isNaN(dt.getTime()) ? new Date() : dt;
}

export function getEventStartYmd(ev: CalendarEventItem): string {
  if (ev.allDay || /^\d{4}-\d{2}-\d{2}$/.test(ev.start)) {
    return ev.start.slice(0, 10);
  }
  return toYmdLocal(parseEventDateLocal(ev));
}

export function getEventEndExclusiveYmd(ev: CalendarEventItem): string | null {
  if (!ev.allDay) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(ev.end)) {
    return ev.end.slice(0, 10);
  }
  return null;
}

export function eventOccursOnDate(ev: CalendarEventItem, ymd: string): boolean {
  const startYmd = getEventStartYmd(ev);
  if (!ev.allDay) return startYmd === ymd;
  const endYmd = getEventEndExclusiveYmd(ev);
  if (!endYmd || endYmd <= startYmd) return startYmd === ymd;
  return ymd >= startYmd && ymd < endYmd;
}

export function getDaysDiffFromToday(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

const WEEKDAY_JP = ['日', '月', '火', '水', '木', '金', '土'];

export function formatJpMonthDay(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return `${dt.getMonth() + 1}月${dt.getDate()}日(${WEEKDAY_JP[dt.getDay()]})`;
}

export function formatShortMonthDay(ymd: string): string {
  const [, m, d] = ymd.split('-').map(Number);
  return `${m}/${d}`;
}

export function formatEventTime(ev: CalendarEventItem): string {
  if (ev.allDay) return '終日';
  const start = parseEventDateLocal(ev);
  const hh = String(start.getHours()).padStart(2, '0');
  const mm = String(start.getMinutes()).padStart(2, '0');
  if (!ev.end) return `${hh}:${mm}`;
  const end = new Date(ev.end);
  if (Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) return `${hh}:${mm}`;
  const ehh = String(end.getHours()).padStart(2, '0');
  const emm = String(end.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}–${ehh}:${emm}`;
}

export function getCountdownLabel(ymd: string): string {
  const diff = getDaysDiffFromToday(ymd);
  if (diff === 0) return '今日';
  if (diff === 1) return '明日';
  if (diff > 1) return `あと${diff}日`;
  return `${Math.abs(diff)}日前`;
}

export function buildLocalStudyEvents(examGoal: ExamGoal | null): CalendarEventItem[] {
  const items: CalendarEventItem[] = [];
  const todayYmd = toYmdLocal(new Date());

  // 1. User's real target exam countdown date
  if (examGoal && /^\d{4}-\d{2}-\d{2}$/.test(examGoal.targetDate)) {
    items.push({
      id: `app-exam-${examGoal.id}`,
      title: examGoal.title,
      start: examGoal.targetDate,
      end: examGoal.targetDate,
      allDay: true,
      description: '目標試験日として登録された日程',
      category: 'test',
      source: 'app',
    });
  }

  // 2. Real weak-word review reminder if learner has weak words
  const masteredSet = getMasteredWords('words');
  const vagueSet = getVagueWords('words');
  const missCounts = getWordMissCounts('words');
  const candidateIds = new Set<number>(vagueSet);
  for (const key of Object.keys(missCounts)) {
    const id = Number(key);
    if (Number.isFinite(id)) candidateIds.add(id);
  }
  let weakCount = 0;
  candidateIds.forEach(id => {
    if (isWeakWord(id, vagueSet, missCounts, masteredSet, 'words')) {
      weakCount++;
    }
  });
  if (weakCount > 0) {
    items.push({
      id: `app-weak-${todayYmd}`,
      title: `弱点単語の復習 (${weakCount}語)`,
      start: todayYmd,
      end: todayYmd,
      allDay: true,
      description: '登録済みの弱点単語をタイマー・クエストで復習する予定',
      category: 'study',
      source: 'app',
    });
  }

  // 4. Real recent active study days from streak tracker
  const streak = getLiveStreakInfo();
  for (const day of streak.last7Days) {
    if (!day.active || day.isToday) continue;
    items.push({
      id: `app-streak-${day.dateKey}`,
      title: '英単語学習 実施済み',
      start: day.dateKey,
      end: day.dateKey,
      allDay: true,
      category: 'study',
      source: 'app',
    });
  }

  return items;
}

function normalizeSchoolEvents(rawEvents: unknown): CalendarEventItem[] {
  if (!Array.isArray(rawEvents)) return [];
  return rawEvents
    .filter(
      (ev): ev is {
        id?: string;
        title: string;
        start: string;
        end?: string;
        allDay?: boolean;
        location?: string;
        description?: string;
        category?: string;
      } => Boolean(ev && typeof ev.title === 'string' && typeof ev.start === 'string')
    )
    .map((ev, idx) => ({
      id: typeof ev.id === 'string' && ev.id ? ev.id : `cal-${idx}`,
      title: ev.title,
      start: ev.start,
      end: typeof ev.end === 'string' && ev.end ? ev.end : ev.start,
      allDay: Boolean(ev.allDay),
      location: typeof ev.location === 'string' ? ev.location : undefined,
      description: typeof ev.description === 'string' ? ev.description : undefined,
      category: ev.category === 'test' ? 'test' : 'school',
      source: 'google' as const,
    }));
}

function saveSchoolCalendarCache(updatedAt: number, events: CalendarEventItem[]): void {
  if (typeof window === 'undefined' || events.length === 0) return;
  try {
    window.localStorage.setItem(
      SCHOOL_CALENDAR_CACHE_KEY,
      JSON.stringify({ updatedAt, events })
    );
  } catch {
    // ignore quota errors
  }
}

function loadSchoolCalendarCache(): { updatedAt: number; events: CalendarEventItem[] } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SCHOOL_CALENDAR_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { updatedAt?: unknown; events?: unknown };
    const events = normalizeSchoolEvents(parsed?.events);
    if (events.length === 0) return null;
    return {
      updatedAt: typeof parsed?.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      events,
    };
  } catch {
    return null;
  }
}

async function fetchSchoolCalendarSnapshot(): Promise<{
  updatedAt: number;
  events: CalendarEventItem[];
} | null> {
  try {
    const resp = await fetch(SCHOOL_CALENDAR_SNAPSHOT_URL, {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const data = (await resp.json()) as { updatedAt?: unknown; events?: unknown };
    const events = normalizeSchoolEvents(data?.events);
    if (events.length === 0) return null;
    return {
      updatedAt: typeof data?.updatedAt === 'number' ? data.updatedAt : Date.now(),
      events,
    };
  } catch {
    return null;
  }
}

function resolveCalendarFallback(
  reason: CalendarFailureReason,
  snapshot: { updatedAt: number; events: CalendarEventItem[] } | null
): CalendarFetchState {
  const cached = loadSchoolCalendarCache();
  if (cached) {
    return {
      ok: true,
      stale: true,
      fallbackSource: 'live_cache',
      reason,
      updatedAt: cached.updatedAt,
      events: cached.events,
    };
  }
  if (snapshot) {
    return {
      ok: true,
      stale: true,
      fallbackSource: 'snapshot',
      reason,
      updatedAt: snapshot.updatedAt,
      events: snapshot.events,
    };
  }
  return {
    ok: false,
    reason,
    updatedAt: Date.now(),
    events: [],
  };
}

export async function fetchSchoolCalendar(forceRefresh = false): Promise<CalendarFetchState> {
  const endpoint = forceRefresh ? '/api/calendar/events?refresh=1' : '/api/calendar/events';
  let failureReason: CalendarFailureReason = 'network_error';

  try {
    const resp = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      cache: forceRefresh ? 'no-store' : 'default',
    });
    const contentType = resp.headers.get('content-type') || '';
    if (resp.ok && contentType.includes('application/json')) {
      const data = (await resp.json()) as {
        ok?: boolean;
        stale?: boolean;
        reason?: CalendarFailureReason;
        updatedAt?: number;
        events?: unknown;
      };
      const events = normalizeSchoolEvents(data.events);
      const updatedAt = typeof data.updatedAt === 'number' ? data.updatedAt : Date.now();
      if (data.ok && events.length > 0) {
        if (!data.stale) {
          saveSchoolCalendarCache(updatedAt, events);
        }
        return {
          ok: true,
          stale: Boolean(data.stale),
          fallbackSource: data.stale ? 'live_cache' : undefined,
          reason: data.reason,
          updatedAt,
          events,
        };
      }
      if (data.ok) {
        return {
          ok: true,
          stale: Boolean(data.stale),
          reason: data.reason,
          updatedAt,
          events: [],
        };
      }
      failureReason = data.reason || 'network_error';
    }
  } catch {
    failureReason = 'network_error';
  }

  const snapshot = loadSchoolCalendarCache() ? null : await fetchSchoolCalendarSnapshot();
  return resolveCalendarFallback(failureReason, snapshot);
}

export function importIcsEventsToPersonal(icsText: string): {
  ok: boolean;
  addedCount: number;
  error?: string;
} {
  if (!icsText || icsText.length > MAX_IMPORT_ICS_BYTES) {
    return { ok: false, addedCount: 0, error: 'ファイルサイズが大きすぎます（2MB以下）' };
  }
  if (!icsText.includes('BEGIN:VCALENDAR')) {
    return { ok: false, addedCount: 0, error: '有効な.icsカレンダーファイルではありません' };
  }
  const parsed = parseIcsFeed(icsText);
  if (parsed.length === 0) {
    return { ok: false, addedCount: 0, error: '取り込める予定が見つかりませんでした' };
  }

  const current = loadPersonalEvents();
  const seen = new Set(current.map(ev => `${ev.title}__${ev.start}`));
  const additions: CalendarEventItem[] = [];
  const now = Date.now();

  for (let i = 0; i < parsed.length; i++) {
    const ev = parsed[i];
    const key = `${ev.title.slice(0, 60)}__${ev.start}`;
    if (seen.has(key)) continue;
    seen.add(key);
    additions.push({
      id: `ics-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      title: ev.title.slice(0, 60),
      start: ev.start,
      end: ev.end || ev.start,
      allDay: Boolean(ev.allDay),
      description: ev.description?.slice(0, 240),
      category: ev.category === 'test' ? 'test' : 'study',
      source: 'personal',
    });
  }

  if (additions.length > 0) {
    savePersonalEvents([...current, ...additions].slice(-250));
  }
  return { ok: true, addedCount: additions.length };
}

export function mergeAndSortEvents(
  schoolEvents: CalendarEventItem[],
  studyEvents: CalendarEventItem[]
): CalendarEventItem[] {
  const merged = [...schoolEvents, ...studyEvents];
  merged.sort((a, b) => {
    const da = getEventStartYmd(a);
    const db = getEventStartYmd(b);
    if (da !== db) return da.localeCompare(db);
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    if (a.category !== b.category) {
      const rank: Record<CalendarEventCategory, number> = { test: 0, school: 1, study: 2 };
      return rank[a.category] - rank[b.category];
    }
    return a.start.localeCompare(b.start);
  });
  return merged;
}

export function getMonthGridDays(year: number, monthIndex: number): Array<{
  ymd: string;
  day: number;
  inCurrentMonth: boolean;
  weekday: number;
}> {
  const first = new Date(year, monthIndex, 1);
  const startOffset = first.getDay(); // 0 = Sun
  const cells: Array<{ ymd: string; day: number; inCurrentMonth: boolean; weekday: number }> = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(year, monthIndex, 1 - startOffset + i);
    cells.push({
      ymd: toYmdLocal(dt),
      day: dt.getDate(),
      inCurrentMonth: dt.getMonth() === monthIndex,
      weekday: dt.getDay(),
    });
  }
  return cells;
}

export function getWeekDaysFromAnchor(anchor: Date): Array<{
  ymd: string;
  day: number;
  month: number;
  weekday: number;
  label: string;
}> {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - anchor.getDay());
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    days.push({
      ymd: toYmdLocal(dt),
      day: dt.getDate(),
      month: dt.getMonth() + 1,
      weekday: dt.getDay(),
      label: WEEKDAY_JP[dt.getDay()],
    });
  }
  return days;
}
