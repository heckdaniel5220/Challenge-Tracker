import { describe, expect, it } from 'vitest';
import { buildReel, landingOffset, pickSide, pickTier, REEL_LENGTH, WIN_INDEX, cryptoRandom } from './caseRandom';

describe('case opening randomness', () => {
  it('side is decided by the rng', () => {
    expect(pickSide(() => 0.49)).toBe('LONG');
    expect(pickSide(() => 0.5)).toBe('SHORT');
  });
  it('crypto random is roughly 50/50 over 20 000 draws', () => {
    let long = 0;
    for (let i = 0; i < 20000; i++) if (pickSide() === 'LONG') long++;
    // 6 sigma band around 10 000 (sigma ≈ 70.7)
    expect(Math.abs(long - 10000)).toBeLessThan(425);
  });
  it('cryptoRandom stays in [0,1)', () => {
    for (let i = 0; i < 1000; i++) {
      const x = cryptoRandom();
      expect(x >= 0 && x < 1).toBe(true);
    }
  });
  it('tiers by threshold', () => {
    expect(pickTier(() => 0.01)).toBe('legendary');
    expect(pickTier(() => 0.05)).toBe('epic');
    expect(pickTier(() => 0.2)).toBe('rare');
    expect(pickTier(() => 0.9)).toBe('common');
  });
  it('reel shows the drawn result under the marker', () => {
    const reel = buildReel({ side: 'SHORT', tier: 'epic' });
    expect(reel.length).toBe(REEL_LENGTH);
    expect(reel[WIN_INDEX]).toEqual({ side: 'SHORT', tier: 'epic' });
  });
  it('landing offset stays inside the item', () => {
    expect(landingOffset(() => 0)).toBeCloseTo(0.12);
    expect(landingOffset(() => 0.999999)).toBeLessThan(0.89);
  });
});
