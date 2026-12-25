export interface ParsedCalendarEvent {
  id: string;
  title: string;
  start: string; // YYYY-MM-DD for all-day, ISO string otherwise
  end: string;
  allDay: boolean;
  location?: string;
  description?: string;
  category: 'test' | 'school';
}

export function classifyCalendarEvent(title: string, description: string): 'test' | 'school' {
  const combined = `${title} ${description}`;
  if (
    /テスト|試験|考査|模試|小テスト|英単テ|単語テ|単テ|英検|TOEIC|TOEFL|中間|期末|実力|exam|test|quiz/i.test(
      combined
    )
  ) {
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

function parseIcsDateValue(
  rawVal: string,
  params: string
): { iso: string; allDay: boolean; ms: number } | null {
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
  return {
    iso: Number.isFinite(ms) ? new Date(ms).toISOString() : iso,
    allDay: false,
    ms: Number.isFinite(ms) ? ms : 0,
  };
}

function formatDateYmdJst(ms: number): string {
  const jst = new Date(ms + 9 * 3600 * 1000);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIcsFeed(icsText: string, options?: { nowMs?: number }): ParsedCalendarEvent[] {
  const unfolded = icsText.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
  const lines = unfolded.split('\n');
  const nowMs = options?.nowMs ?? Date.now();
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

  const out: ParsedCalendarEvent[] = [];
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
