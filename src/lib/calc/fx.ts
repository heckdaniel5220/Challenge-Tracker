import type { CashFlow, FxRate } from '../../db/types';
import { round2 } from './pnl';

/** EUR per USD for a date (YYYY-MM-DD): rate of that month, else the latest earlier month, else the earliest later month. */
export function rateFor(date: string, rates: FxRate[]): number | null {
  if (!rates.length) return null;
  const month = date.slice(0, 7);
  const sorted = [...rates].sort((a, b) => (a.month < b.month ? -1 : 1));
  const exact = sorted.find((r) => r.month === month);
  if (exact) return exact.usdEur;
  const prior = sorted.filter((r) => r.month < month).pop();
  if (prior) return prior.usdEur;
  return sorted[0].usdEur;
}

export function usdToEur(amount: number, date: string, rates: FxRate[]): number {
  const r = rateFor(date, rates);
  return round2(amount * (r ?? 1));
}

/** EUR amount of a cashflow: explicit eurAmount wins, else converted via monthly rate. Non-USD/EUR treated as USD. */
export function cashflowEur(cf: Pick<CashFlow, 'amount' | 'currency' | 'eurAmount' | 'date'>, rates: FxRate[]): number {
  if (cf.eurAmount !== null && cf.eurAmount !== undefined && Number.isFinite(cf.eurAmount)) return round2(cf.eurAmount);
  if (cf.currency === 'EUR') return round2(cf.amount);
  return usdToEur(cf.amount, cf.date, rates);
}

/** USD amount of a cashflow (EUR cashflows converted back via rate). */
export function cashflowUsd(cf: Pick<CashFlow, 'amount' | 'currency' | 'date'>, rates: FxRate[]): number {
  if (cf.currency === 'EUR') {
    const r = rateFor(cf.date, rates);
    return round2(r ? cf.amount / r : cf.amount);
  }
  return round2(cf.amount);
}
