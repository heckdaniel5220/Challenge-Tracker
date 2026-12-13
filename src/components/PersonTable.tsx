import { useMemo } from 'react';
import type { Account, CashFlow, Trade } from '../db/types';
import type { AppData } from '../state/data';
import type { AccountStats } from '../lib/calc/account';
import { NO_PERSON, summarizeByPerson, type PersonSummary } from '../lib/calc/persons';
import { cfValue, isActive } from '../lib/calc/metrics';
import { usdToEur } from '../lib/calc/fx';
import { money0, kUsd, type Ccy } from '../lib/format';
import { DataTable, type Column } from './ui';
import { PersonBadge } from './PersonBadge';

export function PersonTable({
  d,
  accounts,
  cashflows,
  trades,
  stats,
  ccy,
  onSelect
}: {
  d: AppData;
  accounts: Account[];
  cashflows: CashFlow[];
  trades: Trade[];
  stats: Map<string, AccountStats>;
  ccy: Ccy;
  onSelect?: (personId: string) => void;
}) {
  const rows = useMemo(
    () =>
      summarizeByPerson(
        accounts,
        cashflows,
        trades,
        (c) => cfValue(c, ccy, d.fxRates),
        (t) => (ccy === 'EUR' ? usdToEur(t.netPnl, t.sessionDate, d.fxRates) : t.netPnl)
      ).sort((a, b) => (a.personId === NO_PERSON ? 1 : b.personId === NO_PERSON ? -1 : b.net - a.net)),
    [accounts, cashflows, trades, ccy, d.fxRates]
  );
  const risk = (pid: string) => {
    const accs = accounts.filter((a) => (a.personId || NO_PERSON) === pid && isActive(a));
    const red = accs.filter((a) => stats.get(a.id)?.risk === 'red').length;
    const payout = accs.filter((a) => stats.get(a.id)?.payout.eligible).length;
    return { red, payout };
  };
  const cols: Column<PersonSummary>[] = [
    { key: 'p', label: 'Person', sort: (r) => d.personById.get(r.personId)?.name ?? 'zzz', render: (r) => (r.personId === NO_PERSON ? <span className="text-xs text-muted">ohne Person / nicht zugeordnet</span> : <PersonBadge d={d} personId={r.personId} className="!text-sm" />) },
    {
      key: 'acc',
      label: 'Accounts aktiv',
      sort: (r) => r.active,
      render: (r) => (
        <div>
          <span className="font-medium">{r.active}</span> <span className="text-muted">/ {r.accounts}</span>
          <div className="text-[11px] text-muted">
            {r.evalActive} Eval · {r.paActive} PA · {r.liveActive} Live
          </div>
        </div>
      )
    },
    { key: 'blown', label: 'Gesprengt', align: 'right', sort: (r) => r.blown, render: (r) => <span className={r.blown ? 'text-neg' : 'text-muted'}>{r.blown}</span> },
    { key: 'risk', label: 'Rot / Payout-bereit', align: 'right', render: (r) => { const x = risk(r.personId); return <span><span className={x.red ? 'text-neg' : 'text-muted'}>{x.red}</span> / <span className={x.payout ? 'text-pos' : 'text-muted'}>{x.payout}</span></span>; } },
    { key: 'funded', label: 'Funded-Kapital', align: 'right', sort: (r) => r.fundedCapital, render: (r) => (r.fundedCapital ? kUsd(r.fundedCapital) : '–') },
    { key: 'inv', label: 'Investiert', align: 'right', sort: (r) => r.invested, render: (r) => money0(r.invested, ccy) },
    { key: 'pay', label: 'Payouts', align: 'right', sort: (r) => r.payouts, render: (r) => money0(r.payouts, ccy) },
    { key: 'net', label: 'Netto', align: 'right', sort: (r) => r.net, render: (r) => <span className={r.net >= 0 ? 'text-pos' : 'text-neg'}>{money0(r.net, ccy)}</span> },
    { key: 'pnl', label: 'Trading-PnL', align: 'right', sort: (r) => r.tradingPnl, render: (r) => <span className={r.tradingPnl >= 0 ? 'text-pos' : 'text-neg'}>{money0(r.tradingPnl, ccy)}</span> }
  ];
  return <DataTable rows={rows} columns={cols} rowKey={(r) => r.personId} onRowClick={onSelect ? (r) => onSelect(r.personId) : undefined} empty="Keine Daten" />;
}
