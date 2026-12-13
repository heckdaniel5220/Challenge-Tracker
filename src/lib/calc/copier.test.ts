import { describe, expect, it } from 'vitest';
import { clusterDeviations, detectCopierClusters, type CopierTradeLike } from './copier';

const t = (id: string, acc: string, sec: number, entry = 100, exit = 110, pnl = 20, dir: 'Long' | 'Short' = 'Long', root = 'MNQ'): CopierTradeLike => ({
  id,
  accountId: acc,
  rootSymbol: root,
  direction: dir,
  contracts: 1,
  entryTime: new Date(Date.UTC(2026, 10, 10, 14, 30, sec)).toISOString(),
  exitTime: new Date(Date.UTC(2026, 10, 10, 14, 40, sec)).toISOString(),
  entryPrice: entry,
  exitPrice: exit,
  netPnl: pnl
});

describe('detectCopierClusters', () => {
  it('groups same contract/direction within ±3s on different accounts', () => {
    const c = detectCopierClusters([t('1', 'A', 0), t('2', 'B', 1), t('3', 'C', 3), t('4', 'D', 10), t('5', 'B', 2, 100, 110, 20, 'Short'), t('6', 'E', 1, 100, 110, 20, 'Long', 'ES')]);
    expect(c).toHaveLength(1);
    expect(c[0].tradeIds.sort()).toEqual(['1', '2', '3']);
  });
  it('requires at least two accounts', () => {
    expect(detectCopierClusters([t('1', 'A', 0), t('2', 'A', 1)])).toHaveLength(0);
  });
});

describe('clusterDeviations', () => {
  it('computes slippage vs leader and missing accounts', () => {
    const d = clusterDeviations([t('1', 'A', 0, 100, 110, 20), t('2', 'B', 1, 100.5, 109.75, 18.5)], ['A', 'B', 'C'], 'A');
    const b = d.find((x) => x.accountId === 'B')!;
    expect(b.entrySlippagePts).toBe(0.5);
    expect(b.exitSlippagePts).toBe(0.25);
    expect(b.pnlDiff).toBe(-1.5);
    expect(d.find((x) => x.accountId === 'C')!.missing).toBe(true);
  });
});
