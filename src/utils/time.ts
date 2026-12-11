/**
 * Timezone and formatting utilities for IST (Asia/Kolkata, UTC+05:30).
 */

export const OFFICE_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns the current date (YYYY-MM-DD) and time (HH:mm) in IST (Asia/Kolkata).
 */
export function getNowInIST(): { date: string; time: string; minutes: number } {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: OFFICE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';

  const year = get('year');
  const month = get('month');
  const day = get('day');
  let hour = get('hour');
  if (hour === '24') hour = '00';
  const minute = get('minute');

  const date = `${year}-${month}-${day}`;
  const time = `${hour}:${minute}`;
  const minutes = parseInt(hour, 10) * 60 + parseInt(minute, 10);

  return { date, time, minutes };
}

/**
 * Converts HH:mm to total minutes since midnight (0..1440).
 */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/**
 * Converts total minutes (0..1440) to HH:mm.
 */
export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)));
  if (clamped === 1440) return '24:00';
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Adds `days` to a YYYY-MM-DD date string and returns YYYY-MM-DD.
 */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats YYYY-MM-DD into a readable label, e.g., "Fri, 11 Dec 2026".
 */
export function formatDateDisplay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

/**
 * Formats a UTC Unix ms timestamp as a readable date in IST (Asia/Kolkata).
 */
export function formatDateDisplayFromMs(ms: number): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: OFFICE_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

/**
 * Formats a UTC Unix ms timestamp as HH:mm in IST (Asia/Kolkata).
 */
export function formatTimeInIST(ms: number): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: OFFICE_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const formatted = formatter.format(new Date(ms));
  return formatted === '24:00' ? '00:00' : formatted;
}

/**
 * Converts an IST calendar date (YYYY-MM-DD) and time (HH:mm) to an ISO-8601 string with +05:30 offset.
 */
export function istDateTimeToIso(dateStr: string, timeStr: string): string {
  if (timeStr === '24:00') {
    const nextDate = addDays(dateStr, 1);
    return `${nextDate}T00:00:00+05:30`;
  }
  return `${dateStr}T${timeStr}:00+05:30`;
}

/**
 * Returns UTC millisecond bounds [startMs, endMs) for a YYYY-MM-DD calendar date in IST.
 */
export function getIstDayBoundsMs(dateStr: string): { startMs: number; endMs: number } {
  const startMs = Date.parse(`${dateStr}T00:00:00.000+05:30`);
  return {
    startMs,
    endMs: startMs + 24 * 60 * 60 * 1000,
  };
}

/**
 * Formats duration in minutes to a concise human-readable string (e.g. "1 hr 30 mins").
 */
export function formatDuration(minutes: number): string {
  if (minutes <= 0) return '0 mins';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (hrs > 0) parts.push(`${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`);
  if (mins > 0) parts.push(`${mins} ${mins === 1 ? 'min' : 'mins'}`);
  return parts.join(' ');
}

/**
 * Checks if a date+time (in IST) is strictly in the past relative to now in IST.
 */
export function isPastDateTime(dateStr: string, timeStr: string): boolean {
  const now = getNowInIST();
  if (dateStr < now.date) return true;
  if (dateStr > now.date) return false;
  return timeToMinutes(timeStr) <= now.minutes;
}
