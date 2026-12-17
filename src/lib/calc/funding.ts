import type { CashFlow, FxRate } from '../../db/types';
import { cfValue } from './metrics';
import type { Ccy } from '../format';
import { round2 } from './pnl';

export const isFromPayout = (c: CashFlow) => c.type !== 'Payout' && c.type !== 'Refund' && c.fundedFrom === 'payout';

export interface FundingTotals {
  /** Costs paid with fresh money */
  capital: number;
  /** Costs paid from payouts */
  reinvested: number;
  payouts: number;
  refunds: number;
  /** Payouts + refunds that actually left the system: income − reinvested */
  cashOut: number;
  /** Fresh money not yet earned back: max(0, capital − cashOut) */
  atRisk: number;
  /** (income − all costs) / capital × 100 */
  roiOnCapitalPct: number | null;
}

export function fundingTotals(cfs: CashFlow[], ccy: Ccy = 'USD', rates: FxRate[] = []): FundingTotals {
  let capital = 0,
    reinvested = 0,
    payouts = 0,
    refunds = 0;
  for (const c of cfs) {
    const v = cfValue(c, ccy, rates);
    if (c.type === 'Payout') payouts += v;
    else if (c.type === 'Refund') refunds += v;
    else if (c.fundedFrom === 'payout') reinvested += v;
    else capital += v;
  }
  const cashOut = payouts + refunds - reinvested;
  return {
    capital: round2(capital),
    reinvested: round2(reinvested),
    payouts: round2(payouts),
    refunds: round2(refunds),
    cashOut: round2(cashOut),
    atRisk: round2(Math.max(0, capital - cashOut)),
    roiOnCapitalPct: capital > 0 ? round2(((payouts + refunds - capital - reinvested) / capital) * 100) : null
  };
}

/** Per challenge: payouts received and how much of it was reinvested (costs with fundedFromAccountId = challenge). USD. */
export function reinvestedFrom(accountId: string, cfs: CashFlow[]): { payouts: number; reinvested: number; available: number } {
  let payouts = 0,
    reinvested = 0;
  for (const c of cfs) {
    if (c.type === 'Payout' && c.accountId === accountId) payouts += c.amount;
    if (isFromPayout(c) && c.fundedFromAccountId === accountId) reinvested += c.amount;
  }
  return { payouts: round2(payouts), reinvested: round2(reinvested), available: round2(payouts - reinvested) };
}
