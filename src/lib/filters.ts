import type { Account, AccountStatus, AccountType, CashFlow, Trade } from '../db/types';

export interface Filters {
  from: string;
  to: string;
  firmIds: string[];
  statuses: AccountStatus[];
  types: AccountType[];
  platforms: string[];
  instruments: string[];
  tags: string[];
  copierGroupIds: string[];
  /** '__none__' = accounts without person */
  personIds: string[];
}

export const EMPTY_FILTERS: Filters = { from: '', to: '', firmIds: [], statuses: [], types: [], platforms: [], instruments: [], tags: [], copierGroupIds: [], personIds: [] };

export function accountFilterActive(f: Filters): boolean {
  return !!(f.statuses.length || f.types.length || f.platforms.length || f.tags.length || f.copierGroupIds.length || f.personIds.length);
}

export function filtersActive(f: Filters): boolean {
  return !!(f.from || f.to || f.firmIds.length || f.instruments.length || accountFilterActive(f));
}

export function filterAccounts(accounts: Account[], f: Filters): Account[] {
  return accounts.filter(
    (a) =>
      (!f.firmIds.length || f.firmIds.includes(a.firmId)) &&
      (!f.statuses.length || f.statuses.includes(a.status)) &&
      (!f.types.length || f.types.includes(a.type)) &&
      (!f.platforms.length || f.platforms.includes(a.platform)) &&
      (!f.tags.length || f.tags.some((t) => a.tags.includes(t))) &&
      (!f.copierGroupIds.length || (!!a.copierGroupId && f.copierGroupIds.includes(a.copierGroupId))) &&
      (!f.personIds.length || f.personIds.includes(a.personId || '__none__'))
  );
}

const inRange = (date: string, f: Filters) => (!f.from || date >= f.from) && (!f.to || date <= f.to);

export function filterTrades(trades: Trade[], accountIds: Set<string>, f: Filters): Trade[] {
  return trades.filter((t) => accountIds.has(t.accountId) && inRange(t.sessionDate, f) && (!f.instruments.length || f.instruments.includes(t.rootSymbol)));
}

/** Cashflows: date range + firm; if account-level filters are active only cashflows of matching accounts. */
export function filterCashflows(cfs: CashFlow[], accountIds: Set<string>, f: Filters): CashFlow[] {
  const accActive = accountFilterActive(f);
  return cfs.filter(
    (c) =>
      inRange(c.date, f) &&
      (!f.firmIds.length || f.firmIds.includes(c.firmId)) &&
      (!accActive || (!!c.accountId && accountIds.has(c.accountId)))
  );
}
