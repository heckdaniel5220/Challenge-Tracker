import { Link } from 'react-router-dom';
import { useData, firmName } from '../state/data';
import { Badge, Card, DataTable, Kpi, PageHeader, statusTone } from '../components/ui';
import { hasRunningSubscription, nextBillingDate, shouldCancel } from '../lib/calc/subscriptions';
import { daysBetween, formatDateDe, todayBerlin } from '../lib/calc/time';
import { money } from '../lib/format';
import { db } from '../db/db';
import { statusLabel } from './Accounts';
import type { Account } from '../db/types';

export default function SubscriptionsPage() {
  const d = useData();
  const today = todayBerlin();
  const subs = d.accounts.filter(hasRunningSubscription);
  const cancel = subs.filter(shouldCancel);
  const running = subs.filter((a) => a.status === 'active' || shouldCancel(a));
  const monthly = running.reduce((s, a) => s + (a.cost.subscriptionAmount ?? 0), 0);
  const waste = cancel.reduce((s, a) => s + (a.cost.subscriptionAmount ?? 0), 0);
  const next = (a: Account) => (a.cost.billingDay ? nextBillingDate(a.cost.billingDay, today) : null);
  return (
    <div>
      <PageHeader title="Abo-Übersicht" sub="Alle laufenden Monatsabos mit nächster Abrechnung" />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Monatskosten aktiv" value={money(monthly)} sub={`${running.length} Abos`} />
        <Kpi label="Kündigen!" value={cancel.length} tone={cancel.length ? 'neg' : undefined} sub={cancel.length ? `${money(waste)} / Monat verschenkt` : 'nichts offen'} />
      </div>
      {cancel.length > 0 && (
        <Card title="⚠ Erinnerung: Abos kündigen" className="mb-4 border-neg/50">
          <ul className="space-y-2 text-sm">
            {cancel.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2">
                <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                <Link to={`/accounts/${a.id}`} className="font-medium hover:underline underline-offset-4">{a.label}</Link>
                <span className="text-muted">({firmName(d, a.firmId)}) – {money(a.cost.subscriptionAmount)} am {next(a) ? formatDateDe(next(a)!) : '?'}</span>
                <button className="btn btn-sm ml-auto" onClick={() => db.accounts.put({ ...a, cost: { ...a.cost, subscription: false } })}>als gekündigt markieren</button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card bodyClass="p-0">
        <DataTable<Account>
          rows={subs}
          rowKey={(a) => a.id}
          initialSort={{ key: 'next', dir: 'asc' }}
          columns={[
            { key: 'acc', label: 'Account', sort: (a) => a.label, render: (a) => <Link to={`/accounts/${a.id}`} className="hover:underline underline-offset-4">{a.label}</Link> },
            { key: 'firm', label: 'Firma', sort: (a) => firmName(d, a.firmId), render: (a) => firmName(d, a.firmId) },
            { key: 'status', label: 'Status', render: (a) => <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge> },
            { key: 'amt', label: 'Betrag', align: 'right', sort: (a) => a.cost.subscriptionAmount, render: (a) => money(a.cost.subscriptionAmount) },
            { key: 'day', label: 'Tag', align: 'right', render: (a) => a.cost.billingDay ?? '–' },
            { key: 'next', label: 'Nächste Abrechnung', sort: (a) => next(a) ?? '9999', render: (a) => (next(a) ? `${formatDateDe(next(a)!)} (in ${daysBetween(today, next(a)!)} T.)` : '–') },
            { key: 'flag', label: '', render: (a) => (shouldCancel(a) ? <Badge tone="neg">kündigen</Badge> : null) }
          ]}
          empty="Keine laufenden Abos"
        />
      </Card>
    </div>
  );
}
