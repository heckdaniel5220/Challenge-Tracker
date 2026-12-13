import { describe, expect, it } from 'vitest';
import { formatBerlin, tradingDay, tzOffsetMinutes, zonedToUtc } from './time';

describe('tradingDay (18:00–17:00 ET)', () => {
  it('assigns daytime trades to the same day', () => {
    // 2026-01-14 15:30 UTC = 10:30 EST
    expect(tradingDay('2026-01-14T15:30:00Z')).toBe('2026-01-14');
  });
  it('trades after 18:00 ET belong to the next day (winter, EST)', () => {
    // 23:05 UTC = 18:05 EST
    expect(tradingDay('2026-01-14T23:05:00Z')).toBe('2026-01-15');
    // 22:55 UTC = 17:55 EST → same day
    expect(tradingDay('2026-01-14T22:55:00Z')).toBe('2026-01-14');
  });
  it('trades after 18:00 ET belong to the next day (summer, EDT)', () => {
    // 22:05 UTC = 18:05 EDT
    expect(tradingDay('2026-07-14T22:05:00Z')).toBe('2026-07-15');
    expect(tradingDay('2026-07-14T21:55:00Z')).toBe('2026-07-14');
  });
  it('handles the US DST switch (2026-03-08) while EU is still on winter time', () => {
    // Tue 2026-03-17: US already EDT (UTC-4), Berlin still CET (UTC+1)
    expect(tradingDay('2026-03-17T22:15:00Z')).toBe('2026-03-18'); // 18:15 EDT
    expect(tradingDay('2026-03-17T21:59:00Z')).toBe('2026-03-17'); // 17:59 EDT
    expect(formatBerlin('2026-03-17T22:15:00Z')).toBe('17.03.2026 23:15');
    // same UTC time one week before switch: 17:15 EST → same day
    expect(tradingDay('2026-03-03T22:15:00Z')).toBe('2026-03-03');
  });
  it('handles the EU DST switch (2026-03-29) and the autumn gap (EU back 2026-10-25, US 2026-11-01)', () => {
    expect(formatBerlin('2026-03-30T13:30:00Z')).toBe('30.03.2026 15:30'); // CEST
    // Tue 2026-10-27: EU CET (UTC+1), US still EDT (UTC-4) → 18:00 ET = 23:00 Berlin
    expect(tradingDay('2026-10-27T22:00:00Z')).toBe('2026-10-28');
    expect(formatBerlin('2026-10-27T22:00:00Z')).toBe('27.10.2026 23:00');
    // Tue 2026-11-03: US EST → 22:00 UTC = 17:00 EST → same day
    expect(tradingDay('2026-11-03T22:00:00Z')).toBe('2026-11-03');
    expect(tradingDay('2026-11-03T23:00:00Z')).toBe('2026-11-04');
  });
  it('rolls weekend sessions to Monday', () => {
    // Sun 2026-01-18 23:30 UTC = 18:30 EST Sunday → Monday
    expect(tradingDay('2026-01-18T23:30:00Z')).toBe('2026-01-19');
    // Fri 2026-01-16 23:30 UTC = 18:30 EST Friday (closed, but defensive) → Monday
    expect(tradingDay('2026-01-16T23:30:00Z')).toBe('2026-01-19');
  });
});

describe('timezone helpers', () => {
  it('computes offsets', () => {
    expect(tzOffsetMinutes(new Date('2026-01-10T12:00:00Z'), 'America/New_York')).toBe(-300);
    expect(tzOffsetMinutes(new Date('2026-07-10T12:00:00Z'), 'America/New_York')).toBe(-240);
    expect(tzOffsetMinutes(new Date('2026-01-10T12:00:00Z'), 'Europe/Berlin')).toBe(60);
    expect(tzOffsetMinutes(new Date('2026-07-10T12:00:00Z'), 'Europe/Berlin')).toBe(120);
  });
  it('converts wall clock to UTC across DST', () => {
    expect(zonedToUtc(2026, 3, 9, 9, 30, 0, 'America/New_York').toISOString()).toBe('2026-03-09T13:30:00.000Z');
    expect(zonedToUtc(2026, 3, 6, 9, 30, 0, 'America/New_York').toISOString()).toBe('2026-03-06T14:30:00.000Z');
    expect(zonedToUtc(2026, 10, 26, 15, 30, 0, 'Europe/Berlin').toISOString()).toBe('2026-10-26T14:30:00.000Z');
  });
});
