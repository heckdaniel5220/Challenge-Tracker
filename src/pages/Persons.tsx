import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAccountStats, useData, firmName } from '../state/data';
import { useSettings } from '../state/settings';
import { useFilters } from '../state/filters';
import { Badge, Card, Field, Input, Modal, PageHeader, statusTone } from '../components/ui';
import { PersonTable } from '../components/PersonTable';
import { PERSON_COLORS, PersonBadge } from '../components/PersonBadge';
import { db, uid } from '../db/db';
import type { Person } from '../db/types';
import { NO_PERSON } from '../lib/calc/persons';
import { money0, kUsd } from '../lib/format';
import { statusLabel, typeLabel } from './Accounts';
import { useNavigate } from 'react-router-dom';

export default function PersonsPage() {
  const d = useData();
  const stats = useAccountStats(d);
  const settings = useSettings();
  const { patch } = useFilters();
  const nav = useNavigate();
  const [edit, setEdit] = useState<Person | null>(null);
  const [assign, setAssign] = useState<string>('');

  const save = async () => {
    if (!edit?.name.trim()) return alert('Name fehlt');
    await db.persons.put({ ...edit, name: edit.name.trim() });
    setEdit(null);
  };

  return (
    <div>
      <PageHeader
        title="Personen"
        sub="Auf wen ist welche Challenge registriert – Accounts, Kosten, Payouts und Netto pro Person"
        actions={<button className="btn btn-primary" onClick={() => setEdit({ id: uid(), name: '', email: '', notes: '', color: PERSON_COLORS[d.persons.length % PERSON_COLORS.length] })}>+ Person</button>}
      />
      <Card title="Übersicht" bodyClass="p-0" className="mb-4">
        <PersonTable d={d} accounts={d.accounts} cashflows={d.cashflows} trades={d.trades} stats={stats} ccy={settings.displayCurrency} onSelect={(pid) => { patch({ personIds: [pid] }); nav('/'); }} />
        <p className="px-4 py-2 text-xs text-muted">Klick auf eine Zeile öffnet das Dashboard gefiltert auf diese Person. Cashflows werden über den Account zugeordnet; Cashflows ohne Account erscheinen unter „nicht zugeordnet“.</p>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {[...d.persons.map((p) => p.id), NO_PERSON].map((pid) => {
          const p = d.personById.get(pid);
          const accs = d.accounts.filter((a) => (a.personId || NO_PERSON) === pid);
          if (pid === NO_PERSON && !accs.length) return null;
          return (
            <Card
              key={pid}
              title={p ? <PersonBadge d={d} personId={pid} className="!text-sm" /> : <span className="text-muted">Ohne Person ({accs.length})</span>}
              actions={
                p && (
                  <>
                    <button className="btn btn-sm" onClick={() => setEdit(p)}>Bearbeiten</button>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={async () => {
                        if (!confirm(`Person „${p.name}“ löschen? Die ${accs.length} Accounts bleiben erhalten (ohne Person).`)) return;
                        await db.transaction('rw', [db.accounts, db.persons], async () => {
                          await db.accounts.where('personId').equals(p.id).modify({ personId: null });
                          await db.persons.delete(p.id);
                        });
                      }}
                    >
                      löschen
                    </button>
                  </>
                )
              }
              bodyClass="p-0"
            >
              {p && (p.email || p.notes) && <div className="border-b border-line px-4 py-2 text-xs text-muted">{[p.email, p.notes].filter(Boolean).join(' · ')}</div>}
              <table className="tbl">
                <tbody>
                  {accs.map((a) => {
                    const s = stats.get(a.id);
                    return (
                      <tr key={a.id}>
                        <td>
                          <Link to={`/accounts/${a.id}`} className="font-medium hover:underline underline-offset-4">{a.label}</Link>
                          <div className="text-[11px] text-muted">{firmName(d, a.firmId)} · {a.accountId}</div>
                        </td>
                        <td className="text-xs">{typeLabel(a.type)} {kUsd(a.accountSize)}</td>
                        <td><Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge></td>
                        <td className="num text-right">{money0(s?.balance)}</td>
                        <td className="text-right">{s && (a.status === 'active' || a.status === 'funded') && <span className={`inline-block h-2.5 w-2.5 rounded-full ${s.risk === 'red' ? 'bg-neg' : s.risk === 'yellow' ? 'bg-warn' : 'bg-pos'}`} title={s.riskReasons.join(', ')} />}</td>
                      </tr>
                    );
                  })}
                  {!accs.length && (
                    <tr><td className="text-sm text-muted">Noch keine Accounts</td></tr>
                  )}
                </tbody>
              </table>
            </Card>
          );
        })}
      </div>

      {d.persons.length > 0 && d.accounts.some((a) => !a.personId) && (
        <Card title="Accounts ohne Person zuordnen" className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <select className="inp !w-56" value={assign} onChange={(e) => setAssign(e.target.value)}>
              <option value="">Person wählen …</option>
              {d.persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button className="btn" disabled={!assign} onClick={async () => { if (confirm('Alle Accounts ohne Person dieser Person zuordnen?')) await db.accounts.filter((a) => !a.personId).modify({ personId: assign }); }}>
              alle {d.accounts.filter((a) => !a.personId).length} zuordnen
            </button>
            <span className="text-xs text-muted">Einzeln: im Account-Formular unter „Person“.</span>
          </div>
        </Card>
      )}

      {edit && (
        <Modal
          title={d.personById.has(edit.id) ? `Person bearbeiten: ${edit.name}` : 'Neue Person'}
          onClose={() => setEdit(null)}
          footer={<><button className="btn" onClick={() => setEdit(null)}>Abbrechen</button><button className="btn btn-primary" onClick={save}>Speichern</button></>}
        >
          <div className="grid grid-cols-1 gap-3">
            <Field label="Name *"><Input value={edit.name} autoFocus onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="E-Mail (optional)"><Input value={edit.email ?? ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            <Field label="Notizen"><textarea className="inp" value={edit.notes ?? ''} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
            <Field label="Farbe">
              <div className="flex gap-2">
                {PERSON_COLORS.map((c) => (
                  <button key={c} type="button" className={`h-7 w-7 rounded-full ring-offset-2 ring-offset-panel ${edit.color === c ? 'ring-2 ring-fg' : ''}`} style={{ background: c }} onClick={() => setEdit({ ...edit, color: c })} aria-label={c} />
                ))}
              </div>
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
