import type { AccountStatus, AccountType, PayoutRules, PayoutSplit } from '../../db/types';
import { round2 } from './pnl';
import type { ConsistencyResult } from './consistency';

export interface PayoutInput {
  type: AccountType;
  status: AccountStatus;
  balance: number;
  startBalance: number;
  breached: boolean;
  /** Daily net PnL since the last payout (or since start) */
  dailyPnlsSinceLastPayout: number[];
  rules: PayoutRules;
  consistency?: ConsistencyResult | null;
  payoutsDone: number;
  /** Cumulative gross payouts so far (for split calculation) */
  paidOutGross: number;
  split?: PayoutSplit | null;
}

export interface PayoutResult {
  eligible: boolean;
  missing: string[];
  qualifyingDays: number;
  withdrawable: number;
  maxGross: number;
  maxNet: number;
}

/** Trader share of a gross payout given the tiered split and cumulative gross already paid. */
export function traderShare(gross: number, alreadyPaidGross: number, split?: PayoutSplit | null): number {
  if (!split) return round2(gross);
  const firstRoom = Math.max(0, split.firstUntil - alreadyPaidGross);
  const atFirst = Math.min(gross, firstRoom);
  const atAfter = gross - atFirst;
  return round2((atFirst * split.firstPct) / 100 + (atAfter * split.afterPct) / 100);
}

export function payoutEligibility(i: PayoutInput): PayoutResult {
  const missing: string[] = [];
  const r = i.rules ?? {};
  if (i.type !== 'PA' && i.type !== 'Live') missing.push('Kein PA/Live-Account');
  if (!['active', 'funded', 'paidout'].includes(i.status)) missing.push('Status nicht aktiv');
  if (i.breached) missing.push('Drawdown verletzt');
  if (r.payoutsToLive && i.payoutsDone >= r.payoutsToLive && i.type === 'PA') missing.push(`Max. Payouts (${r.payoutsToLive}) erreicht → Live`);

  const minProfit = r.minDailyProfit ?? 0;
  const qualifyingDays = i.dailyPnlsSinceLastPayout.filter((p) => (minProfit > 0 ? p >= minProfit : true)).length;
  if (r.minDays && qualifyingDays < r.minDays) {
    missing.push(
      minProfit > 0 ? `${qualifyingDays}/${r.minDays} Tage ≥ $${minProfit}` : `${qualifyingDays}/${r.minDays} Trading-Tage`
    );
  }
  if (i.consistency && !i.consistency.ok) {
    missing.push(`Consistency verletzt (noch $${i.consistency.profitNeeded.toFixed(0)} nötig)`);
  }
  const withdrawable = round2(Math.max(0, i.balance - i.startBalance - (r.buffer ?? 0)));
  if (withdrawable <= 0) missing.push(`Balance unter Buffer (Start + $${r.buffer ?? 0})`);
  let maxGross = withdrawable;
  if (r.cap && r.cap > 0) maxGross = Math.min(maxGross, r.cap);
  maxGross = round2(maxGross);
  if (r.minPayout && maxGross < r.minPayout && withdrawable > 0) missing.push(`Mindestpayout $${r.minPayout} nicht erreicht`);
  const eligible = missing.length === 0;
  return {
    eligible,
    missing,
    qualifyingDays,
    withdrawable,
    maxGross: eligible ? maxGross : 0,
    maxNet: eligible ? traderShare(maxGross, i.paidOutGross, i.split) : 0
  };
}
