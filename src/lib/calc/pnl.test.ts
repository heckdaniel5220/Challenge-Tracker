import { describe, expect, it } from 'vitest';
import { calcTrade, grossPnl, roundTurnCommission } from './pnl';
import { DEFAULT_INSTRUMENTS } from './instruments';

const inst = (r: string) => DEFAULT_INSTRUMENTS.find((i) => i.root === r)!;

describe('grossPnl per contract', () => {
  it.each([
    ['NQ', 'Long', 20000, 20010, 1, 200],
    ['MNQ', 'Long', 20000, 20010, 3, 60],
    ['ES', 'Short', 5000, 4995.25, 2, 475],
    ['MES', 'Short', 5000, 5002, 1, -10],
    ['YM', 'Long', 40000, 40050, 1, 250],
    ['MYM', 'Long', 40000, 40050, 2, 50],
    ['RTY', 'Long', 2000, 2001.5, 1, 75],
    ['M2K', 'Short', 2000, 2001.5, 1, -7.5],
    ['CL', 'Long', 70, 70.25, 1, 250],
    ['MCL', 'Short', 70, 69.5, 2, 100],
    ['GC', 'Long', 2400, 2401.3, 1, 130],
    ['MGC', 'Long', 2400, 2399, 5, -50]
  ] as const)('%s %s %s→%s ×%s = %s', (root, dir, e, x, c, exp) => {
    expect(grossPnl(e, x, inst(root).pointValue, c, dir)).toBeCloseTo(exp, 2);
  });
});

describe('calcTrade', () => {
  it('computes ticks, points and net', () => {
    const r = calcTrade({ direction: 'Long', contracts: 2, entryPrice: 20000, exitPrice: 20005.5, commission: 2.8, fees: 0 }, inst('MNQ'));
    expect(r.points).toBe(5.5);
    expect(r.ticks).toBe(22);
    expect(r.grossPnl).toBe(22);
    expect(r.netPnl).toBe(19.2);
    expect(r.flagged).toBe(false);
  });
  it('prefers imported gross and flags > $1 deviation', () => {
    const ok = calcTrade({ direction: 'Short', contracts: 1, entryPrice: 5000, exitPrice: 4999, importedGross: 50.5 }, inst('ES'));
    expect(ok.grossPnl).toBe(50.5);
    expect(ok.flagged).toBe(false);
    const bad = calcTrade({ direction: 'Short', contracts: 1, entryPrice: 5000, exitPrice: 4999, importedGross: 55 }, inst('ES'));
    expect(bad.grossPnl).toBe(55);
    expect(bad.calcGrossPnl).toBe(50);
    expect(bad.flagged).toBe(true);
  });
  it('round turn commission', () => {
    expect(roundTurnCommission(0.62, 5)).toBe(6.2);
  });
});
