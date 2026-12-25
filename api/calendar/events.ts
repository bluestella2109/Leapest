import {
  ParsedCalendarEvent,
  classifyCalendarEvent,
  parseIcsFeed,
} from '../../src/utils/icsParser.ts';

const DEFAULT_SCHOOL_CALENDAR_ID = 'uehara.h.y.s.k@gmail.com';
const MAX_ICS_BYTES = 2 * 1024 * 1024;
const CACHE_TTL_MS = 5 * 60 * 1000;
const FAILURE_CACHE_TTL_MS = 10 * 1000;
const UPSTREAM_TIMEOUT_MS = 12 * 1000;

interface CalendarCacheEntry {
  fetchedAt: number;
  ok: boolean;
  stale?: boolean;
  reason?: 'not_public' | 'network_error' | 'invalid_config';
  events: ParsedCalendarEvent[];
}

let calendarCache: CalendarCacheEntry | null = null;
let lastGoodCalendarCache: CalendarCacheEntry | null = null;

function isAllowedGoogleIcalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'calendar.google.com' &&
      parsed.pathname.startsWith('/calendar/ical/')
    );
  } catch {
    return false;
  }
}

async function fetchWithRetry(url: string, options: RequestInit, retries = 1): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (resp.ok || resp.status === 403 || resp.status === 404 || attempt === retries) {
        return resp;
      }
    } catch (err) {
      lastError = err;
      if (attempt === retries) throw err;
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw lastError instanceof Error ? lastError : new Error('Upstream fetch failed');
}

async function fetchSchoolCalendarEvents(forceRefresh = false): Promise<CalendarCacheEntry> {
  if (
    !forceRefresh &&
    calendarCache &&
    Date.now() - calendarCache.fetchedAt < (calendarCache.ok ? CACHE_TTL_MS : FAILURE_CACHE_TTL_MS)
  ) {
    return calendarCache;
  }

  const calendarId = (process.env.GOOGLE_CALENDAR_ID || DEFAULT_SCHOOL_CALENDAR_ID).trim();
  const customIcalUrl = (process.env.GOOGLE_CALENDAR_ICAL_URL || '').trim();
  const apiKey = (process.env.GOOGLE_CALENDAR_API_KEY || '').trim();

  if (customIcalUrl && isAllowedGoogleIcalUrl(customIcalUrl)) {
    try {
      const resp = await fetchWithRetry(customIcalUrl, {
        headers: { 'User-Agent': 'LeapestCalendarProxy/1.0' },
      });
      if (resp.ok) {
        const text = (await resp.text()).slice(0, MAX_ICS_BYTES);
        if (text.includes('BEGIN:VCALENDAR')) {
          const entry: CalendarCacheEntry = {
            fetchedAt: Date.now(),
            ok: true,
            events: parseIcsFeed(text),
          };
          calendarCache = entry;
          lastGoodCalendarCache = entry;
          return entry;
        }
      }
    } catch {
      // fall through
    }
  }

  if (apiKey) {
    try {
      const timeMin = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString();
      const timeMax = new Date(Date.now() + 180 * 24 * 3600 * 1000).toISOString();
      const apiUrl = new URL(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`
      );
      apiUrl.searchParams.set('key', apiKey);
      apiUrl.searchParams.set('singleEvents', 'true');
      apiUrl.searchParams.set('orderBy', 'startTime');
      apiUrl.searchParams.set('maxResults', '150');
      apiUrl.searchParams.set('timeMin', timeMin);
      apiUrl.searchParams.set('timeMax', timeMax);

      const resp = await fetchWithRetry(apiUrl.toString(), {});
      if (resp.ok) {
        const data = (await resp.json()) as {
          items?: Array<{
            id?: string;
            summary?: string;
            description?: string;
            location?: string;
            start?: { date?: string; dateTime?: string };
            end?: { date?: string; dateTime?: string };
          }>;
        };
        const events: ParsedCalendarEvent[] = (data.items || [])
          .filter(it => it.summary && (it.start?.date || it.start?.dateTime))
          .map((it, idx) => {
            const allDay = Boolean(it.start?.date && !it.start?.dateTime);
            const start = it.start?.date || it.start?.dateTime || '';
            const end = it.end?.date || it.end?.dateTime || start;
            const title = (it.summary || '').slice(0, 120);
            const description = (it.description || '').slice(0, 320);
            return {
              id: (it.id || `gcal-${idx}`).slice(0, 80),
              title,
              start,
              end,
              allDay,
              location: it.location ? it.location.slice(0, 120) : undefined,
              description: description || undefined,
              category: classifyCalendarEvent(title, description),
            };
          });
        const entry: CalendarCacheEntry = { fetchedAt: Date.now(), ok: true, events };
        calendarCache = entry;
        lastGoodCalendarCache = entry;
        return entry;
      }
    } catch {
      // fall through
    }
  }

  const normalizeCalId = (raw: string): string => {
    try {
      return decodeURIComponent(raw.trim());
    } catch {
      return raw.trim();
    }
  };
  const candidateIds = Array.from(
    new Set([normalizeCalId(calendarId), DEFAULT_SCHOOL_CALENDAR_ID].filter(Boolean))
  );

  let lastReason: 'not_public' | 'network_error' = 'network_error';
  for (const targetId of candidateIds) {
    const icsUrl = `https://calendar.google.com/calendar/ical/${encodeURIComponent(targetId)}/public/basic.ics`;
    try {
      const resp = await fetchWithRetry(icsUrl, {
        headers: { 'User-Agent': 'LeapestCalendarProxy/1.0' },
      });
      if (!resp.ok) {
        lastReason = resp.status === 403 || resp.status === 404 ? 'not_public' : 'network_error';
        continue;
      }
      const text = (await resp.text()).slice(0, MAX_ICS_BYTES);
      if (!text.includes('BEGIN:VCALENDAR')) {
        lastReason = 'not_public';
        continue;
      }
      const entry: CalendarCacheEntry = {
        fetchedAt: Date.now(),
        ok: true,
        events: parseIcsFeed(text),
      };
      calendarCache = entry;
      lastGoodCalendarCache = entry;
      return entry;
    } catch {
      lastReason = 'network_error';
    }
  }

  if (lastGoodCalendarCache) {
    return {
      ...lastGoodCalendarCache,
      stale: true,
      reason: lastReason,
    };
  }
  calendarCache = { fetchedAt: Date.now(), ok: false, reason: lastReason, events: [] };
  return calendarCache;
}

interface ServerlessReq {
  query?: Record<string, string | string[] | undefined>;
  url?: string;
}

interface ServerlessRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ServerlessRes;
  json: (body: unknown) => void;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  const queryRefresh = req.query?.refresh;
  let force = queryRefresh === '1' || (Array.isArray(queryRefresh) && queryRefresh[0] === '1');
  if (!force && typeof req.url === 'string') {
    try {
      const u = new URL(req.url, 'http://localhost');
      force = u.searchParams.get('refresh') === '1';
    } catch {
      // ignore invalid url
    }
  }

  const result = await fetchSchoolCalendarEvents(force);
  res.setHeader(
    'Cache-Control',
    result.ok && !result.stale && !force ? 'public, max-age=120, s-maxage=300' : 'no-store'
  );
  res.status(200).json({
    ok: result.ok,
    stale: Boolean(result.stale),
    reason: result.reason,
    updatedAt: result.fetchedAt,
    events: result.events,
  });
}
