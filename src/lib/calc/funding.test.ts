import { describe, expect, it } from 'vitest';
import { fundingTotals, reinvestedFrom } from './funding';
import type { CashFlow } from '../../db/types';

const cf = (type: CashFlow['type'], amount: number, p: Partial<CashFlow> = {}) => ({ id: Math.random().toString(), date: '2026-11-01', firmId: 'f', type, amount, currency: 'USD', ...p }) as CashFlow;

describe('funding source of costs', () => {
  const rows = [
    cf('Eval-Kauf', 100), // capital (default)
    cf('Eval-Kauf', 150, { fundedFrom: 'capital' }),
    cf('Payout', 1000, { accountId: 'P' }),
    cf('Reset', 80, { fundedFrom: 'payout', fundedFromAccountId: 'P' }),
    cf('Eval-Kauf', 120, { fundedFrom: 'payout' }),
    cf('Refund', 20)
  ];
  it('splits costs into start investment and reinvested payouts', () => {
    const t = fundingTotals(rows);
    expect(t).toMatchObject({ capital: 250, reinvested: 200, payouts: 1000, refunds: 20, cashOut: 820, atRisk: 0 });
    expect(t.roiOnCapitalPct).toBe(228); // (1020 − 450) / 250
  });
  it('capital at risk until cash-out covers it', () => {
    expect(fundingTotals([cf('Eval-Kauf', 300), cf('Payout', 100)]).atRisk).toBe(200);
  });
  it('tracks reinvestment per payout challenge', () => {
    expect(reinvestedFrom('P', rows)).toEqual({ payouts: 1000, reinvested: 80, available: 920 });
  });
});
