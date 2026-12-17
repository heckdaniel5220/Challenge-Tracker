import { useState } from 'react';
import { db, uid } from '../db/db';
import { CLIENT_STATUSES, type ClientDeal, type Person } from '../db/types';
import { DEAL_PRESETS } from '../lib/calc/deal';
import { todayBerlin } from '../lib/calc/time';
import type { AppData } from '../state/data';
import { PERSON_COLORS } from './PersonBadge';
import { Field, Input, Modal, NumInput, Select } from './ui';

export const DEFAULT_DEAL: ClientDeal = { myPct: 50, base: 'payouts', payoutsTo: 'client', costsPaidBy: 'client' };

export function newClient(d: AppData): Person {
  return { id: uid(), name: '', email: '', phone: '', messenger: '', notes: '', color: PERSON_COLORS[d.persons.length % PERSON_COLORS.length], status: 'active', deal: { ...DEFAULT_DEAL }, log: [], since: todayBerlin() };
}

export function ClientForm({ initial, d, onClose }: { initial: Person; d: AppData; onClose: () => void }) {
  const [p, setP] = useState<Person>(initial);
  const deal = p.deal ?? null;
  const setDeal = (x: Partial<ClientDeal>) => setP({ ...p, deal: { ...(deal ?? DEFAULT_DEAL), ...x } });
  const preset = !deal ? 'none' : DEAL_PRESETS.includes(deal.myPct) ? String(deal.myPct) : 'custom';
  const save = async () => {
    if (!p.name.trim()) return alert('Name fehlt');
    await db.persons.put({ ...p, name: p.name.trim() });
    onClose();
  };
  return (
    <Modal
      title={d.personById.has(initial.id) ? `Kunde bearbeiten: ${initial.name}` : 'Neuer Kunde'}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>Abbrechen</button>
          <button className="btn btn-primary" onClick={save}>Speichern</button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Name" className="col-span-2">
          <Input value={p.name} autoFocus onChange={(e) => setP({ ...p, name: e.target.value })} />
        </Field>
        <Field label="Status">
          <Select value={p.status ?? 'active'} onChange={(e) => setP({ ...p, status: e.target.value as Person['status'] })} options={CLIENT_STATUSES} />
        </Field>
        <Field label="Kunde seit">
          <Input type="date" value={p.since ?? ''} onChange={(e) => setP({ ...p, since: e.target.value })} />
        </Field>
        <Field label="E-Mail">
          <Input value={p.email ?? ''} onChange={(e) => setP({ ...p, email: e.target.value })} />
        </Field>
        <Field label="Telefon">
          <Input value={p.phone ?? ''} onChange={(e) => setP({ ...p, phone: e.target.value })} />
        </Field>
        <Field label="Telegram / Discord / WhatsApp" className="col-span-2">
          <Input value={p.messenger ?? ''} placeholder="@handle" onChange={(e) => setP({ ...p, messenger: e.target.value })} />
        </Field>
      </div>

      <h4 className="lbl mb-2 mt-5">Deal / Split</h4>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Split (ich / Kunde)">
          <Select
            value={preset}
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'none') setP({ ...p, deal: null });
              else if (v === 'custom') setDeal({ myPct: deal?.myPct ?? 35 });
              else setDeal({ myPct: Number(v) });
            }}
            options={[
              { value: 'none', label: 'kein Split (eigene Accounts)' },
              ...DEAL_PRESETS.map((x) => ({ value: String(x), label: `${x} / ${100 - x}` })),
              { value: 'custom', label: 'individuell …' }
            ]}
          />
        </Field>
        {deal && (
          <>
            <Field label="Mein Anteil %" hint={`Kunde ${100 - deal.myPct} %`}>
              <NumInput value={deal.myPct} onChange={(v) => setDeal({ myPct: Math.min(100, Math.max(0, v ?? 0)) })} />
            </Field>
            <Field label="Split auf">
              <Select
                value={deal.base}
                onChange={(e) => setDeal({ base: e.target.value as ClientDeal['base'] })}
                options={[
                  { value: 'payouts', label: 'Payouts brutto' },
                  { value: 'profit', label: 'Gewinn nach Kosten' }
                ]}
              />
            </Field>
            <Field label="Payouts gehen an">
              <Select value={deal.payoutsTo} onChange={(e) => setDeal({ payoutsTo: e.target.value as ClientDeal['payoutsTo'] })} options={[{ value: 'client', label: 'Kunde' }, { value: 'me', label: 'mich' }]} />
            </Field>
            <Field label="Kosten zahlt">
              <Select value={deal.costsPaidBy} onChange={(e) => setDeal({ costsPaidBy: e.target.value as ClientDeal['costsPaidBy'] })} options={[{ value: 'client', label: 'Kunde' }, { value: 'me', label: 'ich' }]} />
            </Field>
          </>
        )}
      </div>
      {deal && (
        <p className="mt-2 text-[12px] text-muted">
          {deal.base === 'payouts'
            ? `Du bekommst ${deal.myPct} % jedes Payouts. Kosten trägt allein, wer sie bezahlt (${deal.costsPaidBy === 'me' ? 'du' : 'Kunde'}).`
            : `Ihr teilt (Payouts − Kosten) ${deal.myPct}/${100 - deal.myPct} – Kosten werden damit anteilig geteilt, Verluste auch.`}{' '}
          Der Saldo zeigt, wer wem wie viel schuldet.
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-4">
        <Field label="Notizen" className="md:col-span-3">
          <textarea className="inp min-h-[60px]" value={p.notes ?? ''} onChange={(e) => setP({ ...p, notes: e.target.value })} />
        </Field>
        <Field label="Farbe">
          <div className="flex flex-wrap gap-2 pt-1">
            {PERSON_COLORS.map((c) => (
              <button key={c} type="button" className={`h-6 w-6 rounded-full ring-offset-2 ring-offset-panel ${p.color === c ? 'ring-2 ring-fg' : ''}`} style={{ background: c }} onClick={() => setP({ ...p, color: c })} aria-label={c} />
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}
