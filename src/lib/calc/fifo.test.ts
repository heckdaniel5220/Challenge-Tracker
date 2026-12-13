import { describe, expect, it } from 'vitest';
import { matchFillsFifo, type Fill } from './fifo';

const f = (time: string, side: 'Buy' | 'Sell', qty: number, price: number, extra: Partial<Fill> = {}): Fill => ({
  account: 'A',
  contract: 'MNQZ26',
  time: `2026-11-10T14:${time}Z`,
  side,
  qty,
  price,
  ...extra
});

describe('matchFillsFifo', () => {
  it('simple round trip', () => {
    const { trades, open } = matchFillsFifo([f('00:00', 'Buy', 2, 100), f('01:00', 'Sell', 2, 105)]);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({ direction: 'Long', contracts: 2, entryPrice: 100, exitPrice: 105, pointContracts: 10 });
    expect(open).toHaveLength(0);
  });
  it('partial fills and scale in/out', () => {
    const { trades } = matchFillsFifo([
      f('00:00', 'Buy', 1, 100, { commission: 0.5 }),
      f('00:01', 'Buy', 1, 101, { commission: 0.5 }),
      f('00:30', 'Buy', 2, 102, { commission: 1 }),
      f('01:00', 'Sell', 3, 104, { commission: 1.5 }),
      f('02:00', 'Sell', 1, 99, { commission: 0.5 })
    ]);
    expect(trades).toHaveLength(1);
    const t = trades[0];
    expect(t.contracts).toBe(4);
    expect(t.maxPosition).toBe(4);
    expect(t.entryPrice).toBeCloseTo(101.25);
    expect(t.exitPrice).toBeCloseTo((3 * 104 + 99) / 4);
    // FIFO: 1@100→104 (+4), 1@101→104 (+3), 1@102→104 (+2), 1@102→99 (−3) = 6
    expect(t.pointContracts).toBeCloseTo(6);
    expect(t.matches.map((m) => [m.entryPrice, m.exitPrice, m.qty])).toEqual([
      [100, 104, 1],
      [101, 104, 1],
      [102, 104, 1],
      [102, 99, 1]
    ]);
    expect(t.commission).toBe(4);
    expect(t.entryTime).toBe('2026-11-10T14:00:00Z');
    expect(t.exitTime).toBe('2026-11-10T14:02:00Z');
  });
  it('short trades', () => {
    const { trades } = matchFillsFifo([f('00:00', 'Sell', 1, 200), f('00:10', 'Sell', 1, 202), f('00:20', 'Buy', 2, 199)]);
    expect(trades[0].direction).toBe('Short');
    expect(trades[0].pointContracts).toBeCloseTo(1 + 3);
  });
  it('reversal splits the fill', () => {
    const { trades, open } = matchFillsFifo([f('00:00', 'Buy', 1, 100), f('00:10', 'Sell', 3, 105), f('00:20', 'Buy', 2, 103)]);
    expect(trades).toHaveLength(2);
    expect(trades[0]).toMatchObject({ direction: 'Long', contracts: 1, pointContracts: 5 });
    expect(trades[1]).toMatchObject({ direction: 'Short', contracts: 2, entryPrice: 105, exitPrice: 103, pointContracts: 4 });
    expect(open).toHaveLength(0);
  });
  it('separates accounts/contracts and reports open positions', () => {
    const { trades, open } = matchFillsFifo([
      f('00:00', 'Buy', 1, 100),
      f('00:00', 'Buy', 1, 100, { account: 'B' }),
      f('00:05', 'Sell', 1, 101),
      f('00:06', 'Sell', 1, 50, { contract: 'ESZ26' })
    ]);
    expect(trades).toHaveLength(1);
    expect(open).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ account: 'B', qty: 1, direction: 'Long' }),
        expect.objectContaining({ contract: 'ESZ26', qty: 1, direction: 'Short' })
      ])
    );
  });
  it('sorts unsorted fills by time', () => {
    const { trades } = matchFillsFifo([f('01:00', 'Sell', 1, 110), f('00:00', 'Buy', 1, 100)]);
    expect(trades[0].pointContracts).toBe(10);
  });
});
