import { describe, expect, it } from 'vitest';
import { hedgeExpectedValue, normalizedContracts, suggestHedges, summarizeHedge, type HedgeTradeLike } from './hedge';
import { DEFAULT_INSTRUMENTS as I } from './instruments';

const inst = (r: string) => I.find((i) => i.root === r)!;
const t = (id: string, accountId: string, root: string, direction: 'Long' | 'Short', contracts: number, sec: number, netPnl = 0): HedgeTradeLike => ({
  id,
  accountId,
  rootSymbol: root,
  direction,
  contracts,
  entryTime: new Date(Date.UTC(2026, 10, 10, 14, 30, sec)).toISOString(),
  netPnl,
  commission: 1,
  fees: 0.5
});

describe('hedge normalization', () => {
  it('1 NQ = 10 MNQ, 1 ES = 10 MES, 1 RTY = 10 M2K, 1 YM = 10 MYM', () => {
    expect(normalizedContracts(1, inst('NQ'), I)).toBe(10);
    expect(normalizedContracts(10, inst('MNQ'), I)).toBe(10);
    expect(normalizedContracts(2, inst('ES'), I)).toBe(20);
    expect(normalizedContracts(1, inst('RTY'), I)).toBe(10);
    expect(normalizedContracts(1, inst('YM'), I)).toBe(10);
    expect(normalizedContracts(1, inst('GC'), I)).toBe(10);
  });
});

describe('suggestHedges', () => {
  it('pairs mini/micro opposite directions within 2 minutes on different accounts', () => {
    const trades = [
      t('1', 'A', 'NQ', 'Long', 1, 0),
      t('2', 'B', 'MNQ', 'Short', 10, 45),
      t('3', 'C', 'ES', 'Short', 1, 0),
      t('4', 'A', 'MNQ', 'Short', 1, 10), // same account → not a hedge
      t('5', 'D', 'MES', 'Long', 5, 200) // too far apart
    ];
    const s = suggestHedges(trades, I);
    expect(s).toHaveLength(1);
    expect(s[0].tradeIds.sort()).toEqual(['1', '2']);
    expect(s[0].family).toBe('NQ');
  });
});

describe('summarizeHedge', () => {
  it('computes net, sides, exposure and allocated costs', () => {
    const s = summarizeHedge([t('1', 'A', 'NQ', 'Long', 1, 0, 1000), t('2', 'B', 'MNQ', 'Short', 10, 5, -1030)], I, { A: 50, B: 40, Z: 999 });
    expect(s.netPnl).toBe(-30);
    expect(s.longMicro).toBe(10);
    expect(s.shortMicro).toBe(10);
    expect(s.netDollarPerPoint).toBe(0);
    expect(s.tradingFees).toBe(3);
    expect(s.allocatedAccountCosts).toBe(90);
    expect(s.result).toBe(-120);
    expect(s.sides).toHaveLength(2);
  });
  it('expected value', () => {
    expect(hedgeExpectedValue([100, -50, 250])).toEqual({ count: 3, ev: 100, total: 300 });
    expect(hedgeExpectedValue([])).toEqual({ count: 0, ev: 0, total: 0 });
  });
});
