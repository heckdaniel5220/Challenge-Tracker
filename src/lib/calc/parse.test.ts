import { describe, expect, it } from 'vitest';
import { parseDateTime, parseNumber } from './parse';

describe('parseNumber', () => {
  it.each([
    ['$1,234.50', 1234.5],
    ['$(12.50)', -12.5],
    ['(12.50)', -12.5],
    ['-12.5', -12.5],
    ['1.234,50', 1234.5],
    ['12,5', 12.5],
    ['1,234', 1234],
    ['$0.00', 0],
    ['', null],
    ['abc', null]
  ])('%s → %s', (s, v) => expect(parseNumber(s)).toBe(v));
});

describe('parseDateTime', () => {
  it('honours explicit offsets', () => {
    expect(parseDateTime('2026-03-09T14:31:05.123+00:00', 'Europe/Berlin')).toBe('2026-03-09T14:31:05.123Z');
    expect(parseDateTime('2026-03-09 14:31:05Z', 'Europe/Berlin')).toBe('2026-03-09T14:31:05.000Z');
  });
  it('interprets naive times in the given timezone', () => {
    expect(parseDateTime('03/09/2026 09:30:00', 'America/New_York')).toBe('2026-03-09T13:30:00.000Z');
    expect(parseDateTime('3/9/2026 2:30:05 PM', 'America/New_York')).toBe('2026-03-09T18:30:05.000Z');
    expect(parseDateTime('09.03.2026 15:30:00', 'Europe/Berlin')).toBe('2026-03-09T14:30:00.000Z');
    expect(parseDateTime('2026-03-09 14:30:00 CST', 'America/Chicago')).toBe('2026-03-09T19:30:00.000Z');
  });
});
