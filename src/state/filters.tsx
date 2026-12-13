import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { EMPTY_FILTERS, filterAccounts, filterCashflows, filterTrades, type Filters } from '../lib/filters';
import type { AppData } from './data';

interface FilterCtx {
  filters: Filters;
  setFilters: (f: Filters) => void;
  patch: (p: Partial<Filters>) => void;
  reset: () => void;
}
const Ctx = createContext<FilterCtx | null>(null);

export function FilterProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<Filters>(() => {
    try {
      return { ...EMPTY_FILTERS, ...JSON.parse(sessionStorage.getItem('pl-filters') ?? '{}') };
    } catch {
      return EMPTY_FILTERS;
    }
  });
  const set = (f: Filters) => {
    setFilters(f);
    sessionStorage.setItem('pl-filters', JSON.stringify(f));
  };
  return <Ctx.Provider value={{ filters, setFilters: set, patch: (p) => set({ ...filters, ...p }), reset: () => set(EMPTY_FILTERS) }}>{children}</Ctx.Provider>;
}

export function useFilters(): FilterCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('FilterProvider missing');
  return c;
}

export function useFiltered(d: AppData) {
  const { filters } = useFilters();
  return useMemo(() => {
    const accounts = filterAccounts(d.accounts, filters);
    const ids = new Set(accounts.map((a) => a.id));
    return { filters, accounts, accountIds: ids, trades: filterTrades(d.trades, ids, filters), cashflows: filterCashflows(d.cashflows, ids, filters) };
  }, [d, filters]);
}
