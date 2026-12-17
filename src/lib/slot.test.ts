import { describe, expect, it } from 'vitest';
import { buildStrip, spinSlot } from './slot';

describe('slot', () => {
  it('hit shows three identical entry symbols', () => {
    const o = spinSlot(8, () => 0);
    expect(o.hit).toBe(true);
    expect(o.side).toBe('LONG');
    expect(o.reels).toEqual(['LONG', 'LONG', 'LONG']);
    const s = spinSlot(8, (n) => (n === 2 ? 1 : 0));
    expect(s.reels).toEqual(['SHORT', 'SHORT', 'SHORT']);
  });
  it('miss never shows three identical symbols', () => {
    for (let i = 0; i < 5000; i++) {
      const o = spinSlot(8, () => 1);
      expect(o.hit).toBe(false);
      expect(o.reels[0] === o.reels[1] && o.reels[1] === o.reels[2]).toBe(false);
    }
  });
  it('hit rate is about 1/odds with crypto rng', () => {
    const n = 40000;
    let hits = 0;
    let long = 0;
    for (let i = 0; i < n; i++) {
      const o = spinSlot(8);
      if (o.hit) {
        hits++;
        if (o.side === 'LONG') long++;
      }
    }
    const exp = n / 8;
    expect(Math.abs(hits - exp)).toBeLessThan(6 * Math.sqrt(exp * (7 / 8)));
    expect(Math.abs(long - hits / 2)).toBeLessThan(6 * Math.sqrt(hits / 4));
  });
  it('strip keeps previous symbols on top and target at len-2', () => {
    const s = buildStrip(['gem', 'LONG', 'flame'], 'SHORT', 30);
    expect(s).toHaveLength(30);
    expect(s.slice(0, 3)).toEqual(['gem', 'LONG', 'flame']);
    expect(s[28]).toBe('SHORT');
  });
});
