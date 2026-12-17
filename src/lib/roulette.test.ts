import { describe, expect, it } from 'vitest';
import { WHEEL, POCKETS, cryptoInt, pocketCall, pocketColor, spinPocket } from './roulette';

describe('roulette', () => {
  it('has 37 unique pockets 0..36', () => {
    expect(POCKETS).toBe(37);
    expect(new Set(WHEEL).size).toBe(37);
    expect(Math.max(...WHEEL)).toBe(36);
  });
  it('maps colours to calls: red short, black long, zero none', () => {
    expect(pocketColor(0)).toBe('green');
    expect(pocketCall(0)).toBe('NONE');
    expect(pocketCall(32)).toBe('SHORT');
    expect(pocketCall(15)).toBe('LONG');
    const calls = WHEEL.map(pocketCall);
    expect(calls.filter((c) => c === 'SHORT')).toHaveLength(18);
    expect(calls.filter((c) => c === 'LONG')).toHaveLength(18);
  });
  it('alternates red/black around the wheel', () => {
    for (let i = 1; i < WHEEL.length - 1; i++) expect(pocketColor(WHEEL[i])).not.toBe(pocketColor(WHEEL[i + 1]));
  });
  it('cryptoInt is uniform-ish over 37 pockets', () => {
    const n = 74000;
    const counts = new Array(37).fill(0);
    for (let i = 0; i < n; i++) counts[spinPocket()]++;
    const exp = n / 37;
    const sd = Math.sqrt(exp * (1 - 1 / 37));
    for (const c of counts) expect(Math.abs(c - exp)).toBeLessThan(6 * sd);
    expect(cryptoInt(1)).toBe(0);
  });
});
