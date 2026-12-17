import { describe, expect, it } from 'vitest';
import { assignHedgeTrades, hedgeResults, NO_HEDGE } from './hedgeLink';
import { DEFAULT_INSTRUMENTS } from './instruments';
import type { Account, Trade } from '../../db/types';

const acc = (id: string, p: Partial<Account> = {}) => ({ id, purchaseDate: '2026-11-01', type: 'Eval', ...p }) as Account;
let n = 0;
const tr = (accountId: string, direction: 'Long' | 'Short', entry: string, netPnl: number, root = 'NQ', p: Partial<Trade> = {}) =>
  ({ id: `t${++n}`, accountId, direction, entryTime: `2026-11-10T${entry}:00.000Z`, sessionDate: '2026-11-10', rootSymbol: root, netPnl, ...p }) as Trade;

describe('hedge per challenge', () => {
  it('only counter-trades on the hedge account count, normal trades there do not', () => {
    const A = acc('A', { hedgeAccountId: 'H' });
    const r = hedgeResults([A, acc('H', { type: 'Own' })], [tr('A', 'Long', '14:00', -2000), tr('H', 'Short', '14:01', 1900, 'MNQ'), tr('H', 'Long', '16:00', -50)], [], DEFAULT_INSTRUMENTS).get('A')!;
    expect(r.mode).toBe('matched');
    expect(r.total).toBe(1900);
  });
  it('shared hedge account: matched by opposite direction, family and time; closest wins', () => {
    const A = acc('A', { hedgeAccountId: 'H' });
    const B = acc('B', { hedgeAccountId: 'H' });
    const trades = [
      tr('A', 'Long', '14:00', -500, 'NQ'),
      tr('B', 'Long', '14:03', 300, 'MNQ'),
      tr('H', 'Short', '14:02', 480, 'MNQ'), // closer to B (1 min) than A (2 min)
      tr('H', 'Short', '14:00', 490, 'ES'), // wrong family
      tr('H', 'Long', '14:00', 10, 'NQ'), // same direction
      tr('H', 'Short', '15:00', 99, 'NQ') // too late
    ];
    const m = assignHedgeTrades([A, B], trades, DEFAULT_INSTRUMENTS);
    expect(m.get('A')).toBeUndefined();
    expect(m.get('B')!.map((t) => t.netPnl)).toEqual([480]);
  });
  it('explicit assignment and exclusion win over automatic', () => {
    const A = acc('A', { hedgeAccountId: 'H' });
    const C = acc('C');
    const m = assignHedgeTrades([A, C], [tr('H', 'Short', '14:00', 100, 'NQ', { hedgeForAccountId: NO_HEDGE }), tr('X', 'Short', '14:00', 70, 'NQ', { hedgeForAccountId: 'C' })], DEFAULT_INSTRUMENTS);
    expect(m.get('A')).toBeUndefined();
    expect(m.get('C')!.map((t) => t.netPnl)).toEqual([70]);
  });
  it('adds manual entries', () => {
    const r = hedgeResults([acc('A')], [], [{ id: 'e', accountId: 'A', date: '2026-11-10', amount: -120.5 }, { id: 'f', accountId: 'A', date: '2026-11-11', amount: 300 }], DEFAULT_INSTRUMENTS).get('A')!;
    expect(r).toMatchObject({ manual: 179.5, total: 179.5, mode: 'manual' });
  });
});
