import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import type { Account, HedgeEntry } from '../db/types';
import { db, uid } from '../db/db';
import type { AppData } from '../state/data';
import { accountCashNet } from '../state/data';
import type { HedgeResult } from '../lib/calc/hedgeLink';
import { NO_HEDGE } from '../lib/calc/hedgeLink';
import { formatBerlin, formatDateDe, todayBerlin } from '../lib/calc/time';
import { money, money0 } from '../lib/format';
import { Card, Field, Input, Modal, NumInput } from './ui';

export function Signed({ v, className = '' }: { v: number | null | undefined; className?: string }) {
  if (v === null || v === undefined) return <span className="text-muted">–</span>;
  return <span className={`num ${v > 0.004 ? 'text-pos' : v < -0.004 ? 'text-neg' : 'text-muted'} ${className}`}>{v > 0.004 ? '+' : ''}{money0(v)}</span>;
}

const MODE: Record<HedgeResult['mode'], string> = {
  matched: 'Gegen-Trades automatisch zugeordnet (±5 min, Gegenrichtung, gleicher Basiswert)',
  manual: 'nur manuelle Buchungen',
  none: 'noch kein Hedge erfasst'
};

/** Hedge result of one challenge: challenge cash result, hedge PnL and total. */
export function HedgePanel({ a, d, h }: { a: Account; d: AppData; h: HedgeResult }) {
  const [entry, setEntry] = useState<HedgeEntry | null>(null);
  const [open, setOpen] = useState(false);
  const cash = accountCashNet(d, a.id);
  const entries = d.hedgeEntries.filter((e) => e.accountId === a.id);
  const hedgeAcc = a.hedgeAccountId ? d.accountById.get(a.hedgeAccountId) : undefined;
  const n = h.trades.length + entries.length;
  return (
    <Card
      title="Hedge"
      className="mt-4"
      bodyClass="p-0"
      actions={<button className="btn btn-sm" onClick={() => setEntry({ id: uid(), accountId: a.id, date: todayBerlin(), amount: 0, notes: '' })}>+ Hedge-Buchung</button>}
    >
      <div className="grid grid-cols-2 gap-px bg-line md:grid-cols-4">
        <Cell label="Hedge-Ergebnis" value={<Signed v={h.total} />} sub={`${h.trades.length} Trades ${money0(h.tradePnl)} · manuell ${money0(h.manual)}`} />
        <Cell label="Challenge (Cashflows)" value={<Signed v={cash} />} sub="Payouts + Refunds − Kosten" />
        <Cell label="Gesamt inkl. Hedge" value={<Signed v={cash + h.total} />} sub={cash + h.total >= 0 ? 'im Plus' : 'im Minus'} strong />
        <Cell
          label="Hedge-Konto"
          value={hedgeAcc ? <Link to={`/accounts/${hedgeAcc.id}`} className="hover:underline underline-offset-4">{hedgeAcc.label}</Link> : <span className="text-muted">–</span>}
          sub={MODE[h.mode]}
        />
      </div>
      {n > 0 && (
        <div className="border-t border-line">
          <button className="w-full px-4 py-2 text-left text-[12px] text-muted hover:text-fg" onClick={() => setOpen(!open)}>
            {open ? '▾' : '▸'} {n} Hedge-Positionen
          </button>
          {open && (
            <table className="tbl">
              <thead>
                <tr><th>Zeit / Datum</th><th>Konto</th><th>Kontrakt</th><th>Richtung</th><th className="!text-right">Netto</th><th></th></tr>
              </thead>
              <tbody>
                {h.trades.map((t) => (
                  <tr key={t.id}>
                    <td className="num text-[12px]">{formatBerlin(t.entryTime)}</td>
                    <td>{d.accountById.get(t.accountId)?.label}</td>
                    <td className="num">{t.contracts}× {t.contract}</td>
                    <td>{t.direction}</td>
                    <td className="text-right"><Signed v={t.netPnl} /></td>
                    <td className="text-right">
                      <button className="text-[11px] text-muted hover:text-neg" title="Trade nicht als Hedge dieser Challenge zählen" onClick={() => db.trades.update(t.id, { hedgeForAccountId: NO_HEDGE })}>
                        ausschließen
                      </button>
                    </td>
                  </tr>
                ))}
                {entries.map((e) => (
                  <tr key={e.id} className="cursor-pointer" onClick={() => setEntry(e)}>
                    <td className="num text-[12px]">{formatDateDe(e.date)}</td>
                    <td className="text-muted" colSpan={3}>manuell{e.notes ? ` – ${e.notes}` : ''}</td>
                    <td className="text-right"><Signed v={e.amount} /></td>
                    <td className="text-right">
                      <button className="text-muted hover:text-neg" onClick={async (ev) => { ev.stopPropagation(); if (confirm('Hedge-Buchung löschen?')) await db.hedgeEntries.delete(e.id); }}>
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      {entry && <HedgeEntryForm initial={entry} onClose={() => setEntry(null)} />}
    </Card>
  );
}

function Cell({ label, value, sub, strong }: { label: string; value: React.ReactNode; sub?: string; strong?: boolean }) {
  return (
    <div className="bg-panel px-4 py-3">
      <div className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{label}</div>
      <div className={`mt-1.5 ${strong ? 'text-[22px]' : 'text-[18px]'} font-medium leading-tight`}>{value}</div>
      {sub && <div className="mt-1 text-[11.5px] text-muted">{sub}</div>}
    </div>
  );
}

function HedgeEntryForm({ initial, onClose }: { initial: HedgeEntry; onClose: () => void }) {
  const [e, setE] = useState(initial);
  return (
    <Modal
      title="Hedge-Buchung"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Abbrechen</button>
          <button className="btn btn-primary" onClick={async () => { if (!e.amount) return alert('Betrag fehlt'); await db.hedgeEntries.put(e); onClose(); }}>Speichern</button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ergebnis $" hint="Gewinn positiv, Verlust negativ"><NumInput value={e.amount} onChange={(v) => setE({ ...e, amount: v ?? 0 })} /></Field>
        <Field label="Datum"><Input type="date" value={e.date} onChange={(x) => setE({ ...e, date: x.target.value })} /></Field>
        <Field label="Notiz" className="col-span-2"><Input value={e.notes ?? ''} placeholder="z. B. Hedge auf IBKR, 2 MNQ short" onChange={(x) => setE({ ...e, notes: x.target.value })} /></Field>
      </div>
      <p className="mt-2 text-[11.5px] text-muted">Für Hedges auf Konten, die nicht importiert werden. Wert = {money(e.amount)}.</p>
    </Modal>
  );
}
