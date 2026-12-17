import { useState } from 'react';
import { RefTag } from '../components/RefTag';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { useAccountStats, useData, useHedge, accountCashNet, firmName } from '../state/data';
import { Signed } from '../components/HedgePanel';
import { clientRow } from '../state/clients';
import { Badge, Card, DataTable, Field, Input, Kpi, Modal, NumInput, PageHeader, Select, Tabs, statusTone, type Column } from '../components/ui';
import { PersonBadge } from '../components/PersonBadge';
import { ClientForm } from '../components/ClientForm';
import { AccountForm, newAccount } from '../components/AccountForm';
import { AccountActions } from '../components/AccountActions';
import { Balance } from '../components/Balance';
import { CashflowTable } from '../components/CashflowTable';
import { CashFlowForm } from '../components/CashFlowForm';
import { db, uid } from '../db/db';
import { deletePerson } from '../db/repo';
import type { Account, CashFlow, Person, Settlement } from '../db/types';
import { dealLabel } from '../lib/calc/deal';
import { formatDateDe, todayBerlin } from '../lib/calc/time';
import { kUsd, money0 } from '../lib/format';
import { statusLabel, typeLabel } from './Accounts';
import { clientStatusLabel, clientStatusTone } from './Persons';

export default function PersonDetailPage() {
  const { id = '' } = useParams();
  const d = useData();
  const stats = useAccountStats(d);
  const hedge = useHedge(d);
  const nav = useNavigate();
  const [edit, setEdit] = useState<Person | null>(null);
  const [accEdit, setAccEdit] = useState<Account | null>(null);
  const [cf, setCf] = useState<CashFlow | null>(null);
  const [st, setSt] = useState<Settlement | null>(null);
  const [accTab, setAccTab] = useState<'open' | 'archived'>('open');
  const [note, setNote] = useState('');
  const p = d.personById.get(id);
  if (!d.ready) return null;
  if (!p) return <div className="text-muted">Kunde nicht gefunden. <Link to="/persons" className="underline">Zur Liste</Link></div>;
  const r = clientRow(d, stats, p);
  const deal = r.deal;
  const accIds = new Set(r.accounts.map((a) => a.id));
  const cashflows = d.cashflows.filter((c) => c.accountId && accIds.has(c.accountId));
  const settlements = d.settlements.filter((s) => s.personId === p.id).slice().reverse();
  const accRows = r.accounts.filter((a) => (accTab === 'archived' ? !!a.archived : !a.archived));

  const addNote = async () => {
    if (!note.trim()) return;
    await db.persons.update(p.id, { log: [{ id: uid(), at: new Date().toISOString(), text: note.trim() }, ...(p.log ?? [])] });
    setNote('');
  };

  const accCols: Column<Account>[] = [
    {
      key: 'label',
      label: 'Challenge',
      sort: (a) => a.label,
      render: (a) => (
        <div>
          <RefTag id={a.refId} className="mr-2" /><Link to={`/accounts/${a.id}`} className="font-medium hover:underline underline-offset-4" onClick={(e) => e.stopPropagation()}>{a.label}</Link>
          <div className="text-[11px] text-muted">{firmName(d, a.firmId)} · {a.accountId || '–'}</div>
        </div>
      )
    },
    { key: 'type', label: 'Phase', sort: (a) => a.type, render: (a) => <span className="text-[12px]">{typeLabel(a.type)} {kUsd(a.accountSize)}</span> },
    { key: 'status', label: 'Status', sort: (a) => a.status, render: (a) => <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge> },
    { key: 'bal', label: 'Balance', align: 'right', sort: (a) => stats.get(a.id)?.balance, render: (a) => <span className="num">{money0(stats.get(a.id)?.balance)}</span> },
    { key: 'buf', label: 'Abstand Liq.', align: 'right', sort: (a) => stats.get(a.id)?.distanceToLiq, render: (a) => { const s = stats.get(a.id); return <span className={`num ${s?.risk === 'red' ? 'text-neg' : s?.risk === 'yellow' ? 'text-warn' : ''}`}>{money0(s?.distanceToLiq)}</span>; } },
    { key: 'pay', label: 'Payouts', align: 'right', sort: (a) => paid(a.id), render: (a) => <span className="num">{money0(paid(a.id))}</span> },
    { key: 'hedge', label: 'Hedge', align: 'right', sort: (a) => hedge.get(a.id)?.total ?? 0, render: (a) => (hedge.get(a.id)?.mode === 'none' ? <span className="text-muted">–</span> : <Signed v={hedge.get(a.id)?.total} />) },
    { key: 'withHedge', label: 'Netto inkl. Hedge', align: 'right', sort: (a) => accountCashNet(d, a.id) + (hedge.get(a.id)?.total ?? 0), render: (a) => <Signed v={accountCashNet(d, a.id) + (hedge.get(a.id)?.total ?? 0)} /> },
    { key: 'act', label: '', align: 'right', render: (a) => <AccountActions a={a} /> }
  ];
  function paid(accId: string) {
    return cashflows.filter((c) => c.accountId === accId && c.type === 'Payout').reduce((s, c) => s + c.amount, 0);
  }

  return (
    <div>
      <PageHeader
        title={p.name}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <PersonBadge d={d} personId={p.id} />
            <Badge tone={clientStatusTone(p.status)}>{clientStatusLabel(p.status)}</Badge>
            {p.archived && <Badge tone="warn">archiviert</Badge>}
            <span>Split {dealLabel(p.deal)}</span>
            {p.since && <span>· Kunde seit {formatDateDe(p.since)}</span>}
          </span>
        }
        actions={
          <>
            <button className="btn" onClick={() => setAccEdit({ ...newAccount(), personId: p.id })}>+ Challenge</button>
            <button className="btn" disabled={!p.deal} onClick={() => setSt({ id: uid(), personId: p.id, date: todayBerlin(), amount: Math.abs(deal?.balance ?? 0), direction: (deal?.balance ?? 0) >= 0 ? 'fromClient' : 'toClient', notes: '' })}>+ Abrechnung</button>
            <button className="btn" onClick={() => setEdit(p)}>Bearbeiten</button>
            <button className="btn" onClick={() => db.persons.update(p.id, { archived: !p.archived })}>{p.archived ? 'Wiederherstellen' : 'Archivieren'}</button>
            <button
              className="btn btn-danger"
              onClick={async () => {
                if (!confirm(`Kunde „${p.name}“ löschen? ${r.accounts.length} Challenges bleiben erhalten (ohne Kunde), Abrechnungen werden gelöscht.`)) return;
                await deletePerson(p.id);
                nav('/persons');
              }}
            >
              Löschen
            </button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Challenges aktiv" value={`${r.active}/${r.accounts.length}`} sub={`${r.evalActive} Eval · ${r.paActive} PA · ${r.liveActive} Live`} />
        <Kpi label="Rot / Payout-bereit" value={<><span className={r.red ? 'text-neg' : ''}>{r.red}</span> / <span className={r.payoutReady ? 'text-pos' : ''}>{r.payoutReady}</span></>} sub={r.fundedCapital ? `${kUsd(r.fundedCapital)} funded` : 'kein Funded-Kapital'} />
        <Kpi label="Payouts" value={money0(r.payouts)} sub={`Kosten ${money0(r.costs)}`} />
        <Kpi label="Mein Anteil" value={deal ? money0(deal.myShare) : '–'} tone={deal && deal.myShare > 0 ? 'pos' : undefined} sub={deal ? `Kunde ${money0(deal.clientShare)}` : 'kein Split'} />
        <Kpi label="Verrechnet" value={deal ? money0(deal.settledFromClient - deal.settledToClient) : '–'} sub={deal ? `erhalten ${money0(deal.settledFromClient)} · gezahlt ${money0(deal.settledToClient)}` : ''} />
        <Kpi label="Saldo" value={<Balance v={deal?.balance} />} sub={deal ? (deal.balance > 0.5 ? 'Kunde schuldet dir' : deal.balance < -0.5 ? 'du schuldest Kunde' : 'nichts offen') : ''} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Kontakt & Deal">
          <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-[13px]">
            <dt className="text-muted">Messenger</dt><dd>{p.messenger || '–'}</dd>
            <dt className="text-muted">Telefon</dt><dd>{p.phone ? <a className="hover:underline" href={`tel:${p.phone}`}>{p.phone}</a> : '–'}</dd>
            <dt className="text-muted">E-Mail</dt><dd>{p.email ? <a className="hover:underline" href={`mailto:${p.email}`}>{p.email}</a> : '–'}</dd>
            <dt className="text-muted">Split</dt><dd className="num">{p.deal ? `${p.deal.myPct} % ich / ${100 - p.deal.myPct} % Kunde` : 'kein Split'}</dd>
            {p.deal && (
              <>
                <dt className="text-muted">Basis</dt><dd>{p.deal.base === 'profit' ? 'Gewinn nach Kosten' : 'Payouts brutto'}</dd>
                <dt className="text-muted">Payouts an</dt><dd>{p.deal.payoutsTo === 'me' ? 'mich' : 'Kunde'}</dd>
                <dt className="text-muted">Kosten zahlt</dt><dd>{p.deal.costsPaidBy === 'me' ? 'ich' : 'Kunde'}</dd>
              </>
            )}
          </dl>
          {deal && (
            <table className="mt-4 w-full text-[12.5px]">
              <tbody className="[&_td]:py-1 [&_td:last-child]:num [&_td:last-child]:text-right">
                <tr><td className="text-muted">Split-Basis</td><td>{money0(deal.base)}</td></tr>
                <tr><td className="text-muted">Mein Anteil ({p.deal!.myPct} %)</td><td>{money0(deal.myShare)}</td></tr>
                <tr><td className="text-muted">Soll bei mir (nach meinen Kosten)</td><td>{money0(deal.myTarget)}</td></tr>
                <tr><td className="text-muted">Ist bei mir (Payouts − Kosten)</td><td>{money0(deal.myCash)}</td></tr>
                <tr><td className="text-muted">Abrechnungen netto</td><td>{money0(deal.settledFromClient - deal.settledToClient)}</td></tr>
                <tr className="border-t border-line"><td className="pt-2 font-medium">Saldo</td><td className="pt-2"><Balance v={deal.balance} /></td></tr>
              </tbody>
            </table>
          )}
          {p.notes && <p className="mt-4 whitespace-pre-wrap border-t border-line pt-3 text-[12.5px] text-muted">{p.notes}</p>}
        </Card>

        <Card title="Verlauf" className="xl:col-span-2">
          <div className="flex gap-2">
            <Input value={note} placeholder="Notiz, Absprache, Call … (Enter)" onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNote()} />
            <button className="btn" onClick={addNote} disabled={!note.trim()}>Eintragen</button>
          </div>
          <ul className="mt-3 max-h-[320px] space-y-0 overflow-y-auto">
            {[
              ...(p.log ?? []).map((l) => ({ key: l.id, at: l.at, text: l.text, kind: 'note' as const })),
              ...settlements.map((s) => ({ key: s.id, at: s.date, text: `${s.direction === 'fromClient' ? 'Zahlung vom Kunden' : 'Zahlung an Kunden'} ${money0(s.amount)}${s.notes ? ' – ' + s.notes : ''}`, kind: 'settle' as const })),
              ...cashflows.filter((c) => c.type === 'Payout').map((c) => ({ key: c.id, at: c.date, text: `Payout ${money0(c.amount)} · ${d.accountById.get(c.accountId!)?.label ?? ''}`, kind: 'payout' as const }))
            ]
              .sort((a, b) => (a.at < b.at ? 1 : -1))
              .map((e) => (
                <li key={e.key} className="group flex items-start gap-3 border-b border-line/60 py-2 text-[13px] last:border-0">
                  <span className="num w-20 shrink-0 text-[11.5px] text-muted">{formatDateDe(e.at.slice(0, 10))}</span>
                  <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${e.kind === 'payout' ? 'bg-pos' : e.kind === 'settle' ? 'bg-warn' : 'bg-fg'}`} />
                  <span className="flex-1 whitespace-pre-wrap">{e.text}</span>
                  {e.kind === 'note' && (
                    <button className="text-muted opacity-0 hover:text-neg group-hover:opacity-100" title="Eintrag löschen" onClick={() => db.persons.update(p.id, { log: (p.log ?? []).filter((l) => l.id !== e.key) })}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </li>
              ))}
            {!p.log?.length && !settlements.length && !cashflows.some((c) => c.type === 'Payout') && <li className="py-6 text-center text-[13px] text-muted">Noch keine Einträge</li>}
          </ul>
        </Card>
      </div>

      <Card title="Challenges" className="mt-4" bodyClass="p-0" actions={<button className="btn btn-sm" onClick={() => setAccEdit({ ...newAccount(), personId: p.id })}>+ Challenge</button>}>
        <div className="px-4 pt-2">
          <Tabs value={accTab} onChange={setAccTab} tabs={[{ value: 'open', label: `Laufend (${r.open})` }, { value: 'archived', label: `Archiv (${r.accounts.length - r.open})` }]} />
        </div>
        <DataTable rows={accRows} columns={accCols} rowKey={(a) => a.id} onRowClick={(a) => nav(`/accounts/${a.id}`)} initialSort={{ key: 'status', dir: 'asc' }} empty={accTab === 'open' ? 'Keine laufenden Challenges' : 'Nichts archiviert'} />
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Abrechnungen" bodyClass="p-0">
          <table className="tbl">
            <thead><tr><th>Datum</th><th>Richtung</th><th className="!text-right">Betrag</th><th>Notiz</th><th></th></tr></thead>
            <tbody>
              {settlements.map((s) => (
                <tr key={s.id} className="cursor-pointer" onClick={() => setSt(s)}>
                  <td className="num text-[12px]">{formatDateDe(s.date)}</td>
                  <td>{s.direction === 'fromClient' ? 'Kunde → mich' : 'ich → Kunde'}</td>
                  <td className={`num text-right ${s.direction === 'fromClient' ? 'text-pos' : 'text-warn'}`}>{money0(s.amount)}</td>
                  <td className="text-[12px] text-muted">{s.notes}</td>
                  <td className="text-right"><button className="text-muted hover:text-neg" onClick={async (e) => { e.stopPropagation(); if (confirm('Abrechnung löschen?')) await db.settlements.delete(s.id); }}><Trash2 size={14} /></button></td>
                </tr>
              ))}
              {!settlements.length && <tr><td colSpan={5} className="py-6 text-center text-[13px] text-muted">Noch keine Abrechnungen</td></tr>}
            </tbody>
          </table>
        </Card>
        <Card title="Cashflows der Challenges" bodyClass="p-0">
          <CashflowTable rows={cashflows.slice().reverse()} d={d} onEdit={setCf} />
        </Card>
      </div>

      {edit && <ClientForm initial={edit} d={d} onClose={() => setEdit(null)} />}
      {accEdit && <AccountForm initial={accEdit} d={d} onClose={() => setAccEdit(null)} />}
      {cf && <CashFlowForm initial={cf} d={d} onClose={() => setCf(null)} />}
      {st && <SettlementForm initial={st} isNew={!d.settlements.some((x) => x.id === st.id)} onClose={() => setSt(null)} />}
    </div>
  );
}

function SettlementForm({ initial, isNew, onClose }: { initial: Settlement; isNew: boolean; onClose: () => void }) {
  const [s, setS] = useState(initial);
  return (
    <Modal
      title={isNew ? 'Abrechnung erfassen' : 'Abrechnung bearbeiten'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Abbrechen</button>
          <button className="btn btn-primary" onClick={async () => { if (!(s.amount > 0)) return alert('Betrag fehlt'); await db.settlements.put(s); onClose(); }}>Speichern</button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Richtung" className="col-span-2">
          <Select value={s.direction} onChange={(e) => setS({ ...s, direction: e.target.value as Settlement['direction'] })} options={[{ value: 'fromClient', label: 'Kunde hat mir gezahlt' }, { value: 'toClient', label: 'Ich habe dem Kunden gezahlt' }]} />
        </Field>
        <Field label="Betrag $"><NumInput value={s.amount} onChange={(v) => setS({ ...s, amount: v ?? 0 })} /></Field>
        <Field label="Datum"><Input type="date" value={s.date} onChange={(e) => setS({ ...s, date: e.target.value })} /></Field>
        <Field label="Notiz" className="col-span-2"><Input value={s.notes ?? ''} placeholder="PayPal, Überweisung, bar …" onChange={(e) => setS({ ...s, notes: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
