export const TZ_ET = 'America/New_York';
export const TZ_DISPLAY = 'Europe/Berlin';

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0 = Sunday
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short'
    });
    fmtCache.set(tz, f);
  }
  return f;
}

const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function zonedParts(date: Date | string | number, tz: string): ZonedParts {
  const d = date instanceof Date ? date : new Date(date);
  const parts = fmt(tz).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '0';
  let hour = Number(get('hour'));
  if (hour === 24) hour = 0;
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour,
    minute: Number(get('minute')),
    second: Number(get('second')),
    weekday: WD[get('weekday')] ?? 0
  };
}

/** Offset of tz vs UTC in minutes at the given instant (e.g. +60 for CET, -300 for EST). */
export function tzOffsetMinutes(date: Date, tz: string): number {
  const p = zonedParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const t = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUtc - t) / 60000);
}

/** Convert a wall-clock time in `tz` to a UTC Date. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, second: number, tz: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  const off1 = tzOffsetMinutes(new Date(guess), tz);
  let t = guess - off1 * 60000;
  const off2 = tzOffsetMinutes(new Date(t), tz);
  if (off2 !== off1) t = guess - off2 * 60000;
  return new Date(t);
}

export function ymd(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

export function weekdayOf(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * CME trading day: session runs 18:00 ET (previous calendar day) to 17:00 ET.
 * A trade at or after 18:00 ET belongs to the next trading day. Weekend days roll forward to Monday
 * (Sunday evening session = Monday trading day).
 */
export function tradingDay(utc: Date | string | number): string {
  const p = zonedParts(utc, TZ_ET);
  let day = ymd(p.year, p.month, p.day);
  if (p.hour >= 18) day = addDays(day, 1);
  const wd = weekdayOf(day);
  if (wd === 6) day = addDays(day, 2);
  else if (wd === 0) day = addDays(day, 1);
  return day;
}

export function monthOf(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function daysBetween(a: string, b: string): number {
  const ta = Date.parse(a + 'T00:00:00Z');
  const tb = Date.parse(b + 'T00:00:00Z');
  return Math.round((tb - ta) / 86400000);
}

export function todayBerlin(now: Date = new Date()): string {
  const p = zonedParts(now, TZ_DISPLAY);
  return ymd(p.year, p.month, p.day);
}

/** Hour of day (0-23) in Berlin for an UTC timestamp. */
export function berlinHour(utc: string): number {
  return zonedParts(utc, TZ_DISPLAY).hour;
}

export function formatBerlin(utc: string | null | undefined, withSeconds = false): string {
  if (!utc) return '';
  const p = zonedParts(utc, TZ_DISPLAY);
  const base = `${String(p.day).padStart(2, '0')}.${String(p.month).padStart(2, '0')}.${p.year} ${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
  return withSeconds ? `${base}:${String(p.second).padStart(2, '0')}` : base;
}

export function formatDateDe(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

/** Value for <input type="datetime-local"> in Berlin time. */
export function utcToBerlinInput(utc: string): string {
  const p = zonedParts(utc, TZ_DISPLAY);
  return `${ymd(p.year, p.month, p.day)}T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}:${String(p.second).padStart(2, '0')}`;
}

export function berlinInputToUtc(local: string, tz = TZ_DISPLAY): string {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) throw new Error('Ungültige Zeit: ' + local);
  return zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0), tz).toISOString();
}
