import { describe, expect, it } from 'vitest';
import { consistency } from './consistency';

describe('consistency', () => {
  it('passes when largest day ≤ limit', () => {
    const r = consistency([500, 400, 300, -200, 600], 40);
    expect(r.totalProfit).toBe(1600);
    expect(r.largestDay).toBe(600);
    expect(r.ratio).toBeCloseTo(0.375);
    expect(r.ok).toBe(true);
    expect(r.profitNeeded).toBe(0);
  });
  it('computes profit needed when violated', () => {
    const r = consistency([1500, 200, 300], 30);
    // total 2000, largest 1500 → required 5000 → need 3000
    expect(r.ok).toBe(false);
    expect(r.ratio).toBeCloseTo(0.75);
    expect(r.profitNeeded).toBe(3000);
  });
  it('treats no rule as ok', () => {
    expect(consistency([1000], null).ok).toBe(true);
  });
  it('negative total is not ok if there is a winning day', () => {
    const r = consistency([500, -800], 50);
    expect(r.ratio).toBeNull();
    expect(r.ok).toBe(false);
    expect(r.profitNeeded).toBe(1300);
  });
});
