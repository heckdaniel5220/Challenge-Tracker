import type { Account, CashFlow, Firm, Instrument, Trade } from '../../db/types';
import { consistency, type ConsistencyResult } from './consistency';
import { simulateDrawdown, type DrawdownResult, liquidationLevel } from './drawdown';
import { payoutEligibility, type PayoutResult } from './payout';
import { round2 } from './pnl';

export interface AccountStats {
  account: Account;
  tradeCount: number;
  tradingPnl: number;
  dd: DrawdownResult;
  balance: number;
  hwm: number;
  liqLevel: number;
  distanceToLiq: number;
  bufferPct: number;
  tradingDays: number;
  minTradingDays: number | null;
  profit: number;
  profitTarget: number | null;
  targetProgressPct: number | null;
  todayPnl: number;
  dllRemaining: number | null;
  consistency: ConsistencyResult;
  payout: PayoutResult;
  payoutsDone: number;
  paidOut: number;
  lastPayoutDate: string | null;
  risk: 'red' | 'yellow' | 'green';
  riskReasons: string[];
}

export function computeAccountStats(
  account: Account,
  trades: Trade[],
  cashflows: CashFlow[],
  firm: Firm | undefined,
  today: string
): AccountStats {
  const own = trades.filter((t) => t.accountId === account.id);
  const r = account.rules;
  const ddRules = { type: r.drawdownType, maxDrawdown: r.maxDrawdown, trailingLock: r.trailingLock, dailyLossLimit: r.dailyLossLimit };
  const payouts = cashflows.filter((c) => c.accountId === account.id && c.type === 'Payout').sort((a, b) => (a.date < b.date ? -1 : 1));
  let dd = simulateDrawdown(account.startBalance, ddRules, [
    ...own.map((t) => ({ time: t.exitTime || t.entryTime, sessionDate: t.sessionDate, netPnl: t.netPnl, contracts: t.contracts, mfe: t.mfe, mae: t.mae })),
    // payouts are withdrawals at the end of their (calendar) day
    ...(own.length ? payouts.map((p) => ({ time: `${p.date}T23:59:59Z`, sessionDate: p.date, netPnl: -p.amount, withdrawal: true })) : [])
  ]);
  if (!own.length && account.currentBalance !== null && account.currentBalance !== undefined) {
    // manual values when no trades exist
    const hwm = Math.max(account.highWaterMark ?? account.startBalance, account.currentBalance, account.startBalance);
    const liq = liquidationLevel(account.startBalance, hwm, ddRules);
    const distance = round2(account.currentBalance - liq);
    dd = { ...dd, balance: account.currentBalance, hwm, liqLevel: liq, distance, bufferPct: r.maxDrawdown > 0 ? distance / r.maxDrawdown : 0, breached: distance <= 0 };
  }
  const lastPayoutDate = payouts.length ? payouts[payouts.length - 1].date : null;
  const paidOut = round2(payouts.reduce((s, c) => s + c.amount, 0));
  // balance already contains payouts as withdrawals
  const balance = dd.balance;
  const tradeDays = dd.days.filter((d) => d.trades > 0);
  const dailyPnls = tradeDays.map((d) => d.netPnl);
  const tradingPnl = round2(own.reduce((s, t) => s + t.netPnl, 0));
  const profit = round2(balance - account.startBalance + (own.length ? paidOut : 0));
  const cons = consistency(dailyPnls, r.consistencyPct);
  const sinceLast = tradeDays.filter((d) => !lastPayoutDate || d.sessionDate > lastPayoutDate).map((d) => d.netPnl);
  const payout = payoutEligibility({
    type: account.type,
    status: account.status,
    balance,
    startBalance: account.startBalance,
    breached: dd.breached,
    dailyPnlsSinceLastPayout: sinceLast,
    rules: r.payout ?? {},
    consistency: r.consistencyPct ? consistency(sinceLast, r.consistencyPct) : null,
    payoutsDone: payouts.length,
    paidOutGross: paidOut,
    split: firm?.payoutSplit
  });
  const liqLevel = dd.liqLevel;
  const distanceToLiq = round2(balance - liqLevel);
  const bufferPct = r.maxDrawdown > 0 ? distanceToLiq / r.maxDrawdown : 0;
  const todayRow = dd.days.find((d) => d.sessionDate === today);
  const todayPnl = todayRow?.netPnl ?? 0;
  const dllRemaining = r.dailyLossLimit ? round2(r.dailyLossLimit + Math.min(0, todayPnl)) : null;
  const target = r.profitTarget ?? null;
  const targetProgressPct = target && target > 0 ? round2((profit / target) * 100) : null;

  const riskReasons: string[] = [];
  let risk: AccountStats['risk'] = 'green';
  if (bufferPct < 0.25) riskReasons.push(`DD-Puffer ${Math.max(0, bufferPct * 100).toFixed(0)} %`);
  if (r.consistencyPct && !cons.ok && cons.totalProfit > 0) riskReasons.push('Consistency verletzt');
  if (dd.breached) riskReasons.push('Liquidation erreicht');
  if (riskReasons.length) risk = 'red';
  else if (bufferPct < 0.5 || (dllRemaining !== null && r.dailyLossLimit && dllRemaining < r.dailyLossLimit * 0.5)) {
    risk = 'yellow';
    riskReasons.push(bufferPct < 0.5 ? `DD-Puffer ${(bufferPct * 100).toFixed(0)} %` : 'Daily Loss > 50 %');
  }

  return {
    account,
    tradeCount: own.length,
    tradingPnl,
    dd,
    balance,
    hwm: dd.hwm,
    liqLevel,
    distanceToLiq,
    bufferPct,
    tradingDays: tradeDays.length,
    minTradingDays: r.minTradingDays ?? null,
    profit,
    profitTarget: target,
    targetProgressPct,
    todayPnl,
    dllRemaining,
    consistency: cons,
    payout,
    payoutsDone: payouts.length,
    paidOut,
    lastPayoutDate,
    risk,
    riskReasons
  };
}

/** Instruments used for the risk table distance columns. */
export const RISK_REF_ROOTS = ['NQ', 'MNQ', 'ES', 'MES'];

export function distanceIn(dollars: number, inst: Instrument | undefined): { points: number; ticks: number } | null {
  if (!inst) return null;
  return { points: round2(dollars / inst.pointValue), ticks: Math.floor(dollars / inst.tickValue) };
}
