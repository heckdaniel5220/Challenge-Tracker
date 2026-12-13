import { describe, expect, it } from 'vitest';
import type { Account, CashFlow } from '../../db/types';
import { accountChain, cashTotals, fundedCapital, passRates, roi } from './metrics';
import { cashflowEur, rateFor } from './fx';
import { nextBillingDate, shouldCancel } from './subscriptions';

const acc = (id: string, type: Account['type'], status: Account['status'], parent: string | null = null, size = 50000): Account => ({
  id,
  firmId: 'F',
  label: id,
  accountId: id,
  platform: 'Tradovate',
  accountSize: size,
  type,
  status,
  purchaseDate: '2026-01-01',
  cost: { price: 100, subscription: false },
  rules: { drawdownType: 'eod', maxDrawdown: 2000, payout: {} },
  startBalance: size,
  parentAccountId: parent,
  tags: []
});
const cf = (type: CashFlow['type'], amount: number, accountId: string | null = null, date = '2026-01-15'): CashFlow => ({
  id: Math.random().toString(),
  date,
  firmId: 'F',
  accountId,
  type,
  amount,
  currency: 'USD'
});

describe('ROI & totals', () => {
  it('computes totals and roi', () => {
    const t = cashTotals([cf('Eval-Kauf', 150), cf('Reset', 80), cf('Monatsabo', 70), cf('Payout', 1000), cf('Refund', 50)]);
    expect(t.invested).toBe(300);
    expect(t.payouts).toBe(1000);
    expect(t.net).toBe(750);
    expect(t.roiPct).toBe(250);
    expect(roi(0, 100)).toBeNull();
    expect(roi(200, 100)).toBe(-50);
  });
  it('converts to EUR using monthly rates', () => {
    const rates = [{ month: '2026-01', usdEur: 0.9 }, { month: '2026-03', usdEur: 0.8 }];
    expect(rateFor('2026-02-10', rates)).toBe(0.9);
    expect(rateFor('2025-12-10', rates)).toBe(0.9);
    expect(cashflowEur(cf('Payout', 1000, null, '2026-03-02'), rates)).toBe(800);
    expect(cashflowEur({ ...cf('Payout', 1000), eurAmount: 870 }, rates)).toBe(870);
    expect(cashTotals([cf('Payout', 1000), cf('Eval-Kauf', 100)], 'EUR', rates).net).toBe(810);
  });
});

describe('pass rates', () => {
  const accounts = [
    acc('E1', 'Eval', 'passed'),
    acc('P1', 'PA', 'active', 'E1'),
    acc('E2', 'Eval', 'failed'),
    acc('E3', 'Eval', 'violation'),
    acc('E4', 'Eval', 'active'),
    acc('E5', 'Eval', 'closed'),
    acc('P2', 'PA', 'funded', 'E5'),
    acc('L1', 'Live', 'active', 'P2'),
    acc('E6', 'Eval', 'passed'),
    acc('P3', 'PA', 'violation', 'E6'),
    acc('O1', 'Own', 'active')
  ];
  const flows = [cf('Payout', 500, 'P2'), cf('Payout', 400, 'P1')];
  it('computes Eval→PA, PA→payout, PA→Live', () => {
    const r = passRates(accounts, flows);
    // passed: E1, E5 (has PA child), E6 ; failed: E2, E3 ; E4 active excluded
    expect(r.evalToPa).toEqual({ passed: 3, failed: 2, rate: 60 });
    // payout: P1, P2 ; failed P3
    expect(r.paToFirstPayout.rate).toBeCloseTo(66.67);
    // live: P2 ; failed: P3 ; P1 active excluded
    expect(r.paToLive).toEqual({ hit: 1, failed: 1, rate: 50 });
  });
  it('funded capital and chain', () => {
    expect(fundedCapital(accounts)).toBe(150000);
    expect(accountChain('L1', accounts).map((a) => a.id)).toEqual(['E5', 'P2', 'L1']);
  });
});

describe('subscriptions', () => {
  it('next billing date', () => {
    expect(nextBillingDate(15, '2026-12-13')).toBe('2026-12-15');
    expect(nextBillingDate(10, '2026-12-13')).toBe('2027-01-10');
    expect(nextBillingDate(31, '2027-02-01')).toBe('2027-02-28');
  });
  it('cancel reminder for finished evals', () => {
    const a = { ...acc('E', 'Eval', 'failed'), cost: { price: 0, subscription: true, subscriptionAmount: 99, billingDay: 3 } };
    expect(shouldCancel(a)).toBe(true);
    expect(shouldCancel({ ...a, status: 'active' })).toBe(false);
  });
});
