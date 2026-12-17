import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../db/db';
import type { Person, Account, ChallengeType, Settlement, HedgeEntry, CashFlow, CopierGroup, Firm, FxRate, HedgeGroup, Instrument, Trade } from '../db/types';
import { computeAccountStats, type AccountStats } from '../lib/calc/account';
import { hedgeResults, type HedgeResult } from '../lib/calc/hedgeLink';
import { todayBerlin } from '../lib/calc/time';

export interface AppData {
  ready: boolean;
  instruments: Instrument[];
  firms: Firm[];
  accounts: Account[];
  cashflows: CashFlow[];
  trades: Trade[];
  hedgeGroups: HedgeGroup[];
  copierGroups: CopierGroup[];
  fxRates: FxRate[];
  persons: Person[];
  challengeTypes: ChallengeType[];
  settlements: Settlement[];
  hedgeEntries: HedgeEntry[];
  /** Not archived – for dropdowns */
  openAccounts: Account[];
  challengeTypeById: Map<string, ChallengeType>;
  personById: Map<string, Person>;
  firmById: Map<string, Firm>;
  accountById: Map<string, Account>;
  instrumentByRoot: Map<string, Instrument>;
}

export function useData(): AppData {
  const instruments = useLiveQuery(() => db.instruments.toArray(), []);
  const firms = useLiveQuery(() => db.firms.toArray(), []);
  const accounts = useLiveQuery(() => db.accounts.toArray(), []);
  const cashflows = useLiveQuery(() => db.cashflows.orderBy('date').toArray(), []);
  const trades = useLiveQuery(() => db.trades.orderBy('entryTime').toArray(), []);
  const hedgeGroups = useLiveQuery(() => db.hedgeGroups.toArray(), []);
  const copierGroups = useLiveQuery(() => db.copierGroups.toArray(), []);
  const fxRates = useLiveQuery(() => db.fxRates.orderBy('month').toArray(), []);
  const persons = useLiveQuery(() => db.persons.toArray(), []);
  const challengeTypes = useLiveQuery(() => db.challengeTypes.toArray(), []);
  const settlements = useLiveQuery(() => db.settlements.orderBy('date').toArray(), []);
  const hedgeEntries = useLiveQuery(() => db.hedgeEntries.orderBy('date').toArray(), []);
  return useMemo(() => {
    const ready = !!(instruments && firms && accounts && cashflows && trades && hedgeGroups && copierGroups && fxRates && persons && challengeTypes && settlements && hedgeEntries);
    const f = firms ?? [];
    const a = (accounts ?? []).slice().sort((x, y) => x.label.localeCompare(y.label));
    const i = instruments ?? [];
    return {
      ready,
      instruments: i,
      firms: f.slice().sort((x, y) => x.name.localeCompare(y.name)),
      accounts: a,
      openAccounts: a.filter((x) => !x.archived),
      settlements: settlements ?? [],
      hedgeEntries: hedgeEntries ?? [],
      cashflows: cashflows ?? [],
      trades: trades ?? [],
      hedgeGroups: hedgeGroups ?? [],
      copierGroups: copierGroups ?? [],
      fxRates: fxRates ?? [],
      persons: (persons ?? []).slice().sort((x, y) => x.name.localeCompare(y.name)),
      challengeTypes: (challengeTypes ?? []).slice().sort((x, y) => (f.find((q) => q.id === x.firmId)?.name ?? '').localeCompare(f.find((q) => q.id === y.firmId)?.name ?? '') || x.accountSize - y.accountSize || x.name.localeCompare(y.name)),
      challengeTypeById: new Map((challengeTypes ?? []).map((x) => [x.id, x])),
      personById: new Map((persons ?? []).map((x) => [x.id, x])),
      firmById: new Map(f.map((x) => [x.id, x])),
      accountById: new Map(a.map((x) => [x.id, x])),
      instrumentByRoot: new Map(i.map((x) => [x.root, x]))
    };
  }, [instruments, firms, accounts, cashflows, trades, hedgeGroups, copierGroups, fxRates, persons, challengeTypes, settlements, hedgeEntries]);
}

/** Stats for all accounts (always over the full trade history – risk is a current state). */
export function useAccountStats(d: AppData): Map<string, AccountStats> {
  return useMemo(() => {
    const today = todayBerlin();
    const byAcc = new Map<string, Trade[]>();
    for (const t of d.trades) {
      const arr = byAcc.get(t.accountId) ?? [];
      arr.push(t);
      byAcc.set(t.accountId, arr);
    }
    const m = new Map<string, AccountStats>();
    for (const a of d.accounts) m.set(a.id, computeAccountStats(a, byAcc.get(a.id) ?? [], d.cashflows, d.firmById.get(a.firmId), today));
    return m;
  }, [d.accounts, d.trades, d.cashflows, d.firmById]);
}

export function firmName(d: AppData, firmId: string | null | undefined): string {
  if (!firmId) return 'Eigenkonto/Broker';
  return d.firmById.get(firmId)?.name ?? '?';
}
export function accountLabel(d: AppData, id: string | null | undefined): string {
  if (!id) return '–';
  return d.accountById.get(id)?.label ?? '?';
}

export function personName(d: AppData, personId: string | null | undefined): string {
  if (!personId) return '–';
  return d.personById.get(personId)?.name ?? '?';
}

/** Hedge result per challenge (all-time). */
export function useHedge(d: AppData): Map<string, HedgeResult> {
  return useMemo(() => hedgeResults(d.accounts, d.trades, d.hedgeEntries, d.instruments), [d.accounts, d.trades, d.hedgeEntries, d.instruments]);
}

/** Cashflow net of one account: payouts + refunds − costs (USD). */
export function accountCashNet(d: AppData, accountId: string): number {
  let n = 0;
  for (const c of d.cashflows) if (c.accountId === accountId) n += c.type === 'Payout' || c.type === 'Refund' ? c.amount : -c.amount;
  return Math.round(n * 100) / 100;
}
