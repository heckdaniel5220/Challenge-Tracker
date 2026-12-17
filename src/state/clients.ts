import { useMemo } from 'react';
import type { Account, Person } from '../db/types';
import type { AccountStats } from '../lib/calc/account';
import { computeDeal, personMoney, type DealResult } from '../lib/calc/deal';
import { isActive } from '../lib/calc/metrics';
import type { AppData } from './data';

export interface ClientRow {
  p: Person;
  accounts: Account[];
  open: number;
  active: number;
  evalActive: number;
  paActive: number;
  liveActive: number;
  red: number;
  payoutReady: number;
  fundedCapital: number;
  payouts: number;
  costs: number;
  deal: DealResult | null;
  lastContact: string | null;
}

export function clientRow(d: AppData, stats: Map<string, AccountStats>, p: Person): ClientRow {
  const accounts = d.accounts.filter((a) => a.personId === p.id);
  const act = accounts.filter(isActive);
  const money = personMoney(p.id, d.accounts, d.cashflows);
  const settlements = d.settlements.filter((s) => s.personId === p.id);
  const dates = [...(p.log ?? []).map((l) => l.at.slice(0, 10)), ...settlements.map((s) => s.date)].sort();
  return {
    p,
    accounts,
    open: accounts.filter((a) => !a.archived).length,
    active: act.length,
    evalActive: act.filter((a) => a.type === 'Eval').length,
    paActive: act.filter((a) => a.type === 'PA').length,
    liveActive: act.filter((a) => a.type === 'Live').length,
    red: act.filter((a) => stats.get(a.id)?.risk === 'red').length,
    payoutReady: act.filter((a) => stats.get(a.id)?.payout.eligible).length,
    fundedCapital: act.filter((a) => a.type === 'PA' || a.type === 'Live').reduce((s, a) => s + a.accountSize, 0),
    payouts: money.payouts,
    costs: money.costs,
    deal: p.deal ? computeDeal(p.deal, money.payouts, money.costs, settlements) : null,
    lastContact: dates.length ? dates[dates.length - 1] : null
  };
}

export function useClientRows(d: AppData, stats: Map<string, AccountStats>): ClientRow[] {
  return useMemo(() => d.persons.map((p) => clientRow(d, stats, p)), [d, stats]);
}
