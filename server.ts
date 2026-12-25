import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  ParsedCalendarEvent,
  classifyCalendarEvent,
  parseIcsFeed,
} from './src/utils/icsParser.ts';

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
const FAILURE_CACHE_TTL_MS = 10 * 1000;
const UPSTREAM_TIMEOUT_MS = 12 * 1000;

type PublicCalendarEvent = ParsedCalendarEvent;

interface CalendarCacheEntry {
  fetchedAt: number;
  ok: boolean;
  stale?: boolean;
  reason?: 'not_public' | 'network_error' | 'invalid_config';
  events: PublicCalendarEvent[];
}

let calendarCache: CalendarCacheEntry | null = null;
let lastGoodCalendarCache: CalendarCacheEntry | null = null;

async function fetchWithRetry(
  url: string,
  options: RequestInit,
  retries = 1
): Promise<Response> {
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

  // Mode 1: Explicit server-side Google Calendar ICS URL (validated against calendar.google.com)
  if (customIcalUrl) {
    if (isAllowedGoogleIcalUrl(customIcalUrl)) {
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
        const entry: CalendarCacheEntry = { fetchedAt: Date.now(), ok: true, events };
        calendarCache = entry;
        lastGoodCalendarCache = entry;
        return entry;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/calendar/events', async (req, res) => {
    const force = req.query.refresh === '1';
    const result = await fetchSchoolCalendarEvents(force);
    res.setHeader(
      'Cache-Control',
      result.ok && !result.stale && !force ? 'public, max-age=120' : 'no-store'
    );
    res.json({
      ok: result.ok,
      stale: Boolean(result.stale),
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
