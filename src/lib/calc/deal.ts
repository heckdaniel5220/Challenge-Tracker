import type { Account, CashFlow, ClientDeal, Settlement } from '../../db/types';
import { round2 } from './pnl';

export const DEAL_PRESETS = [10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90];

export interface DealResult {
  payouts: number;
  /** Costs minus refunds */
  costs: number;
  /** Amount the split is applied to */
  base: number;
  myShare: number;
  clientShare: number;
  /** What I should end up with in total (after costs I carry) */
  myTarget: number;
  /** What I actually hold from payouts/costs before settlements */
  myCash: number;
  settledFromClient: number;
  settledToClient: number;
  /** > 0: client owes me · < 0: I owe the client */
  balance: number;
}

/**
 * Split between me and a client.
 *  - base 'payouts': split on gross payouts; costs stay with whoever paid them.
 *  - base 'profit':  split on payouts − costs; costs are effectively shared by the same ratio.
 * Refunds reduce costs. All amounts USD.
 */
export function computeDeal(deal: ClientDeal, payouts: number, costs: number, settlements: Pick<Settlement, 'amount' | 'direction'>[]): DealResult {
  const pct = Math.min(100, Math.max(0, deal.myPct)) / 100;
  const base = deal.base === 'profit' ? payouts - costs : payouts;
  const myShare = base * pct;
  const myCosts = deal.costsPaidBy === 'me' ? costs : 0;
  const myTarget = deal.base === 'profit' ? myShare : myShare - myCosts;
  const myCash = (deal.payoutsTo === 'me' ? payouts : 0) - myCosts;
  const from = settlements.filter((s) => s.direction === 'fromClient').reduce((x, s) => x + s.amount, 0);
  const to = settlements.filter((s) => s.direction === 'toClient').reduce((x, s) => x + s.amount, 0);
  return {
    payouts: round2(payouts),
    costs: round2(costs),
    base: round2(base),
    myShare: round2(myShare),
    clientShare: round2(base - myShare),
    myTarget: round2(myTarget),
    myCash: round2(myCash),
    settledFromClient: round2(from),
    settledToClient: round2(to),
    balance: round2(myTarget - myCash - from + to)
  };
}

/** Payouts and net costs (costs − refunds) of a person's accounts, USD. */
export function personMoney(personId: string, accounts: Account[], cashflows: CashFlow[]): { payouts: number; costs: number } {
  const ids = new Set(accounts.filter((a) => a.personId === personId).map((a) => a.id));
  let payouts = 0,
    costs = 0;
  for (const c of cashflows) {
    if (!c.accountId || !ids.has(c.accountId)) continue;
    if (c.type === 'Payout') payouts += c.amount;
    else if (c.type === 'Refund') costs -= c.amount;
    else costs += c.amount;
  }
  return { payouts: round2(payouts), costs: round2(costs) };
}

export function dealLabel(deal: ClientDeal | null | undefined): string {
  if (!deal) return '–';
  return `${deal.myPct}/${100 - deal.myPct} · ${deal.base === 'profit' ? 'Gewinn' : 'Payouts'}`;
}
