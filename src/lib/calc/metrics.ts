import type { Account, CashFlow, CashFlowType, FxRate } from '../../db/types';
import { INCOME_TYPES } from '../../db/types';
import { round2 } from './pnl';
import { cashflowEur, cashflowUsd } from './fx';

export type Ccy = 'USD' | 'EUR';

export function isIncome(type: CashFlowType): boolean {
  return INCOME_TYPES.includes(type);
}

export function cfValue(cf: CashFlow, ccy: Ccy, rates: FxRate[]): number {
  return ccy === 'EUR' ? cashflowEur(cf, rates) : cashflowUsd(cf, rates);
}

/** Signed value: income positive, cost negative. */
export function signedCf(cf: CashFlow, ccy: Ccy, rates: FxRate[]): number {
  const v = cfValue(cf, ccy, rates);
  return isIncome(cf.type) ? v : -v;
}

export interface CashTotals {
  invested: number; // all costs (positive)
  payouts: number;
  refunds: number;
  net: number;
  roiPct: number | null;
  byType: Record<string, number>;
}

export function cashTotals(cfs: CashFlow[], ccy: Ccy = 'USD', rates: FxRate[] = []): CashTotals {
  let invested = 0,
    payouts = 0,
    refunds = 0;
  const byType: Record<string, number> = {};
  for (const cf of cfs) {
    const v = cfValue(cf, ccy, rates);
    byType[cf.type] = round2((byType[cf.type] ?? 0) + v);
    if (cf.type === 'Payout') payouts += v;
    else if (cf.type === 'Refund') refunds += v;
    else invested += v;
  }
  const net = round2(payouts + refunds - invested);
  return { invested: round2(invested), payouts: round2(payouts), refunds: round2(refunds), net, roiPct: roi(invested, payouts + refunds), byType };
}

/** ROI % = (income − invested) / invested × 100 */
export function roi(invested: number, income: number): number | null {
  if (invested <= 0) return null;
  return round2(((income - invested) / invested) * 100);
}

export interface PassRates {
  evalToPa: { passed: number; failed: number; rate: number | null };
  paToFirstPayout: { hit: number; failed: number; rate: number | null };
  paToLive: { hit: number; failed: number; rate: number | null };
}

const FAILED_STATUSES = ['failed', 'violation', 'closed'];
const rate = (a: number, b: number) => (a + b > 0 ? round2((a / (a + b)) * 100) : null);

/**
 * Pass rates over finished attempts (active accounts without result are excluded):
 *  - Eval→PA: passed = status passed/funded or has a PA child; failed = failed/violation/closed without child.
 *  - PA→first payout: hit = PA (or Live) with ≥1 payout; failed = failed/violation/closed without payout.
 *  - PA→Live: hit = PA with Live child; failed = failed/violation/closed PA without Live child.
 */
export function passRates(accounts: Account[], cashflows: CashFlow[]): PassRates {
  const childrenOf = (id: string) => accounts.filter((a) => a.parentAccountId === id);
  const payoutAcc = new Set(cashflows.filter((c) => c.type === 'Payout' && c.accountId).map((c) => c.accountId!));
  let ep = 0,
    ef = 0,
    pp = 0,
    pf = 0,
    lp = 0,
    lf = 0;
  for (const a of accounts) {
    const kids = childrenOf(a.id);
    if (a.type === 'Eval') {
      const passed = ['passed', 'funded'].includes(a.status) || kids.some((k) => k.type === 'PA' || k.type === 'Live');
      if (passed) ep++;
      else if (FAILED_STATUSES.includes(a.status)) ef++;
    }
    if (a.type === 'PA') {
      const hasPayout = payoutAcc.has(a.id) || a.status === 'paidout' || kids.some((k) => payoutAcc.has(k.id));
      if (hasPayout) pp++;
      else if (FAILED_STATUSES.includes(a.status)) pf++;
      const live = kids.some((k) => k.type === 'Live');
      if (live) lp++;
      else if (FAILED_STATUSES.includes(a.status)) lf++;
    }
  }
  return {
    evalToPa: { passed: ep, failed: ef, rate: rate(ep, ef) },
    paToFirstPayout: { hit: pp, failed: pf, rate: rate(pp, pf) },
    paToLive: { hit: lp, failed: lf, rate: rate(lp, lf) }
  };
}

/** Average cost per passed eval = all eval-related costs / passed evals. */
export function costPerOutcome(totalCost: number, count: number): number | null {
  return count > 0 ? round2(totalCost / count) : null;
}

export function isActive(a: Account): boolean {
  return !a.archived && (a.status === 'active' || a.status === 'funded');
}

/** Sum of accountSize of active PA/Live accounts. */
export function fundedCapital(accounts: Account[]): number {
  return accounts.filter((a) => (a.type === 'PA' || a.type === 'Live') && isActive(a)).reduce((s, a) => s + a.accountSize, 0);
}

/** All accounts of a chain: root ancestor and all descendants. */
export function accountChain(accountId: string, accounts: Account[]): Account[] {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  let root = byId.get(accountId);
  const seen = new Set<string>();
  while (root?.parentAccountId && byId.has(root.parentAccountId) && !seen.has(root.id)) {
    seen.add(root.id);
    root = byId.get(root.parentAccountId);
  }
  if (!root) return [];
  const out: Account[] = [];
  const walk = (a: Account) => {
    out.push(a);
    accounts.filter((c) => c.parentAccountId === a.id && !out.includes(c)).forEach(walk);
  };
  walk(root);
  return out;
}
