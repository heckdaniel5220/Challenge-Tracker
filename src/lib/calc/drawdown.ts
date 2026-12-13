import type { DrawdownType } from '../../db/types';
import { round2 } from './pnl';

export interface DrawdownRules {
  type: DrawdownType;
  maxDrawdown: number;
  /** Liquidation level stops trailing at startBalance + trailingLock. null = never locks. */
  trailingLock?: number | null;
  dailyLossLimit?: number | null;
}

export interface BalanceEvent {
  time: string; // UTC ISO (sorting)
  sessionDate: string;
  netPnl: number;
  contracts?: number;
  /** max favourable excursion in $ (positive) – used for intraday trailing peaks */
  mfe?: number | null;
  /** max adverse excursion in $ (positive) – used for liquidation checks */
  mae?: number | null;
  /** Payout/withdrawal: lowers the balance, never raises the HWM, is not a trade and not part of the day's trading PnL */
  withdrawal?: boolean;
}

export interface DayRow {
  sessionDate: string;
  /** trading PnL of the day (withdrawals excluded) */
  netPnl: number;
  withdrawals: number;
  trades: number;
  contracts: number;
  startBalance: number;
  eodBalance: number;
  hwm: number;
  liqLevel: number;
  minBalance: number;
  breached: boolean;
  dllBreached: boolean;
}

export interface DrawdownResult {
  days: DayRow[];
  balance: number;
  hwm: number;
  liqLevel: number;
  locked: boolean;
  breached: boolean;
  breachDate: string | null;
  dllBreachDates: string[];
  /** Distance current balance → liquidation level */
  distance: number;
  /** Distance as share of maxDrawdown (0..1) */
  bufferPct: number;
}

export function liquidationLevel(startBalance: number, hwm: number, rules: DrawdownRules): number {
  if (rules.type === 'static') return round2(startBalance - rules.maxDrawdown);
  let lvl = hwm - rules.maxDrawdown;
  if (rules.trailingLock !== null && rules.trailingLock !== undefined) lvl = Math.min(lvl, startBalance + rules.trailingLock);
  return round2(lvl);
}

/**
 * Simulate an account balance through a sequence of trades and track HWM / liquidation level.
 *  - static: liquidation fixed at start − maxDD
 *  - eod: HWM updated with end-of-day balance only; liquidation for a day is based on prior EOD HWM
 *  - intraday: HWM updated after every trade (incl. MFE peak if known)
 * Breach: balance (or intratrade low via MAE) touches/goes below the liquidation level.
 */
export function simulateDrawdown(startBalance: number, rules: DrawdownRules, events: BalanceEvent[]): DrawdownResult {
  const sorted = [...events].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
  let balance = startBalance;
  let hwm = startBalance;
  let breached = false;
  let breachDate: string | null = null;
  const dllBreachDates: string[] = [];
  const days: DayRow[] = [];
  const dll = rules.dailyLossLimit ?? null;

  let i = 0;
  while (i < sorted.length) {
    const date = sorted[i].sessionDate;
    const dayStart = balance;
    let liq = liquidationLevel(startBalance, hwm, rules);
    let minBal = balance;
    let trades = 0;
    let contracts = 0;
    let dayBreached = false;
    let withdrawals = 0;
    while (i < sorted.length && sorted[i].sessionDate === date) {
      const e = sorted[i];
      const before = balance;
      if (e.withdrawal) {
        withdrawals += Math.abs(e.netPnl);
        balance = round2(before - Math.abs(e.netPnl));
        minBal = Math.min(minBal, balance);
        i++;
        continue;
      }
      const low = before - Math.max(0, e.mae ?? 0);
      if (rules.type === 'intraday') {
        const peak = before + Math.max(0, e.mfe ?? 0);
        // adverse excursion is checked against the level before the peak (conservative)
        if (low <= liq + 1e-9) dayBreached = true;
        hwm = Math.max(hwm, peak);
        liq = liquidationLevel(startBalance, hwm, rules);
      } else if (low <= liq + 1e-9) dayBreached = true;
      balance = round2(before + e.netPnl);
      minBal = Math.min(minBal, low, balance);
      if (rules.type === 'intraday') {
        hwm = Math.max(hwm, balance);
        liq = liquidationLevel(startBalance, hwm, rules);
      }
      if (balance <= liq + 1e-9) dayBreached = true;
      trades++;
      contracts += e.contracts ?? 0;
      i++;
    }
    if (rules.type === 'eod') {
      // trading EOD balance (before same-day withdrawals) sets the HWM
      hwm = Math.max(hwm, balance + withdrawals);
      liq = liquidationLevel(startBalance, hwm, rules);
    }
    const dayPnl = round2(balance - dayStart + withdrawals);
    const dllBreached = dll !== null && dll > 0 && trades > 0 && minBal + withdrawals - dayStart <= -dll + 1e-9;
    if (dllBreached) dllBreachDates.push(date);
    if (dayBreached && !breached) {
      breached = true;
      breachDate = date;
    }
    days.push({
      sessionDate: date,
      netPnl: dayPnl,
      withdrawals: round2(withdrawals),
      trades,
      contracts,
      startBalance: round2(dayStart),
      eodBalance: round2(balance),
      hwm: round2(hwm),
      liqLevel: liq,
      minBalance: round2(minBal),
      breached: dayBreached,
      dllBreached
    });
  }
  const liqLevel = liquidationLevel(startBalance, hwm, rules);
  const lockLevel = rules.trailingLock !== null && rules.trailingLock !== undefined ? startBalance + rules.trailingLock : null;
  const distance = round2(balance - liqLevel);
  return {
    days,
    balance: round2(balance),
    hwm: round2(hwm),
    liqLevel,
    locked: rules.type !== 'static' && lockLevel !== null && liqLevel >= lockLevel - 1e-9,
    breached,
    breachDate,
    dllBreachDates,
    distance,
    bufferPct: rules.maxDrawdown > 0 ? distance / rules.maxDrawdown : 0
  };
}
