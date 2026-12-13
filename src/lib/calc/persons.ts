import type { Account, CashFlow, Trade } from '../../db/types';
import { isActive, isIncome } from './metrics';
import { round2 } from './pnl';

export const NO_PERSON = '__none__';

export interface PersonSummary {
  personId: string; // NO_PERSON for unassigned
  accounts: number;
  active: number;
  evalActive: number;
  paActive: number;
  liveActive: number;
  blown: number;
  invested: number;
  payouts: number;
  refunds: number;
  net: number;
  tradingPnl: number;
  fundedCapital: number;
}

/**
 * Per-person aggregation. Cashflows and trades are attributed via their account's personId;
 * cashflows without an account (or of accounts without person) land in NO_PERSON.
 * `cfValue` returns the (positive) amount in display currency, `tradeValue` the net PnL in display currency.
 */
export function summarizeByPerson(
  accounts: Account[],
  cashflows: CashFlow[],
  trades: Trade[],
  cfValue: (c: CashFlow) => number = (c) => c.amount,
  tradeValue: (t: Trade) => number = (t) => t.netPnl
): PersonSummary[] {
  const byAcc = new Map(accounts.map((a) => [a.id, a]));
  const pid = (accountId?: string | null) => (accountId && byAcc.get(accountId)?.personId) || NO_PERSON;
  const m = new Map<string, PersonSummary>();
  const get = (id: string) => {
    let s = m.get(id);
    if (!s) {
      s = { personId: id, accounts: 0, active: 0, evalActive: 0, paActive: 0, liveActive: 0, blown: 0, invested: 0, payouts: 0, refunds: 0, net: 0, tradingPnl: 0, fundedCapital: 0 };
      m.set(id, s);
    }
    return s;
  };
  for (const a of accounts) {
    const s = get(a.personId || NO_PERSON);
    s.accounts++;
    if (isActive(a)) {
      s.active++;
      if (a.type === 'Eval') s.evalActive++;
      if (a.type === 'PA') s.paActive++;
      if (a.type === 'Live') s.liveActive++;
      if (a.type === 'PA' || a.type === 'Live') s.fundedCapital += a.accountSize;
    }
    if (a.status === 'failed' || a.status === 'violation') s.blown++;
  }
  for (const c of cashflows) {
    const s = get(pid(c.accountId));
    const v = cfValue(c);
    if (c.type === 'Payout') s.payouts += v;
    else if (c.type === 'Refund') s.refunds += v;
    else if (!isIncome(c.type)) s.invested += v;
  }
  for (const t of trades) get(pid(t.accountId)).tradingPnl += tradeValue(t);
  return [...m.values()].map((s) => ({
    ...s,
    invested: round2(s.invested),
    payouts: round2(s.payouts),
    refunds: round2(s.refunds),
    net: round2(s.payouts + s.refunds - s.invested),
    tradingPnl: round2(s.tradingPnl)
  }));
}
