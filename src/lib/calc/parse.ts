import { zonedToUtc } from './time';

/** Parse money/number strings: "$1,234.50", "$(12.50)", "(12.50)", "-12.5", "1.234,50", "12,5" */
export function parseNumber(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s.replace(/[$€\s]/g, ''))) neg = true;
  s = s.replace(/[()$€\s]|USD|EUR/g, '');
  if (s.startsWith('-')) {
    neg = !neg;
    s = s.slice(1);
  }
  if (s.endsWith('-')) {
    neg = !neg;
    s = s.slice(0, -1);
  }
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma > -1) {
    // "1,234" (thousands) vs "12,5" (decimal)
    const decimals = s.length - lastComma - 1;
    if (decimals === 3 && s.indexOf(',') === lastComma && s.length > 4) s = s.replace(',', '');
    else s = s.replace(/,/g, '.');
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

/**
 * Parse a date-time string into an UTC ISO string. If the string carries an offset / Z it is honoured,
 * otherwise it is interpreted as wall-clock time in `tz`.
 * Supported: ISO (2026-03-09T14:30:00[.sss][Z|+01:00]), "2026-03-09 14:30:00", "03/09/2026 14:30:05",
 * "3/9/2026 2:30:05 PM", "09.03.2026 14:30:05", unix seconds/millis.
 */
export function parseDateTime(v: unknown, tz: string, dateOrder: 'MDY' | 'DMY' = 'MDY'): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  if (/^\d{10}(\d{3})?$/.test(s)) {
    const n = Number(s);
    return new Date(s.length === 10 ? n * 1000 : n).toISOString();
  }
  // ISO with offset
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const norm = s.replace(' ', 'T').replace(/\s+/g, '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
    const d = new Date(norm);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  let y: number, mo: number, d: number;
  let rest = '';
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](.*))?$/);
  if (m) {
    y = +m[1];
    mo = +m[2];
    d = +m[3];
    rest = m[4] ?? '';
  } else if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})(?:\s+(.*))?$/))) {
    d = +m[1];
    mo = +m[2];
    y = +m[3];
    rest = m[4] ?? '';
  } else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(.*))?$/))) {
    if (dateOrder === 'MDY') {
      mo = +m[1];
      d = +m[2];
    } else {
      d = +m[1];
      mo = +m[2];
    }
    y = +m[3];
    rest = m[4] ?? '';
  } else {
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : new Date(t).toISOString();
  }
  if (y < 100) y += 2000;
  let h = 0,
    mi = 0,
    sec = 0,
    ms = 0;
  rest = rest.trim();
  // strip trailing tz abbreviations like "CST", "ET"
  rest = rest.replace(/\s+(?!AM$|PM$)[A-Z]{2,4}$/i, '');
  const t = rest.match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*(AM|PM)?$/i);
  if (rest && !t) return null;
  if (t) {
    h = +t[1];
    mi = +t[2];
    sec = +(t[3] ?? 0);
    ms = t[4] ? Math.round(Number('0.' + t[4]) * 1000) : 0;
    const ap = t[5]?.toUpperCase();
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const date = zonedToUtc(y, mo, d, h, mi, sec, tz);
  return new Date(date.getTime() + ms).toISOString();
}
