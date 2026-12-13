import { describe, expect, it } from 'vitest';
import { payoutEligibility, traderShare, type PayoutInput } from './payout';
import { consistency } from './consistency';

const base: PayoutInput = {
  type: 'PA',
  status: 'active',
  balance: 53000,
  startBalance: 50000,
  breached: false,
  dailyPnlsSinceLastPayout: [300, 400, 250, 500, 600, 350, 200, 400],
  rules: { minDays: 8, minDailyProfit: 200, buffer: 100, cap: 2000, minPayout: 500 },
  payoutsDone: 0,
  paidOutGross: 0,
  split: { firstPct: 100, firstUntil: 25000, afterPct: 90 }
};

describe('traderShare', () => {
  it('applies tiered split', () => {
    const s = { firstPct: 100, firstUntil: 10000, afterPct: 90 };
    expect(traderShare(2000, 0, s)).toBe(2000);
    expect(traderShare(2000, 9000, s)).toBe(1900);
    expect(traderShare(2000, 12000, s)).toBe(1800);
  });
});

describe('payoutEligibility', () => {
  it('is eligible and capped', () => {
    const r = payoutEligibility(base);
    expect(r.eligible).toBe(true);
    expect(r.qualifyingDays).toBe(8);
    expect(r.withdrawable).toBe(2900);
    expect(r.maxGross).toBe(2000);
    expect(r.maxNet).toBe(2000);
  });
  it('lists missing conditions', () => {
    const r = payoutEligibility({ ...base, dailyPnlsSinceLastPayout: [300, 150, 250], balance: 50050 });
    expect(r.eligible).toBe(false);
    expect(r.missing.some((m) => m.includes('2/8'))).toBe(true);
    expect(r.missing.some((m) => m.includes('Buffer'))).toBe(true);
    expect(r.maxGross).toBe(0);
  });
  it('respects consistency and account type', () => {
    const cons = consistency([2500, 100, 100], 30);
    const r = payoutEligibility({ ...base, type: 'Eval', consistency: cons });
    expect(r.missing).toContain('Kein PA/Live-Account');
    expect(r.missing.some((m) => m.startsWith('Consistency'))).toBe(true);
  });
  it('blocks after drawdown breach and when max payouts reached', () => {
    const r = payoutEligibility({ ...base, breached: true, payoutsDone: 6, rules: { ...base.rules, payoutsToLive: 6 } });
    expect(r.missing).toContain('Drawdown verletzt');
    expect(r.missing.some((m) => m.includes('Max. Payouts'))).toBe(true);
  });
});
