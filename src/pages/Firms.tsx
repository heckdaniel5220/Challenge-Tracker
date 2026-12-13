import { useState } from 'react';
import { useData } from '../state/data';
import { FirmForm, newFirm } from '../components/FirmForm';
import { Badge, Card, DataTable, PageHeader, type Column } from '../components/ui';
import type { Firm } from '../db/types';
import { cashTotals, passRates } from '../lib/calc/metrics';
import { daysBetween } from '../lib/calc/time';
import { money0, pct } from '../lib/format';
import { deleteFirmCascade } from '../db/repo';

export default function FirmsPage() {
  const d = useData();
  const [edit, setEdit] = useState<Firm | null>(null);
  const row = (f: Firm) => {
    const accs = d.accounts.filter((a) => a.firmId === f.id);
    const cfs = d.cashflows.filter((c) => c.firmId === f.id);
    const totals = cashTotals(cfs);
    const rates = passRates(accs, cfs);
    // time to first payout: root of the chain's purchase date → first payout of any descendant
    const times: number[] = [];
    for (const a of accs.filter((x) => x.type === 'PA' || x.type === 'Live')) {
      const first = cfs.filter((c) => c.accountId === a.id && c.type === 'Payout').sort((x, y) => (x.date < y.date ? -1 : 1))[0];
      if (!first) continue;
      let root = a;
      while (root.parentAccountId && d.accountById.get(root.parentAccountId)) root = d.accountById.get(root.parentAccountId)!;
      times.push(daysBetween(root.purchaseDate, first.date));
    }
    return { f, accs, totals, rates, avgDays: times.length ? times.reduce((x, y) => x + y, 0) / times.length : null };
  };
  const rows = d.firms.map(row);
  type R = (typeof rows)[number];
  const cols: Column<R>[] = [
    {
      key: 'name',
      label: 'Firma',
      sort: (r) => r.f.name,
      render: (r) => (
        <div>
          <div className="font-medium">{r.f.name}</div>
          {r.f.website && <a href={r.f.website} target="_blank" rel="noreferrer" className="text-[11px] text-muted hover:text-fg" onClick={(e) => e.stopPropagation()}>{r.f.website.replace(/^https?:\/\//, '')}</a>}
        </div>
      )
    },
    { key: 'feeds', label: 'Plattformen / Feed', render: (r) => <div className="flex max-w-xs flex-wrap gap-1">{[...r.f.platforms, ...r.f.dataFeeds].map((p) => <Badge key={p}>{p}</Badge>)}</div> },
    { key: 'split', label: 'Split', render: (r) => <span className="text-xs">{r.f.payoutSplit.firstPct} % bis {money0(r.f.payoutSplit.firstUntil)}, dann {r.f.payoutSplit.afterPct} %</span> },
    { key: 'accs', label: 'Accounts', align: 'right', sort: (r) => r.accs.length, render: (r) => r.accs.length },
    { key: 'inv', label: 'Investiert', align: 'right', sort: (r) => r.totals.invested, render: (r) => money0(r.totals.invested) },
    { key: 'pay', label: 'Payouts', align: 'right', sort: (r) => r.totals.payouts, render: (r) => money0(r.totals.payouts) },
    { key: 'net', label: 'Netto', align: 'right', sort: (r) => r.totals.net, render: (r) => <span className={r.totals.net >= 0 ? 'text-pos' : 'text-neg'}>{money0(r.totals.net)}</span> },
    { key: 'roi', label: 'ROI', align: 'right', sort: (r) => r.totals.roiPct, render: (r) => pct(r.totals.roiPct, 0) },
    { key: 'pass', label: 'Pass-Rate Eval', align: 'right', sort: (r) => r.rates.evalToPa.rate, render: (r) => `${pct(r.rates.evalToPa.rate, 0)} (${r.rates.evalToPa.passed}/${r.rates.evalToPa.passed + r.rates.evalToPa.failed})` },
    { key: 'payrate', label: 'PA→Payout', align: 'right', sort: (r) => r.rates.paToFirstPayout.rate, render: (r) => pct(r.rates.paToFirstPayout.rate, 0) },
    { key: 'days', label: 'Ø Tage bis Payout', align: 'right', sort: (r) => r.avgDays, render: (r) => (r.avgDays === null ? '–' : Math.round(r.avgDays)) },
    {
      key: 'act',
      label: '',
      render: (r) => (
        <button
          className="text-xs text-muted hover:text-neg"
          onClick={async (e) => {
            e.stopPropagation();
            if (confirm(`Firma „${r.f.name}“ mit ${r.accs.length} Accounts, allen Trades und Cashflows löschen?`)) await deleteFirmCascade(r.f.id);
          }}
        >
          löschen
        </button>
      )
    }
  ];
  return (
    <div>
      <PageHeader title="Firmen" sub="Netto, Pass-Rate und Ø Zeit vom Eval-Kauf bis zum ersten Payout" actions={<button className="btn btn-primary" onClick={() => setEdit(newFirm())}>+ Firma</button>} />
      <Card bodyClass="p-0">
        <DataTable rows={rows} columns={cols} rowKey={(r) => r.f.id} onRowClick={(r) => setEdit(r.f)} initialSort={{ key: 'net', dir: 'desc' }} empty="Noch keine Firmen" />
      </Card>
      {edit && <FirmForm initial={edit} d={d} onClose={() => setEdit(null)} />}
    </div>
  );
}
