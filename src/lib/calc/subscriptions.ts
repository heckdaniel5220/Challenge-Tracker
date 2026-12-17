import type { Account } from '../../db/types';
import { ymd } from './time';

/** Next billing date >= today for a monthly billing day (clamped to month length). */
export function nextBillingDate(billingDay: number, today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  const clamp = (yy: number, mm: number) => Math.min(billingDay, new Date(Date.UTC(yy, mm, 0)).getUTCDate());
  if (d <= clamp(y, m)) return ymd(y, m, clamp(y, m));
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return ymd(ny, nm, clamp(ny, nm));
}

export function hasRunningSubscription(a: Account): boolean {
  return !a.archived && !!a.cost?.subscription && (a.cost.subscriptionAmount ?? 0) > 0;
}

/** Subscription should be cancelled: eval that is failed / passed / violation / closed but abo still flagged. */
export function shouldCancel(a: Account): boolean {
  return hasRunningSubscription(a) && a.type === 'Eval' && a.status !== 'active';
}

export function monthlySubscriptionCost(accounts: Account[]): number {
  return accounts
    .filter((a) => hasRunningSubscription(a) && (a.status === 'active' || shouldCancel(a)))
    .reduce((s, a) => s + (a.cost.subscriptionAmount ?? 0), 0);
}
