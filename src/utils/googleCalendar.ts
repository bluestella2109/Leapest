import {
  GoogleAuthProvider,
  signInWithPopup,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  BOOTSTRAPPED_ADMIN_EMAILS,
  handleFirestoreError,
  onAuthStateChanged,
  OperationType,
} from '../firebase';
import {
  getDailyStudySecondsMap,
  getExamGoal,
  getStoredSessions,
} from './history';
import { getDailyNewMasteredMap } from './wordbook';

/**
 * Strictly read-only Google Calendar scopes required for viewing calendars
 * and school/test events.
 */
export const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
] as const;

// Canonical owner account whose calendar is always mirrored to the public snapshot.
// Never render this address in learner-facing calendar UI.
const OWNER_CALENDAR_EMAIL = 'uehara.h.y.s.k@gmail.com';

export interface GoogleCalendarListItem {
  id: string;
  summary: string;
  description?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  primary?: boolean;
  selected?: boolean;
  accessRole?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  calendarId: string;
  calendarSummary: string;
  calendarColor: string;
  summary: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  isAllDay: boolean;
  startIso: string; // ISO datetime or YYYY-MM-DD
  endIso?: string;
  startDateKey: string; // Local YYYY-MM-DD
  startTimeLabel: string; // "終日" or "09:00"
  endTimeLabel?: string;
  isTestEvent: boolean;
}

export interface SharedCalendarSnapshot {
  events: GoogleCalendarEvent[];
  eventCount: number;
  syncedAtMs: number;
}

export interface DayStudyInfo {
  dateKey: string;
  durationMinutes: number;
  newlyMastered: number;
  wordsPracticed: number;
  hasActivity: boolean;
}

export class CalendarAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'CalendarAuthError';
    this.status = status;
  }
}

// Strictly in-memory token cache (never stored in localStorage/sessionStorage).
let cachedCalendarAccessToken: string | null = null;
let authListenerBound = false;

export function ensureCalendarAuthListener() {
  if (authListenerBound) return;
  authListenerBound = true;
  onAuthStateChanged(auth, user => {
    if (!user) {
      cachedCalendarAccessToken = null;
    }
  });
}

export function getCachedCalendarAccessToken(): string | null {
  ensureCalendarAuthListener();
  return cachedCalendarAccessToken;
}

export function clearCalendarAccessToken() {
  cachedCalendarAccessToken = null;
}

export async function isCurrentUserCalendarAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const email = (user.email || '').toLowerCase();
  if ((BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).some(e => e.toLowerCase() === email)) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

function createCalendarProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_CALENDAR_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
    login_hint: OWNER_CALENDAR_EMAIL,
  });
  return provider;
}

/**
 * Prompts Google sign-in / consent for read-only Calendar access and stores
 * the resulting access token strictly in memory. Always verifies the target
 * owner account and never exposes or persists the email address.
 */
export async function connectGoogleCalendar(): Promise<{ accessToken: string }> {
  ensureCalendarAuthListener();
  const provider = createCalendarProvider();
  const currentUser = auth.currentUser;
  const isGoogleUser = Boolean(
    currentUser?.providerData?.some(p => p.providerId === 'google.com')
  );

  let result;
  if (currentUser && isGoogleUser) {
    try {
      result = await reauthenticateWithPopup(currentUser, provider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/user-mismatch') {
        result = await signInWithPopup(auth, provider);
      } else {
        throw err;
      }
    }
  } else {
    result = await signInWithPopup(auth, provider);
  }

  const signedInEmail = (result.user?.email || '').toLowerCase();
  if (signedInEmail && signedInEmail !== OWNER_CALENDAR_EMAIL.toLowerCase()) {
    clearCalendarAccessToken();
    throw new CalendarAuthError(
      '指定された管理者用Googleアカウントで接続してください。',
      403
    );
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new CalendarAuthError('Googleカレンダーの読み取りトークンを取得できませんでした。', 401);
  }

  cachedCalendarAccessToken = credential.accessToken;
  return { accessToken: cachedCalendarAccessToken };
}

/**
 * Always selects the canonical owner calendar (primary / matching owner ID).
 */
export function pickOwnerCalendars(
  calendars: GoogleCalendarListItem[]
): GoogleCalendarListItem[] {
  const exact = calendars.filter(
    c => c.id.toLowerCase() === OWNER_CALENDAR_EMAIL.toLowerCase()
  );
  if (exact.length > 0) return exact;
  const primaries = calendars.filter(c => c.primary);
  if (primaries.length > 0) return primaries;
  const owned = calendars.filter(c => c.accessRole === 'owner');
  if (owned.length > 0) return [owned[0]];
  return calendars.slice(0, 1);
}

/**
 * One-tap sync that fetches the canonical owner calendar and publishes a
 * sanitized, email-free snapshot to `/sharedCalendar/active`.
 */
export async function syncOwnerCalendarNow(
  existingToken?: string | null
): Promise<SharedCalendarSnapshot> {
  let token = existingToken || getCachedCalendarAccessToken();
  if (!token) {
    const connected = await connectGoogleCalendar();
    token = connected.accessToken;
  }

  let list: GoogleCalendarListItem[];
  try {
    list = await fetchGoogleCalendarList(token);
  } catch (err) {
    if (err instanceof CalendarAuthError) {
      const connected = await connectGoogleCalendar();
      token = connected.accessToken;
      list = await fetchGoogleCalendarList(token);
    } else {
      throw err;
    }
  }

  const targets = pickOwnerCalendars(list);
  if (targets.length === 0) {
    throw new Error('同期対象のカレンダーが見つかりませんでした。');
  }
  const fetched = await fetchEventsForCalendars(token, targets, 30, 150);
  return publishSharedCalendarSnapshot(fetched);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

const TEST_EVENT_PATTERN =
  /(テスト|試験|考査|模試|模擬|小テスト|英検|toeic|toefl|ielts|共通テスト|中間|期末|実力|確認テスト|提出|課題|レポート|締切|exam|test|quiz|midterm|final)/i;

export function isTestOrExamEvent(summary: string, description?: string): boolean {
  return TEST_EVENT_PATTERN.test(`${summary} ${description || ''}`);
}

export async function fetchGoogleCalendarList(
  accessToken: string
): Promise<GoogleCalendarListItem[]> {
  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401 || res.status === 403) {
    clearCalendarAccessToken();
    throw new CalendarAuthError('カレンダーのアクセス期限が切れました。もう一度接続してください。', res.status);
  }
  if (!res.ok) {
    throw new Error(`カレンダー一覧の取得に失敗しました (${res.status})`);
  }
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      backgroundColor?: string;
      foregroundColor?: string;
      primary?: boolean;
      selected?: boolean;
      accessRole?: string;
    }>;
  };
  return (data.items || []).map(item => ({
    id: item.id,
    summary: item.summary || '(カレンダー)',
    description: item.description,
    backgroundColor: item.backgroundColor || '#7C3AED',
    foregroundColor: item.foregroundColor || '#FFFFFF',
    primary: Boolean(item.primary),
    selected: item.selected !== false,
    accessRole: item.accessRole,
  }));
}

interface RawGoogleEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
}

export async function fetchEventsForCalendars(
  accessToken: string,
  calendars: GoogleCalendarListItem[],
  daysBack = 30,
  daysAhead = 120
): Promise<GoogleCalendarEvent[]> {
  if (calendars.length === 0) return [];

  const now = new Date();
  const timeMin = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysBack,
    0,
    0,
    0
  ).toISOString();
  const timeMax = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysAhead,
    23,
    59,
    59
  ).toISOString();

  const results = await Promise.all(
    calendars.map(async cal => {
      const url = new URL(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events`
      );
      url.searchParams.set('singleEvents', 'true');
      url.searchParams.set('orderBy', 'startTime');
      url.searchParams.set('timeMin', timeMin);
      url.searchParams.set('timeMax', timeMax);
      url.searchParams.set('maxResults', '120');

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        clearCalendarAccessToken();
        throw new CalendarAuthError('カレンダーの認証が切れました。再接続してください。', res.status);
      }
      if (!res.ok) {
        return [] as GoogleCalendarEvent[];
      }
      const data = (await res.json()) as { items?: RawGoogleEvent[] };
      const items = data.items || [];
      return items
        .filter(ev => ev.status !== 'cancelled' && (ev.start?.date || ev.start?.dateTime))
        .map<GoogleCalendarEvent>(ev => {
          const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
          const startIso = ev.start?.dateTime || ev.start?.date || '';
          const endIso = ev.end?.dateTime || ev.end?.date;
          let startDateKey = '';
          let startTimeLabel = '終日';
          let endTimeLabel: string | undefined;

          if (isAllDay && ev.start?.date) {
            startDateKey = ev.start.date;
          } else if (ev.start?.dateTime) {
            const s = new Date(ev.start.dateTime);
            startDateKey = toLocalDateKey(s);
            startTimeLabel = `${pad2(s.getHours())}:${pad2(s.getMinutes())}`;
            if (ev.end?.dateTime) {
              const e = new Date(ev.end.dateTime);
              endTimeLabel = `${pad2(e.getHours())}:${pad2(e.getMinutes())}`;
            }
          }

          const summary = ev.summary || '(タイトルなし)';
          return {
            id: `${cal.id}::${ev.id}`,
            calendarId: 'shared',
            calendarSummary: cal.summary,
            calendarColor: cal.backgroundColor || '#7C3AED',
            summary,
            description: ev.description,
            location: ev.location,
            htmlLink: ev.htmlLink,
            isAllDay,
            startIso,
            endIso,
            startDateKey,
            startTimeLabel,
            endTimeLabel,
            isTestEvent: isTestOrExamEvent(summary, ev.description),
          };
        });
    })
  );

  return results.flat().sort((a, b) => a.startIso.localeCompare(b.startIso));
}

const SHARED_CACHE_KEY = 'leapest_shared_calendar_cache_v1';
export const SHARED_CALENDAR_UPDATED_EVENT = 'leapest:shared-calendar-updated';

function readSharedCache(): SharedCalendarSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SHARED_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SharedCalendarSnapshot>;
    if (Array.isArray(parsed.events)) {
      return {
        events: parsed.events,
        eventCount: parsed.events.length,
        syncedAtMs: typeof parsed.syncedAtMs === 'number' ? parsed.syncedAtMs : 0,
      };
    }
  } catch {}
  return null;
}

function writeSharedCache(snapshot: SharedCalendarSnapshot) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHARED_CACHE_KEY, JSON.stringify(snapshot));
    window.dispatchEvent(new CustomEvent(SHARED_CALENDAR_UPDATED_EVENT));
  } catch {}
}

export function getCachedSharedCalendarSnapshot(): SharedCalendarSnapshot | null {
  return readSharedCache();
}

/**
 * Public read-only fetch of the administrator-published school calendar snapshot.
 * Works for ALL learners with ZERO Google sign-in required.
 */
export async function loadSharedCalendarSnapshot(): Promise<SharedCalendarSnapshot> {
  const cached = readSharedCache();
  try {
    const snap = await getDoc(doc(db, 'sharedCalendar', 'active'));
    if (!snap.exists()) {
      return cached ?? { events: [], eventCount: 0, syncedAtMs: 0 };
    }
    const data = snap.data() as {
      eventsJson?: string;
      eventCount?: number;
      syncedAtMs?: number;
    };
    const parsed = JSON.parse(typeof data.eventsJson === 'string' ? data.eventsJson : '[]');
    const events: GoogleCalendarEvent[] = Array.isArray(parsed)
      ? parsed.filter(
          (e): e is GoogleCalendarEvent =>
            Boolean(e) &&
            typeof e.summary === 'string' &&
            typeof e.startDateKey === 'string'
        )
      : [];
    const result: SharedCalendarSnapshot = {
      events,
      eventCount: events.length,
      syncedAtMs: typeof data.syncedAtMs === 'number' ? data.syncedAtMs : 0,
    };
    writeSharedCache(result);
    return result;
  } catch (err) {
    console.warn('Shared calendar read error:', err);
    return cached ?? { events: [], eventCount: 0, syncedAtMs: 0 };
  }
}

/**
 * Strips any email / private identifiers and publishes up to 400 events (< 150 KB)
 * to `/sharedCalendar/active` so all learners can view them without logging into Google.
 */
export async function publishSharedCalendarSnapshot(
  events: GoogleCalendarEvent[]
): Promise<SharedCalendarSnapshot> {
  const user = auth.currentUser;
  if (!user) throw new Error('管理者アカウントでログインしてください');

  // Strictly sanitize every event: NO calendarId email (primary/owner email), NO creator/attendee emails
  const sanitized: GoogleCalendarEvent[] = [];
  for (let i = 0; i < Math.min(events.length, 400); i++) {
    const ev = events[i];
    const safeSummary = ev.summary.slice(0, 120);
    const safeCalSummary = ev.calendarSummary.includes('@')
      ? '学校カレンダー'
      : ev.calendarSummary.slice(0, 40);
    const safeDesc = ev.description
      ? ev.description.replace(/<[^>]+>/g, '').slice(0, 240)
      : undefined;
    const item: GoogleCalendarEvent = {
      id: `ev_${i}_${ev.startDateKey}`,
      calendarId: 'shared',
      calendarSummary: safeCalSummary,
      calendarColor: /^#[0-9a-fA-F]{3,8}$/.test(ev.calendarColor) ? ev.calendarColor : '#7C3AED',
      summary: safeSummary,
      description: safeDesc,
      location: ev.location ? ev.location.slice(0, 80) : undefined,
      htmlLink: ev.htmlLink?.startsWith('https://') ? ev.htmlLink.slice(0, 260) : undefined,
      isAllDay: Boolean(ev.isAllDay),
      startIso: ev.startIso,
      endIso: ev.endIso,
      startDateKey: ev.startDateKey,
      startTimeLabel: ev.startTimeLabel,
      endTimeLabel: ev.endTimeLabel,
      isTestEvent: Boolean(ev.isTestEvent),
    };
    const nextJson = JSON.stringify([...sanitized, item]);
    if (nextJson.length > 145000) break;
    sanitized.push(item);
  }

  const eventsJson = JSON.stringify(sanitized);
  const syncedAtMs = Date.now();
  const payload = {
    eventsJson,
    eventCount: sanitized.length,
    syncedAtMs,
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'sharedCalendar', 'active'), payload);
    const snapshot: SharedCalendarSnapshot = {
      events: sanitized,
      eventCount: sanitized.length,
      syncedAtMs,
    };
    writeSharedCache(snapshot);
    return snapshot;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'sharedCalendar/active');
  }
}

/**
 * Merges real local vocabulary study logs and exam goal with shared school events
 * so the calendar grid is rich and accurate for every learner without Google login.
 */
export function buildStudyActivityMap(): Record<string, DayStudyInfo> {
  const dailySeconds = getDailyStudySecondsMap();
  const dailyNew = getDailyNewMasteredMap('words');
  const sessions = getStoredSessions();
  const map: Record<string, DayStudyInfo> = {};

  const touch = (dateKey: string): DayStudyInfo => {
    if (!map[dateKey]) {
      map[dateKey] = {
        dateKey,
        durationMinutes: 0,
        newlyMastered: 0,
        wordsPracticed: 0,
        hasActivity: false,
      };
    }
    return map[dateKey];
  };

  for (const [dateKey, sec] of Object.entries(dailySeconds)) {
    if (sec > 0) {
      const info = touch(dateKey);
      info.durationMinutes = Math.max(info.durationMinutes, Math.round((sec / 60) * 10) / 10);
      info.hasActivity = true;
    }
  }
  for (const [dateKey, cnt] of Object.entries(dailyNew)) {
    if (cnt > 0) {
      const info = touch(dateKey);
      info.newlyMastered += cnt;
      info.hasActivity = true;
    }
  }
  for (const s of sessions) {
    const info = touch(s.dateKey);
    info.wordsPracticed += s.wordsCount;
    const mins = Math.round((s.durationSeconds / 60) * 10) / 10;
    if (mins > info.durationMinutes) info.durationMinutes = mins;
    info.hasActivity = true;
  }

  return map;
}

export function getLocalExamGoalEvent(): GoogleCalendarEvent | null {
  const goal = getExamGoal();
  if (!goal || !goal.targetDate) return null;
  return {
    id: `local_exam_${goal.id}`,
    calendarId: 'local_goal',
    calendarSummary: '目標試験',
    calendarColor: '#D97706',
    summary: goal.title,
    isAllDay: true,
    startIso: goal.targetDate,
    startDateKey: goal.targetDate,
    startTimeLabel: '目標日',
    isTestEvent: true,
  };
}

const PREFS_KEY = 'leapest_calendar_prefs_v1';
const LAYOUT_KEY = 'leapest_calendar_layout_v1';

export type CalendarLayoutMode = 'month' | 'week' | 'agenda' | 'compact';

export function loadCalendarLayoutMode(): CalendarLayoutMode {
  if (typeof window === 'undefined') return 'month';
  try {
    const raw = window.localStorage.getItem(LAYOUT_KEY);
    if (raw === 'month' || raw === 'week' || raw === 'agenda' || raw === 'compact') {
      return raw;
    }
  } catch {}
  return 'month';
}

export function saveCalendarLayoutMode(mode: CalendarLayoutMode) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAYOUT_KEY, mode);
  } catch {}
}

export function loadSelectedCalendarIds(): string[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { selectedIds?: unknown };
    return Array.isArray(parsed.selectedIds)
      ? parsed.selectedIds.filter((x): x is string => typeof x === 'string')
      : null;
  } catch {
    return null;
  }
}

export function saveSelectedCalendarIds(ids: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify({ selectedIds: ids }));
  } catch {}
}

export function computeDaysUntilDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 0;
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatJapaneseDateHeader(dateKey: string): {
  label: string;
  weekday: string;
  relative: string;
} {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const diff = computeDaysUntilDateKey(dateKey);
  const relative =
    diff === 0 ? '今日' : diff === 1 ? '明日' : diff === -1 ? '昨日' : diff > 1 ? `あと${diff}日` : `${Math.abs(diff)}日前`;
  return {
    label: `${m}/${d}`,
    weekday: weekdays[dt.getDay()] || '',
    relative,
  };
}

/**
 * Generates a 6-row × 7-col (42 cells) calendar grid starting on Sunday.
 */
export function buildMonthGridCells(year: number, monthIndex0: number): Array<{
  date: Date;
  dateKey: string;
  day: number;
  inCurrentMonth: boolean;
  weekday: number;
}> {
  const firstOfMonth = new Date(year, monthIndex0, 1);
  const startOffset = firstOfMonth.getDay();
  const startDate = new Date(year, monthIndex0, 1 - startOffset);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    cells.push({
      date: d,
      dateKey: toLocalDateKey(d),
      day: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex0,
      weekday: d.getDay(),
    });
  }
  return cells;
}

/**
 * Generates 7 cells for the week containing `anchorDate` (Sunday–Saturday).
 */
export function buildWeekCells(anchorDate: Date): Array<{
  date: Date;
  dateKey: string;
  day: number;
  weekday: number;
}> {
  const startOffset = anchorDate.getDay();
  const cells = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate() - startOffset + i);
    cells.push({
      date: d,
      dateKey: toLocalDateKey(d),
      day: d.getDate(),
      weekday: d.getDay(),
    });
  }
  return cells;
}
