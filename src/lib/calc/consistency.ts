import { round2 } from './pnl';

export interface ConsistencyResult {
  /** Largest single winning day */
  largestDay: number;
  totalProfit: number;
  /** largestDay / totalProfit (0..1), null if no total profit */
  ratio: number | null;
  limitPct: number | null;
  ok: boolean;
  /** Additional net profit needed (without a new larger day) so that the rule is met */
  profitNeeded: number;
}

/**
 * Consistency rule: largest day ≤ X % of total profit.
 * profitNeeded = largestDay / X − totalProfit (if positive).
 */
export function consistency(dailyPnls: number[], limitPct: number | null | undefined): ConsistencyResult {
  const total = round2(dailyPnls.reduce((a, b) => a + b, 0));
  const largest = round2(Math.max(0, ...dailyPnls));
  const ratio = total > 0 ? largest / total : null;
  if (!limitPct || limitPct <= 0) {
    return { largestDay: largest, totalProfit: total, ratio, limitPct: null, ok: true, profitNeeded: 0 };
  }
  const lim = limitPct / 100;
  const requiredTotal = largest / lim;
  const profitNeeded = round2(Math.max(0, requiredTotal - total));
  const ok = largest === 0 || (total > 0 && largest <= lim * total + 1e-9);
  return { largestDay: largest, totalProfit: total, ratio, limitPct, ok, profitNeeded };
}
