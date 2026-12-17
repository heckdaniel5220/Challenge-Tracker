import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAccountStats, useData } from '../state/data';
import { useClientRows, type ClientRow } from '../state/clients';
import { Badge, Card, DataTable, Kpi, PageHeader, Tabs, type Column } from '../components/ui';
import { PersonBadge } from '../components/PersonBadge';
import { ClientForm, newClient } from '../components/ClientForm';
import { Balance } from '../components/Balance';
import { db } from '../db/db';
import { CLIENT_STATUSES, type ClientStatus, type Person } from '../db/types';
import { dealLabel } from '../lib/calc/deal';
import { formatDateDe } from '../lib/calc/time';
import { kUsd, money0 } from '../lib/format';

export const clientStatusLabel = (s?: string) => CLIENT_STATUSES.find((x) => x.value === (s ?? 'active'))?.label ?? s ?? '';
export const clientStatusTone = (s?: ClientStatus): 'pos' | 'warn' | 'default' | 'accent' => (!s || s === 'active' ? 'pos' : s === 'lead' ? 'accent' : s === 'paused' ? 'warn' : 'default');

type TabKey = ClientStatus | 'archived' | 'all';
const TAB_LABEL: Record<ClientStatus, string> = { active: 'Aktiv', lead: 'Interessenten', paused: 'Pausiert', ended: 'Beendet' };

export default function PersonsPage() {
  const d = useData();
  const stats = useAccountStats(d);
  const rows = useClientRows(d, stats);
  const nav = useNavigate();
  const [edit, setEdit] = useState<Person | null>(null);
  const [tab, setTab] = useState<TabKey>('active');
  const [assign, setAssign] = useState('');

  const inTab = (r: ClientRow) => (tab === 'all' ? true : tab === 'archived' ? !!r.p.archived : !r.p.archived && (r.p.status ?? 'active') === tab);
  const shown = rows.filter(inTab);
  const live = rows.filter((r) => !r.p.archived);
  const sum = (f: (r: ClientRow) => number) => live.reduce((s, r) => s + f(r), 0);
  const owedToMe = sum((r) => Math.max(0, r.deal?.balance ?? 0));
  const iOwe = sum((r) => Math.max(0, -(r.deal?.balance ?? 0)));

  const cols: Column<ClientRow>[] = [
    {
      key: 'name',
      label: 'Kunde',
      sort: (r) => r.p.name,
      render: (r) => (
        <div>
          <PersonBadge d={d} personId={r.p.id} className="!text-[13px]" />
          <div className="mt-0.5 text-[11px] text-muted">{[r.p.messenger, r.p.phone, r.p.email].filter(Boolean).join(' · ') || '–'}</div>
        </div>
      )
    },
    { key: 'status', label: 'Status', sort: (r) => r.p.status ?? 'active', render: (r) => <span className="flex gap-1"><Badge tone={clientStatusTone(r.p.status)}>{clientStatusLabel(r.p.status)}</Badge>{r.p.archived && <Badge tone="warn">archiv</Badge>}</span> },
    { key: 'deal', label: 'Split ich/Kunde', sort: (r) => r.p.deal?.myPct ?? -1, render: (r) => <span className="num">{dealLabel(r.p.deal)}</span> },
    {
      key: 'acc',
      label: 'Challenges',
      sort: (r) => r.active,
      render: (r) => (
        <div>
          <span className="num font-medium">{r.active}</span> <span className="text-muted">aktiv / {r.accounts.length}</span>
          <div className="text-[11px] text-muted">{r.evalActive} Eval · {r.paActive} PA · {r.liveActive} Live</div>
        </div>
      )
    },
    { key: 'risk', label: 'Rot / Payout', align: 'right', render: (r) => <span className="num"><span className={r.red ? 'text-neg' : 'text-muted'}>{r.red}</span> / <span className={r.payoutReady ? 'text-pos' : 'text-muted'}>{r.payoutReady}</span></span> },
    { key: 'funded', label: 'Funded', align: 'right', sort: (r) => r.fundedCapital, render: (r) => <span className="num">{r.fundedCapital ? kUsd(r.fundedCapital) : '–'}</span> },
    { key: 'pay', label: 'Payouts', align: 'right', sort: (r) => r.payouts, render: (r) => <span className="num">{money0(r.payouts)}</span> },
    { key: 'cost', label: 'Kosten', align: 'right', sort: (r) => r.costs, render: (r) => <span className="num text-muted">{money0(r.costs)}</span> },
    { key: 'mine', label: 'Mein Anteil', align: 'right', sort: (r) => r.deal?.myShare ?? 0, render: (r) => <span className="num">{r.deal ? money0(r.deal.myShare) : '–'}</span> },
    { key: 'bal', label: 'Saldo', align: 'right', sort: (r) => r.deal?.balance ?? 0, render: (r) => <Balance v={r.deal?.balance} /> },
    { key: 'last', label: 'Letzter Kontakt', sort: (r) => r.lastContact ?? '', render: (r) => <span className="text-[12px] text-muted">{r.lastContact ? formatDateDe(r.lastContact) : '–'}</span> }
  ];

  const count = (k: TabKey) => rows.filter((r) => (k === 'all' ? true : k === 'archived' ? !!r.p.archived : !r.p.archived && (r.p.status ?? 'active') === k)).length;
  const unassigned = d.openAccounts.filter((a) => !a.personId);

  return (
    <div>
      <PageHeader title="Kunden" sub="Challenges, Split und offene Abrechnungen pro Kunde" actions={<button className="btn btn-primary" onClick={() => setEdit(newClient(d))}>+ Kunde</button>} />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Kunden aktiv" value={live.filter((r) => (r.p.status ?? 'active') === 'active').length} sub={`${count('lead')} Interessenten · ${count('paused')} pausiert`} />
        <Kpi label="Challenges aktiv" value={sum((r) => r.active)} sub={`${sum((r) => r.paActive + r.liveActive)} funded · ${sum((r) => r.red)} rot`} />
        <Kpi label="Payouts Kunden" value={money0(sum((r) => r.payouts))} sub={`Kosten ${money0(sum((r) => r.costs))}`} />
        <Kpi label="Mein Anteil" value={money0(sum((r) => r.deal?.myShare ?? 0))} tone="pos" sub="aus allen Deals" />
        <Kpi label="Offen – bekomme ich" value={money0(owedToMe)} tone={owedToMe > 0 ? 'pos' : undefined} sub="Kunden schulden dir" />
        <Kpi label="Offen – zahle ich" value={money0(iOwe)} tone={iOwe > 0 ? 'warn' : undefined} sub="du schuldest Kunden" />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          ...(['active', 'lead', 'paused', 'ended'] as const).map((k) => ({ value: k as TabKey, label: `${TAB_LABEL[k]} (${count(k)})` })),
          { value: 'archived', label: `Archiv (${count('archived')})` },
          { value: 'all', label: `Alle (${rows.length})` }
        ]}
      />
      <Card bodyClass="p-0">
        <DataTable rows={shown} columns={cols} rowKey={(r) => r.p.id} onRowClick={(r) => nav(`/persons/${r.p.id}`)} initialSort={{ key: 'bal', dir: 'desc' }} rowClass={(r) => (r.p.archived ? 'opacity-55' : '')} empty="Keine Kunden in dieser Ansicht" />
      </Card>
      <p className="mt-2 text-[12px] text-muted">Saldo: <span className="text-pos">+</span> = Kunde schuldet dir, <span className="text-warn">−</span> = du schuldest dem Kunden. Basis sind alle Payouts/Kosten der Challenges des Kunden (USD) minus erfasste Abrechnungen.</p>

      {d.persons.length > 0 && unassigned.length > 0 && (
        <Card title={`Challenges ohne Kunde (${unassigned.length})`} className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <select className="inp !w-56" value={assign} onChange={(e) => setAssign(e.target.value)}>
              <option value="">Kunde wählen …</option>
              {d.persons.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button className="btn" disabled={!assign} onClick={async () => { if (confirm(`Alle ${unassigned.length} Challenges ohne Kunde zuordnen?`)) await db.accounts.bulkUpdate(unassigned.map((a) => ({ key: a.id, changes: { personId: assign } }))); }}>
              alle zuordnen
            </button>
            <span className="text-xs text-muted">{unassigned.slice(0, 6).map((a) => a.label).join(', ')}{unassigned.length > 6 ? ' …' : ''}</span>
          </div>
        </Card>
      )}

      {edit && <ClientForm initial={edit} d={d} onClose={() => setEdit(null)} />}
    </div>
  );
}
