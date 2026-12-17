import { describe, expect, it } from 'vitest';
import { computeDeal, personMoney } from './deal';
import type { Account, CashFlow } from '../../db/types';

describe('computeDeal', () => {
  it('payout split, client receives payouts and pays costs → client owes my share', () => {
    const r = computeDeal({ myPct: 30, base: 'payouts', payoutsTo: 'client', costsPaidBy: 'client' }, 2000, 300, []);
    expect(r.myShare).toBe(600);
    expect(r.clientShare).toBe(1400);
    expect(r.balance).toBe(600);
  });
  it('payout split, I pay costs → my costs are mine, balance still my share', () => {
    const r = computeDeal({ myPct: 30, base: 'payouts', payoutsTo: 'client', costsPaidBy: 'me' }, 2000, 300, []);
    expect(r.myTarget).toBe(300); // 600 share − 300 costs
    expect(r.myCash).toBe(-300);
    expect(r.balance).toBe(600);
  });
  it('profit split, I pay costs, client gets payouts', () => {
    const r = computeDeal({ myPct: 50, base: 'profit', payoutsTo: 'client', costsPaidBy: 'me' }, 1000, 200, [{ amount: 100, direction: 'fromClient' }]);
    expect(r.base).toBe(800);
    expect(r.myTarget).toBe(400);
    // I hold −200, should have 400 → client owes 600, minus 100 settled
    expect(r.balance).toBe(500);
  });
  it('payouts go to me → I owe the client his share', () => {
    const r = computeDeal({ myPct: 20, base: 'payouts', payoutsTo: 'me', costsPaidBy: 'client' }, 1000, 150, [{ amount: 300, direction: 'toClient' }]);
    expect(r.balance).toBe(-500); // owe 800, paid 300
  });
  it('profit split with loss shares the costs', () => {
    const r = computeDeal({ myPct: 50, base: 'profit', payoutsTo: 'client', costsPaidBy: 'me' }, 0, 100, []);
    expect(r.balance).toBe(50);
  });
});

describe('personMoney', () => {
  it('sums payouts and net costs of the person accounts', () => {
    const acc = (id: string, personId: string) => ({ id, personId }) as Account;
    const cf = (accountId: string, type: CashFlow['type'], amount: number) => ({ accountId, type, amount }) as CashFlow;
    expect(personMoney('p', [acc('a', 'p'), acc('b', 'q')], [cf('a', 'Payout', 1000), cf('a', 'Eval-Kauf', 100), cf('a', 'Refund', 20), cf('b', 'Payout', 999)])).toEqual({ payouts: 1000, costs: 80 });
  });
});
