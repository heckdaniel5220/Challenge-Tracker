import { useState } from 'react';
import { useData } from '../state/data';
import { useFiltered } from '../state/filters';
import { FilterBar } from '../components/FilterBar';
import { CashflowTable } from '../components/CashflowTable';
import { CashFlowForm, newCashFlow } from '../components/CashFlowForm';
import { Card, Kpi, PageHeader, Select } from '../components/ui';
import { CASHFLOW_TYPES, type CashFlow } from '../db/types';
import { cashTotals } from '../lib/calc/metrics';
import { money0 } from '../lib/format';
import { downloadText } from '../lib/download';
import { cashflowsCsv } from '../lib/exportCsv';
import { todayBerlin } from '../lib/calc/time';

export default function CashflowsPage() {
  const d = useData();
  const f = useFiltered(d);
  const [type, setType] = useState('');
  const [edit, setEdit] = useState<CashFlow | null>(null);
  const rows = f.cashflows.filter((c) => !type || c.type === type);
  const usd = cashTotals(rows);
  const eur = cashTotals(rows, 'EUR', d.fxRates);
  return (
    <div>
      <PageHeader
        title="Cashflows"
        actions={
          <>
            <button className="btn" onClick={() => downloadText(`prop-ledger-cashflows-eur-${todayBerlin()}.csv`, cashflowsCsv(rows, d, d.fxRates), 'text/csv')}>CSV (Steuer, EUR)</button>
            <button className="btn btn-primary" disabled={!d.firms.length} onClick={() => setEdit(newCashFlow({ firmId: d.firms[0]?.id ?? '' }))}>+ Cashflow</button>
          </>
        }
      />
      <FilterBar d={d} show={['date', 'firm', 'status', 'type', 'platform', 'tags', 'copier']} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Select className="!w-56" value={type} onChange={(e) => setType(e.target.value)} options={[{ value: '', label: 'Alle Typen' }, ...CASHFLOW_TYPES.map((t) => ({ value: t, label: t }))]} />
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Kosten" value={money0(usd.invested)} sub={money0(eur.invested, 'EUR')} />
        <Kpi label="Payouts" value={money0(usd.payouts)} sub={money0(eur.payouts, 'EUR')} tone="pos" />
        <Kpi label="Refunds" value={money0(usd.refunds)} sub={money0(eur.refunds, 'EUR')} />
        <Kpi label="Netto" value={money0(usd.net)} sub={money0(eur.net, 'EUR')} tone={usd.net >= 0 ? 'pos' : 'neg'} />
      </div>
      <Card bodyClass="p-0">
        <CashflowTable rows={rows} d={d} onEdit={setEdit} />
      </Card>
      {edit && <CashFlowForm initial={edit} d={d} onClose={() => setEdit(null)} />}
    </div>
  );
}
