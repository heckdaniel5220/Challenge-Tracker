import type { CashFlow } from '../db/types';
import { RefTag } from './RefTag';
import type { AppData } from '../state/data';
import { accountLabel, firmName } from '../state/data';
import { cashflowEur, rateFor } from '../lib/calc/fx';
import { isIncome } from '../lib/calc/metrics';
import { formatDateDe } from '../lib/calc/time';
import { money } from '../lib/format';
import { Badge, DataTable, type Column } from './ui';
import { db } from '../db/db';

export function CashflowTable({ rows, d, onEdit }: { rows: CashFlow[]; d: AppData; onEdit: (c: CashFlow) => void }) {
  const cols: Column<CashFlow>[] = [
    { key: 'date', label: 'Datum', sort: (c) => c.date, render: (c) => formatDateDe(c.date) },
    { key: 'type', label: 'Typ', sort: (c) => c.type, render: (c) => <Badge tone={isIncome(c.type) ? 'pos' : 'default'}>{c.type}</Badge> },
    { key: 'firm', label: 'Firma', sort: (c) => firmName(d, c.firmId), render: (c) => firmName(d, c.firmId) },
    { key: 'acc', label: 'Account', sort: (c) => accountLabel(d, c.accountId), render: (c) => (c.accountId ? <span className="whitespace-nowrap"><RefTag id={d.accountById.get(c.accountId)?.refId} className="mr-1.5" />{accountLabel(d, c.accountId)}</span> : <span className="text-muted">–</span>) },
    {
      key: 'amt',
      label: 'Betrag',
      align: 'right',
      sort: (c) => (isIncome(c.type) ? c.amount : -c.amount),
      render: (c) => <span className={isIncome(c.type) ? 'text-pos' : 'text-neg'}>{money(isIncome(c.type) ? c.amount : -c.amount, c.currency === 'EUR' ? 'EUR' : 'USD')}</span>
    },
    { key: 'eur', label: 'EUR', align: 'right', sort: (c) => cashflowEur(c, d.fxRates), render: (c) => <span title={c.eurAmount ? 'manuell' : `Kurs ${rateFor(c.date, d.fxRates) ?? '–'}`}>{money(cashflowEur(c, d.fxRates), 'EUR')}{c.eurAmount ? ' ✎' : ''}</span> },
    {
      key: 'src',
      label: 'Bezahlt aus',
      sort: (c) => (isIncome(c.type) ? '' : c.fundedFrom === 'payout' ? 'b' : 'a'),
      render: (c) =>
        isIncome(c.type) ? null : c.fundedFrom === 'payout' ? (
          <span className="text-[12px]" title="aus Payout reinvestiert">↻ Payout{c.fundedFromAccountId ? <span className="text-muted"> · {accountLabel(d, c.fundedFromAccountId)}</span> : ''}</span>
        ) : (
          <span className="text-[12px] text-muted">Startinvest.</span>
        )
    },
    { key: 'notes', label: 'Notiz', render: (c) => <span className="block max-w-[280px] truncate text-xs text-muted" title={c.notes}>{c.notes}</span> },
    {
      key: 'del',
      label: '',
      render: (c) => (
        <button
          className="text-xs text-muted hover:text-neg"
          onClick={async (e) => {
            e.stopPropagation();
            if (confirm('Cashflow löschen?')) await db.cashflows.delete(c.id);
          }}
        >
          löschen
        </button>
      )
    }
  ];
  return <DataTable rows={rows} columns={cols} rowKey={(c) => c.id} onRowClick={onEdit} initialSort={{ key: 'date', dir: 'desc' }} pageSize={200} empty="Keine Cashflows" />;
}
