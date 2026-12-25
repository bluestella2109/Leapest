import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load optional .env / .env.local without overriding existing platform Secrets
for (const envFile of ['.env', '.env.local']) {
  const fullPath = path.join(__dirname, envFile);
  if (!fs.existsSync(fullPath)) continue;
  try {
    const content = fs.readFileSync(fullPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      if (!key || process.env[key] !== undefined) continue;
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  } catch {
    // ignore unreadable optional env file
  }
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Server-side shared school calendar target (never exposed in API responses or frontend UI)
const DEFAULT_SCHOOL_CALENDAR_ID = 'uehara.h.y.s.k@gmail.com';
const MAX_ICS_BYTES = 2 * 1024 * 1024;
const CACHE_TTL_MS = 5 * 60 * 1000;

interface PublicCalendarEvent {
  id: string;
  title: string;
  start: string; // YYYY-MM-DD for all-day, ISO string otherwise
  end: string;
  allDay: boolean;
  location?: string;
  description?: string;
  category: 'test' | 'school';
}

interface CalendarCacheEntry {
  fetchedAt: number;
  ok: boolean;
  reason?: 'not_public' | 'network_error' | 'invalid_config';
  events: PublicCalendarEvent[];
}

let calendarCache: CalendarCacheEntry | null = null;

function classifyCalendarEvent(title: string, description: string): 'test' | 'school' {
  const combined = `${title} ${description}`;
  if (/テスト|試験|考査|模試|小テスト|英検|TOEIC|TOEFL|中間|期末|実力|exam|test|quiz/i.test(combined)) {
    return 'test';
  }
  return 'school';
}

function unescapeIcsText(raw: string): string {
  return raw
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateValue(rawVal: string, params: string): { iso: string; allDay: boolean; ms: number } | null {
  const val = rawVal.trim();
  const isDateOnly = /VALUE=DATE/i.test(params) || /^\d{8}$/.test(val);
  if (isDateOnly) {
    const m = val.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!m) return null;
    const dateStr = `${m[1]}-${m[2]}-${m[3]}`;
    const ms = Date.parse(`${dateStr}T00:00:00+09:00`);
    return { iso: dateStr, allDay: true, ms: Number.isFinite(ms) ? ms : 0 };
  }
  const m = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  const [, y, mo, d, hh, mm, ss, z] = m;
  if (z === 'Z') {
    const iso = `${y}-${mo}-${d}T${hh}:${mm}:${ss}Z`;
    const ms = Date.parse(iso);
    return { iso, allDay: false, ms: Number.isFinite(ms) ? ms : 0 };
  }
  // Treat TZID=Asia/Tokyo or floating times as JST (+09:00) for Japanese school schedules
  const tzMatch = params.match(/TZID=([^;:]+)/i);
  const offset = tzMatch && /UTC|GMT/i.test(tzMatch[1]) ? 'Z' : '+09:00';
  const iso = `${y}-${mo}-${d}T${hh}:${mm}:${ss}${offset}`;
  const ms = Date.parse(iso);
  return { iso: Number.isFinite(ms) ? new Date(ms).toISOString() : iso, allDay: false, ms: Number.isFinite(ms) ? ms : 0 };
}

function formatDateYmdJst(ms: number): string {
  const jst = new Date(ms + 9 * 3600 * 1000);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIcsFeed(icsText: string): PublicCalendarEvent[] {
  const unfolded = icsText.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
  const lines = unfolded.split('\n');
  const nowMs = Date.now();
  const minWindowMs = nowMs - 65 * 24 * 3600 * 1000;
  const maxWindowMs = nowMs + 190 * 24 * 3600 * 1000;

  const rawEvents: Array<{
    uid: string;
    summary: string;
    description: string;
    location: string;
    start: { iso: string; allDay: boolean; ms: number };
    end: { iso: string; allDay: boolean; ms: number };
    rrule: string;
  }> = [];

  let current: (typeof rawEvents)[number] | null = null;
  let seq = 0;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {
        uid: `ev-${++seq}`,
        summary: '',
        description: '',
        location: '',
        start: { iso: '', allDay: true, ms: 0 },
        end: { iso: '', allDay: true, ms: 0 },
        rrule: '',
      };
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current && current.summary && current.start.iso) {
        if (!current.end.iso) {
          current.end = {
            iso: current.start.iso,
            allDay: current.start.allDay,
            ms: current.start.ms + (current.start.allDay ? 24 * 3600 * 1000 : 3600 * 1000),
          };
        }
        rawEvents.push(current);
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const left = line.slice(0, colonIdx);
    const val = line.slice(colonIdx + 1);
    const semiIdx = left.indexOf(';');
    const propName = (semiIdx >= 0 ? left.slice(0, semiIdx) : left).toUpperCase();
    const params = semiIdx >= 0 ? left.slice(semiIdx + 1) : '';

    if (propName === 'UID' && val.trim()) {
      current.uid = val.trim().slice(0, 80);
    } else if (propName === 'SUMMARY') {
      current.summary = unescapeIcsText(val).slice(0, 120);
    } else if (propName === 'DESCRIPTION') {
      current.description = unescapeIcsText(val).slice(0, 320);
    } else if (propName === 'LOCATION') {
      current.location = unescapeIcsText(val).slice(0, 120);
    } else if (propName === 'DTSTART') {
      const parsed = parseIcsDateValue(val, params);
      if (parsed) current.start = parsed;
    } else if (propName === 'DTEND') {
      const parsed = parseIcsDateValue(val, params);
      if (parsed) current.end = parsed;
    } else if (propName === 'RRULE') {
      current.rrule = val.trim();
    }
  }

  const out: PublicCalendarEvent[] = [];
  const pushEvent = (
    id: string,
    ev: (typeof rawEvents)[number],
    startMs: number,
    durationMs: number
  ) => {
    if (startMs < minWindowMs || startMs > maxWindowMs) return;
    const startStr = ev.start.allDay ? formatDateYmdJst(startMs) : new Date(startMs).toISOString();
    const endMs = startMs + Math.max(0, durationMs);
    const endStr = ev.start.allDay ? formatDateYmdJst(endMs) : new Date(endMs).toISOString();
    out.push({
      id,
      title: ev.summary,
      start: startStr,
      end: endStr,
      allDay: ev.start.allDay,
      location: ev.location || undefined,
      description: ev.description || undefined,
      category: classifyCalendarEvent(ev.summary, ev.description),
    });
  };

  for (const ev of rawEvents) {
    if (out.length >= 250) break;
    const durationMs = Math.max(0, ev.end.ms - ev.start.ms);
    if (!ev.rrule) {
      pushEvent(ev.uid, ev, ev.start.ms, durationMs);
      continue;
    }
    const freqMatch = ev.rrule.match(/FREQ=(DAILY|WEEKLY|MONTHLY)/i);
    const intervalMatch = ev.rrule.match(/INTERVAL=(\d+)/i);
    const countMatch = ev.rrule.match(/COUNT=(\d+)/i);
    const untilMatch = ev.rrule.match(/UNTIL=([0-9TZ]+)/i);
    if (!freqMatch) {
      pushEvent(ev.uid, ev, ev.start.ms, durationMs);
      continue;
    }
    const freq = freqMatch[1].toUpperCase();
    const interval = Math.max(1, Math.min(12, Number(intervalMatch?.[1] ?? 1)));
    const maxCount = Math.min(60, Number(countMatch?.[1] ?? 40));
    const untilMs = untilMatch
      ? parseIcsDateValue(untilMatch[1], '')?.ms ?? maxWindowMs
      : maxWindowMs;

    let cursorMs = ev.start.ms;
    for (let k = 0; k < maxCount && out.length < 250; k++) {
      if (cursorMs > Math.min(maxWindowMs, untilMs)) break;
      pushEvent(`${ev.uid}-${k}`, ev, cursorMs, durationMs);
      if (freq === 'DAILY') {
        cursorMs += interval * 24 * 3600 * 1000;
      } else if (freq === 'WEEKLY') {
        cursorMs += interval * 7 * 24 * 3600 * 1000;
      } else {
        const dt = new Date(cursorMs);
        dt.setUTCMonth(dt.getUTCMonth() + interval);
        cursorMs = dt.getTime();
      }
    }
  }

  out.sort((a, b) => a.start.localeCompare(b.start));
  return out;
}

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

async function fetchSchoolCalendarEvents(forceRefresh = false): Promise<CalendarCacheEntry> {
  if (!forceRefresh && calendarCache && Date.now() - calendarCache.fetchedAt < CACHE_TTL_MS) {
    return calendarCache;
  }

  const calendarId = (process.env.GOOGLE_CALENDAR_ID || DEFAULT_SCHOOL_CALENDAR_ID).trim();
  const customIcalUrl = (process.env.GOOGLE_CALENDAR_ICAL_URL || '').trim();
  const apiKey = (process.env.GOOGLE_CALENDAR_API_KEY || '').trim();

  // Mode 1: Explicit server-side Google Calendar ICS URL (validated against calendar.google.com)
  if (customIcalUrl) {
    if (isAllowedGoogleIcalUrl(customIcalUrl)) {
      try {
        const resp = await fetch(customIcalUrl, {
          signal: AbortSignal.timeout(8000),
          headers: { 'User-Agent': 'LeapestCalendarProxy/1.0' },
        });
        if (resp.ok) {
          const text = (await resp.text()).slice(0, MAX_ICS_BYTES);
          if (text.includes('BEGIN:VCALENDAR')) {
            calendarCache = { fetchedAt: Date.now(), ok: true, events: parseIcsFeed(text) };
            return calendarCache;
          }
        }
        // Fall through cleanly to public ICS / API fallback if custom URL is invalid or revoked
      } catch {
        // Fall through cleanly to public ICS / API fallback
      }
    }
  }

  // Mode 2: Server-side Google Calendar API v3 key (optional)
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

      const resp = await fetch(apiUrl.toString(), { signal: AbortSignal.timeout(8000) });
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
        const events: PublicCalendarEvent[] = (data.items || [])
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
        calendarCache = { fetchedAt: Date.now(), ok: true, events };
        return calendarCache;
      }
      // Fall through cleanly to public ICS feed attempt
    } catch {
      // Fall through cleanly to public ICS feed attempt
    }
  }

  // Mode 3: Public Google Calendar ICS feed (deduplicated & safe against pre-encoded %40)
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
      const resp = await fetch(icsUrl, {
        signal: AbortSignal.timeout(8000),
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
      calendarCache = { fetchedAt: Date.now(), ok: true, events: parseIcsFeed(text) };
      return calendarCache;
    } catch {
      lastReason = 'network_error';
    }
  }
  calendarCache = { fetchedAt: Date.now(), ok: false, reason: lastReason, events: [] };
  return calendarCache;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/calendar/events', async (req, res) => {
    const force = req.query.refresh === '1';
    const result = await fetchSchoolCalendarEvents(force);
    res.setHeader('Cache-Control', 'public, max-age=120');
    res.json({
      ok: result.ok,
      reason: result.reason,
      updatedAt: result.fetchedAt,
      events: result.events,
    });
  });

  if (!IS_PROD) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          next();
          return;
        }
        const startMarker = 'const transport = normalizeModuleRunnerTransport(';
        const endMarker = 'let willUnload = false;';
        const sIdx = transformed.code.indexOf(startMarker);
        const eIdx = sIdx >= 0 ? transformed.code.indexOf(endMarker, sIdx) : -1;
        const safeCode =
          sIdx >= 0 && eIdx > sIdx
            ? `${transformed.code.slice(
                0,
                sIdx
              )}const transport = normalizeModuleRunnerTransport({\n  async connect() {},\n  async disconnect() {},\n  send() {},\n});\n${transformed.code.slice(eIdx)}`
            : transformed.code;
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(safeCode);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Leapest server listening on http://0.0.0.0:${PORT}`);
  });
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
