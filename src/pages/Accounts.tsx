import { useState } from 'react';
import { RefTag } from '../components/RefTag';
import { Link, useNavigate } from 'react-router-dom';
import { useAccountStats, useData, useHedge, accountCashNet, firmName, personName } from '../state/data';
import { Signed } from '../components/HedgePanel';
import { PersonBadge } from '../components/PersonBadge';
import { useFiltered } from '../state/filters';
import { FilterBar } from '../components/FilterBar';
import { AccountForm, newAccount } from '../components/AccountForm';
import { Badge, Card, DataTable, PageHeader, Tabs, statusTone, type Column } from '../components/ui';
import { AccountActions } from '../components/AccountActions';
import { ACCOUNT_STATUSES, ACCOUNT_TYPES, type Account } from '../db/types';
import { money0, kUsd } from '../lib/format';
import { formatDateDe } from '../lib/calc/time';

export const statusLabel = (s: string) => ACCOUNT_STATUSES.find((x) => x.value === s)?.label ?? s;
export const typeLabel = (s: string) => ACCOUNT_TYPES.find((x) => x.value === s)?.label ?? s;

export default function AccountsPage() {
  const d = useData();
  const stats = useAccountStats(d);
  const hedge = useHedge(d);
  const f = useFiltered(d);
  const nav = useNavigate();
  const [edit, setEdit] = useState<Account | null>(null);
  const [tab, setTab] = useState<'open' | 'archived' | 'all'>('open');
  const [q, setQ] = useState('');
  const qs = q.trim().toLowerCase();
  const rows = f.accounts.filter((a) => (tab === 'all' ? true : tab === 'archived' ? !!a.archived : !a.archived) && (!qs || [a.refId, a.label, a.accountId, personName(d, a.personId), firmName(d, a.firmId)].some((x) => x && x.toLowerCase().includes(qs))));
  const archivedCount = f.accounts.filter((a) => a.archived).length;
  const cost = (id: string) => d.cashflows.filter((c) => c.accountId === id && c.type !== 'Payout' && c.type !== 'Refund').reduce((s, c) => s + c.amount, 0);
  const paid = (id: string) => d.cashflows.filter((c) => c.accountId === id && c.type === 'Payout').reduce((s, c) => s + c.amount, 0);
  const cols: Column<Account>[] = [
    {
      key: 'ref',
      label: 'ID',
      sort: (a) => a.refId ?? '',
      render: (a) => <RefTag id={a.refId} />
    },
    {
      key: 'label',
      label: 'Account',
      sort: (a) => a.label,
      render: (a) => (
        <div>
          <Link to={`/accounts/${a.id}`} className="font-medium hover:underline underline-offset-4" onClick={(e) => e.stopPropagation()}>
            {a.label}
          </Link>
          <div className="text-[11px] text-muted">{a.accountId}</div>
        </div>
      )
    },
    { key: 'person', label: 'Kunde', sort: (a) => personName(d, a.personId), render: (a) => <PersonBadge d={d} personId={a.personId} /> },
    { key: 'firm', label: 'Firma', sort: (a) => firmName(d, a.firmId), render: (a) => firmName(d, a.firmId) },
    { key: 'ctype', label: 'Challenge-Typ', sort: (a) => d.challengeTypeById.get(a.challengeTypeId ?? '')?.name ?? '', render: (a) => <span>{d.challengeTypeById.get(a.challengeTypeId ?? '')?.name ?? <span className="text-muted">individuell</span>}</span> },
    { key: 'type', label: 'Phase', sort: (a) => a.type, render: (a) => typeLabel(a.type) },
    { key: 'status', label: 'Status', sort: (a) => a.status, render: (a) => <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge> },
    { key: 'size', label: 'Größe', align: 'right', sort: (a) => a.accountSize, render: (a) => kUsd(a.accountSize) },
    { key: 'platform', label: 'Plattform', sort: (a) => a.platform, render: (a) => <span className="text-xs">{a.platform}</span> },
    { key: 'bal', label: 'Balance', align: 'right', sort: (a) => stats.get(a.id)?.balance, render: (a) => money0(stats.get(a.id)?.balance) },
    { key: 'pnl', label: 'Trading-PnL', align: 'right', sort: (a) => stats.get(a.id)?.tradingPnl, render: (a) => <span className={(stats.get(a.id)?.tradingPnl ?? 0) >= 0 ? 'text-pos' : 'text-neg'}>{money0(stats.get(a.id)?.tradingPnl)}</span> },
    { key: 'cost', label: 'Kosten', align: 'right', sort: (a) => cost(a.id), render: (a) => money0(cost(a.id)) },
    { key: 'paid', label: 'Payouts', align: 'right', sort: (a) => paid(a.id), render: (a) => money0(paid(a.id)) },
    { key: 'hedge', label: 'Hedge', align: 'right', sort: (a) => hedge.get(a.id)?.total ?? 0, render: (a) => (hedge.get(a.id)?.mode === 'none' ? <span className="text-muted">–</span> : <Signed v={hedge.get(a.id)?.total} />) },
    { key: 'withHedge', label: 'Netto inkl. Hedge', align: 'right', sort: (a) => accountCashNet(d, a.id) + (hedge.get(a.id)?.total ?? 0), render: (a) => <Signed v={accountCashNet(d, a.id) + (hedge.get(a.id)?.total ?? 0)} /> },
    { key: 'trades', label: 'Trades', align: 'right', sort: (a) => stats.get(a.id)?.tradeCount, render: (a) => stats.get(a.id)?.tradeCount ?? 0 },
    { key: 'date', label: 'Kauf', sort: (a) => a.purchaseDate, render: (a) => <span className="text-xs">{formatDateDe(a.purchaseDate)}</span> },
    { key: 'tags', label: 'Tags', render: (a) => <div className="flex flex-wrap gap-1">{a.archived && <Badge tone="warn">archiv</Badge>}{a.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div> },
    { key: 'act', label: '', align: 'right', render: (a) => <AccountActions a={a} /> }
  ];
  return (
    <div>
      <PageHeader
        title="Accounts"
        sub={`${rows.length} angezeigt · ${d.accounts.length} gesamt`}
        actions={
          <button className="btn btn-primary" onClick={() => setEdit(newAccount(d.firms[0]?.id ?? ''))}>
            + Account
          </button>
        }
      />
      <FilterBar d={d} show={['person', 'firm', 'status', 'type', 'platform', 'tags', 'copier']} />
      <div className="mb-3">
        <input className="inp !w-80" placeholder="Suche: Meine ID, Label, Account-ID, Kunde, Firma" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'open', label: `Laufend (${f.accounts.length - archivedCount})` },
          { value: 'archived', label: `Archiv (${archivedCount})` },
          { value: 'all', label: 'Alle' }
        ]}
      />
      <Card bodyClass="p-0">
        <DataTable rows={rows} rowClass={(a) => (a.archived ? 'opacity-55' : '')} columns={cols} rowKey={(a) => a.id} onRowClick={(a) => nav(`/accounts/${a.id}`)} initialSort={{ key: 'date', dir: 'desc' }} />
      </Card>
      {edit && <AccountForm initial={edit} d={d} onClose={() => setEdit(null)} />}
    </div>
  );
}
